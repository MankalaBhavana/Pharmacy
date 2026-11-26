"""Selenium end-to-end harness.

Targets an already running stack:  Vite (E2E_BASE_URL, default :5173, proxies /api)  ->  FastAPI  ->  PostgreSQL 16.
Env:  E2E_BROWSER=chrome|edge   E2E_HEADLESS=1|0   E2E_BASE_URL   E2E_API_URL

Data safety: tests only ever create new, uniquely named records through the public API/UI. Nothing is
deleted or truncated; the stack and its database are left running and intact.
"""
import os
import shutil
import tempfile
import time
import uuid
from datetime import date, timedelta
from pathlib import Path

import pytest
import requests
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.remote.webdriver import WebDriver
from selenium.webdriver.remote.webelement import WebElement
from selenium.webdriver.support.ui import Select, WebDriverWait

BASE = os.environ.get("E2E_BASE_URL", "http://localhost:5173").rstrip("/")
API = os.environ.get("E2E_API_URL", BASE + "/api").rstrip("/")
TIMEOUT = float(os.environ.get("E2E_TIMEOUT", "15"))


def uid() -> str:
    return uuid.uuid4().hex[:6].upper()


# ---------------------------------------------------------------- browser
@pytest.fixture(scope="session")
def download_dir():
    d = Path(tempfile.mkdtemp(prefix="pharmacy-e2e-dl-"))
    yield d
    shutil.rmtree(d, ignore_errors=True)  # only our own temp download folder


@pytest.fixture(scope="session", autouse=True)
def _stack_up():
    try:
        r = requests.get(f"{API}/health", timeout=5)
        assert r.status_code == 200 and r.json()["postgres"].startswith("16"), r.text
        assert requests.get(BASE, timeout=5).status_code == 200
    except Exception as e:  # noqa: BLE001
        pytest.exit(f"E2E stack not reachable ({e}). Start PostgreSQL 16, uvicorn and vite first (see README).", returncode=2)


