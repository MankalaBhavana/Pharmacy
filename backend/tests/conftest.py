"""Test harness.

Runs against a real PostgreSQL 16 (via embedded pgserver or TEST_DATABASE_URL).
Safety rules:
  * the test database is only CREATED when missing — never dropped or truncated;
  * the schema is applied with the idempotent Alembic migration;
  * every test creates its own uniquely named items/stores/vendors, and leaves them in place,
    so tests are isolated from each other and from any existing data.
"""
import os
import uuid
from datetime import date, timedelta

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url


def _get_test_url() -> str:
    """Prefer TEST_DATABASE_URL env-var; fall back to pgserver."""
    env = os.environ.get("TEST_DATABASE_URL")
    if env:
        return env
    try:
        from app.pgserver_helper import get_database_url
        return get_database_url("pharmacy_test")
    except Exception as exc:
        raise RuntimeError(
            "Set TEST_DATABASE_URL or install pgserver to run tests"
        ) from exc


TEST_URL = _get_test_url()
os.environ["DATABASE_URL"] = TEST_URL  # must be set before importing the app


from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402


def _ensure_database() -> None:
    url = make_url(TEST_URL)
    admin_url = url.set(database="postgres")
    admin = create_engine(admin_url, isolation_level="AUTOCOMMIT")
    with admin.connect() as c:
        exists = c.execute(
            text("SELECT 1 FROM pg_database WHERE datname = :n"), {"n": url.database}
        ).scalar()
        if not exists:
            c.execute(text(f'CREATE DATABASE "{url.database}"'))
    admin.dispose()


@pytest.fixture(scope="session", autouse=True)
def _schema():
    _ensure_database()
    cfg = Config(os.path.join(os.path.dirname(__file__), "..", "alembic.ini"))
    cfg.set_main_option("script_location", os.path.join(os.path.dirname(__file__), "..", "alembic"))
    command.upgrade(cfg, "head")
    command.upgrade(cfg, "head")  # idempotent: second run must be a no-op
    yield


@pytest.fixture()
def session(_schema):
    from app.db import SessionLocal

    s = SessionLocal()
    yield s
    s.rollback()
    s.close()


@pytest.fixture(scope="session")
def client(_schema):
    from fastapi.testclient import TestClient

    from app.main import app

    with TestClient(app) as c:
        yield c


def uid() -> str:
    return uuid.uuid4().hex[:8].upper()


class Env:
    """Fresh, isolated reference data for one test."""

    def __init__(self, client):
        self.c = client
        u = uid()
        self.u = u
        self.store = self.post("/stores", {"name": f"Main-{u}", "store_type": "MAIN", "location": "Rack A"})
        self.store2 = self.post("/stores", {"name": f"OP-{u}", "store_type": "OP_COUNTER"})
        self.ip_store = self.post("/stores", {"name": f"IP-{u}", "store_type": "IP_PHARMACY"})
        self.vendor = self.post("/vendors", {"name": f"Vendor-{u}", "gstin": "29ABCDE1234F1Z5"})

    def post(self, path, body, expect=(200, 201)):
        r = self.c.post(f"/api{path}", json=body)
        assert r.status_code in expect, f"{path} -> {r.status_code} {r.text}"
        return r.json()

    def item(self, schedule="OTC", mrp=100, gst=12, **kw):
        body = {"generic_name": kw.pop("generic", f"Gen{uid()}"), "brand_name": f"Brand{uid()}", "strength": "500mg",
                "schedule": schedule, "gst_rate": gst, "default_mrp": mrp, "reorder_level": 5}
        body.update(kw)
        return self.post("/items", body)

    def grn(self, item, batches, store=None, expect=(200, 201), invoice=None):
        """batches: [(batch_no, qty, days_to_expiry[, free_qty])]"""
        lines = []
        for b in batches:
            batch_no, qty, days = b[:3]
            lines.append({"item_id": item["id"], "batch_no": batch_no, "qty": qty, "free_qty": b[3] if len(b) > 3 else 0,
                          "expiry_date": (date.today() + timedelta(days=days)).isoformat(), "rate": 60, "mrp": item["default_mrp"] or 100})
        return self.post("/grn", {"vendor_id": self.vendor["id"], "store_id": (store or self.store)["id"],
                                  "invoice_no": invoice or f"INV-{uid()}", "lines": lines}, expect=expect)

    def stock(self, item, store=None):
        r = self.c.get("/api/stock", params={"item_id": item["id"], "store_id": (store or self.store)["id"], "include_zero": True})
        return {x["batch_no"]: x["quantity"] for x in r.json()}

    def patient(self, **kw):
        return self.post("/patients", {"name": f"Pt {uid()}", **kw})

    def sell(self, item, qty, store=None, pay_mode="CASH", expect=(200, 201), **kw):
        """OP/OTC sale; the exact payable amount is discovered via the server's own net figure."""
        body = {"store_id": (store or self.store)["id"], "lines": [{"item_id": item["id"], "qty": qty}],
                "payments": [{"mode": pay_mode, "amount": 1}], **kw}
        r = self.c.post("/api/op/dispense", json=body)
        if r.status_code == 422 and "net_amount" in r.json():
            body["payments"] = [{"mode": pay_mode, "amount": r.json()["net_amount"]}]
            r = self.c.post("/api/op/dispense", json=body)
        assert r.status_code in expect, f"{r.status_code} {r.text}"
        return r.json()


@pytest.fixture()
def env(client):
    return Env(client)