@pytest.fixture(scope="session")
def driver(download_dir):
    name = os.environ.get("E2E_BROWSER", "chrome").lower()
    headless = os.environ.get("E2E_HEADLESS", "1") != "0"
    prefs = {"download.default_directory": str(download_dir), "download.prompt_for_download": False,
             "profile.default_content_setting_values.automatic_downloads": 1}
    if name == "edge":
        from selenium.webdriver.edge.options import Options
    else:
        from selenium.webdriver.chrome.options import Options
    opts = Options()
    if headless:
        opts.add_argument("--headless=new")
    for a in ("--window-size=1500,1000", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"):
        opts.add_argument(a)
    opts.add_experimental_option("prefs", prefs)
    d = webdriver.Edge(options=opts) if name == "edge" else webdriver.Chrome(options=opts)
    d.implicitly_wait(0)
    yield d
    d.quit()


# ---------------------------------------------------------------- helpers
class UI:
    def __init__(self, d: WebDriver):
        self.d = d
        self.wait = WebDriverWait(d, TIMEOUT)

    def open(self, view: str = "overview"):
        self.d.get(f"{BASE}/#{view}")
        self.d.refresh()  # fresh React state + reference data
        self.visible(f"view-{view}")

    def el(self, testid: str, root=None) -> WebElement:
        return (root or self.d).find_element(By.CSS_SELECTOR, f'[data-testid="{testid}"]')

    def els(self, testid: str, root=None) -> list[WebElement]:
        return (root or self.d).find_elements(By.CSS_SELECTOR, f'[data-testid="{testid}"]')

    def visible(self, testid: str, root=None) -> WebElement:
        return self.wait.until(lambda _: (lambda e: e[0] if e and e[0].is_displayed() else False)(self.els(testid, root)))

    def click(self, testid: str, root=None):
        def _try(_):
            e = self.els(testid, root)
            if e and e[0].is_displayed() and e[0].is_enabled():
                try:
                    e[0].click()
                    return True
                except Exception:  # noqa: BLE001  (stale / intercepted while React re-renders)
                    return False
            return False
        self.wait.until(_try)

    def set(self, testid_or_el, value, root=None):
        """Set a React-controlled input reliably (works for date/number inputs)."""
        el = testid_or_el if isinstance(testid_or_el, WebElement) else self.visible(testid_or_el, root)
        self.d.execute_script(
            "const s=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(arguments[0]),'value').set;"
            "s.call(arguments[0],arguments[1]);arguments[0].dispatchEvent(new Event('input',{bubbles:true}));",
            el, str(value))

    def select(self, testid_or_el, text=None, value=None, root=None):
        el = testid_or_el if isinstance(testid_or_el, WebElement) else self.visible(testid_or_el, root)
        # options load asynchronously from the API
        if text is not None:
            self.wait.until(lambda _: any(text in o.text for o in Select(el).options))
            opt = next(o for o in Select(el).options if text in o.text)
            Select(el).select_by_visible_text(opt.text)
        else:
            self.wait.until(lambda _: any(o.get_attribute("value") == str(value) for o in Select(el).options))
            Select(el).select_by_value(str(value))

    def text(self, testid: str, contains: str | None = None, root=None) -> str:
        if contains is None:
            return self.visible(testid, root).text
        self.wait.until(lambda _: (lambda e: bool(e) and contains in e[0].text)(self.els(testid, root)))
        return self.el(testid, root).text

    def pick_item(self, search_testid: str, query: str, root=None):
        """Type in an ItemSearch and click the first hit."""
        self.set(f"{search_testid}-input", query, root)
        self.click(f"{search_testid}-result")


@pytest.fixture()
def ui(driver):
    return UI(driver)


# ---------------------------------------------------------------- API seeding
class Seed:
    def __init__(self):
        self.u = uid()
        self.store = self.post("/stores", {"name": f"E2E-Main-{self.u}", "store_type": "MAIN"})
        self.op_store = self.post("/stores", {"name": f"E2E-OP-{self.u}", "store_type": "OP_COUNTER"})
        self.ip_store = self.post("/stores", {"name": f"E2E-IP-{self.u}", "store_type": "IP_PHARMACY"})
        self.vendor = self.post("/vendors", {"name": f"E2E-Vendor-{self.u}"})

    @staticmethod
    def post(path, body, expect=(200, 201)):
        r = requests.post(API + path, json=body, timeout=20)
        assert r.status_code in expect, f"{path}: {r.status_code} {r.text}"
        return r.json()

    @staticmethod
    def get(path, **params):
        r = requests.get(API + path, params=params, timeout=20)
        assert r.status_code == 200, r.text
        return r.json()

    def item(self, mrp=100, gst=12, schedule="OTC", **kw):
        return self.post("/items", {"generic_name": f"Gen{uid()}", "brand_name": f"E2EBrand{uid()}", "strength": "500mg",
                                    "default_mrp": mrp, "gst_rate": gst, "schedule": schedule, "reorder_level": 5, **kw})

    def stock_in(self, item, store, qty=50, batch="B1", days=300, invoice=None):
        return self.post("/grn", {"vendor_id": self.vendor["id"], "store_id": store["id"], "invoice_no": invoice or f"SEED-{uid()}",
                                  "lines": [{"item_id": item["id"], "batch_no": batch, "qty": qty, "rate": item["default_mrp"] * 0.6,
                                             "mrp": item["default_mrp"], "expiry_date": (date.today() + timedelta(days=days)).isoformat()}]})

    def qty(self, item, store) -> int:
        return sum(b["quantity"] for b in self.get("/stock", item_id=item["id"], store_id=store["id"]))

    def patient(self, **kw):
        return self.post("/patients", {"name": f"E2E Patient {uid()}", **kw})


@pytest.fixture()
def seed():
    return Seed()


def wait_for_file(folder: Path, suffix: str, since: float, timeout: float = 20) -> Path:
    end = time.time() + timeout
    while time.time() < end:
        for f in folder.glob(f"*{suffix}"):
            if f.stat().st_mtime >= since - 1 and f.stat().st_size > 0:
                return f
        time.sleep(0.25)
    raise AssertionError(f"no {suffix} file downloaded into {folder}")
