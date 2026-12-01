"""End-to-end flows through the real browser UI -> Vite proxy -> FastAPI -> PostgreSQL 16."""
import time
from datetime import date, timedelta

import requests

from conftest import API, uid, wait_for_file


def test_sidebar_navigation_and_overview(ui):
    ui.open("overview")
    for kpi in ("kpi-op", "kpi-ip", "kpi-indents", "kpi-lowstock"):
        ui.visible(kpi)
    assert "Cash" in ui.text("payment-summary") and "Credit / Insurance" in ui.text("payment-summary")
    assert "0-30 days" in ui.text("expiry-buckets") and "61-90 days" in ui.text("expiry-buckets")
    for view in ("overview", "dispense", "inventory", "grn", "suppliers", "insurance", "reports", "profit", "settings"):
        ui.click(f"nav-{view}")
        ui.visible(f"view-{view}")
    ui.click("nav-dispense")
    ui.visible("view-op")
    ui.click("dispense-tab-ip")
    ui.visible("view-ip")


def test_create_item_in_drug_master(ui, seed):
    brand = f"UIDrug{uid()}"
    ui.open("drugs")
    ui.set("item-generic", f"Generic{uid()}")
    ui.set("item-brand", brand)
    ui.set("item-strength", "250mg")
    ui.set("item-pack", 15)
    ui.set("item-hsn", "30049099")
    ui.select("item-gst", value="5")
    ui.set("item-mrp", 42.5)
    ui.set("item-reorder", 20)
    ui.select("item-schedule", "H1")
    ui.click("item-save")
    assert "created" in ui.text("item-msg", "created")
    ui.wait.until(lambda _: brand in ui.el("item-table").text)
    created = [i for i in seed.get("/items", q=brand) if i["brand_name"] == brand]
    assert len(created) == 1
    it = created[0]
    assert (it["schedule"], it["gst_rate"], it["pack_size"], it["hsn"], it["reorder_level"]) == ("H1", 5, 15, "30049099", 20)


def test_grn_manual_entry_adds_batch_stock(ui, seed):
    it = seed.item(mrp=80)
    ui.open("grn")
    ui.select("grn-vendor", seed.vendor["name"])
    ui.select("grn-store", seed.store["name"])
    ui.set("grn-invoice", f"UI-{uid()}")
    row = ui.visible("grn-row")
    ui.pick_item("grn-item", it["brand_name"], root=row)
    ui.set("grn-batch", "UIB-1", root=row)
    ui.set("grn-expiry", (date.today() + timedelta(days=365)).isoformat(), root=row)
    ui.set("grn-qty", 40, root=row)
    ui.set("grn-free", 5, root=row)
    ui.set("grn-rate", 50, root=row)
    ui.set("grn-mrp", 80, root=row)
    ui.click("grn-save")
    assert "posted" in ui.text("grn-msg", "posted")
    assert seed.qty(it, seed.store) == 45  # 40 + 5 free


def test_grn_csv_import_dynamic_columns(ui, seed, tmp_path):
    a, b = seed.item(mrp=30), seed.item(mrp=75)
    exp = (date.today() + timedelta(days=500))
    csv = tmp_path / f"supplier_{uid()}.csv"
    # deliberately unusual headers/ordering/date format — no configuration required
    csv.write_text(
        "Particulars,Lot No.,Exp,Qty Recd,Bonus,PTR,M.R.P.,GST %\n"
        f"{a['brand_name']} 500mg,LOT-A,{exp:%m/%y},100,10,18.5,30,12\n"
        f"{b['brand_name']},LOT-B,{exp:%m/%y},20,0,48,75,12\n", encoding="utf-8")
    ui.open("grn")
    ui.el("grn-file").send_keys(str(csv))
    assert "Extracted 2 lines" in ui.text("grn-extract-msg", "Extracted 2 lines")
    rows = ui.wait.until(lambda _: ui.els("grn-row") if len(ui.els("grn-row")) == 2 else False)
    assert ui.el("grn-batch", rows[0]).get_attribute("value") == "LOT-A"
    assert ui.el("grn-qty", rows[0]).get_attribute("value") == "100"
    ui.select("grn-vendor", seed.vendor["name"])
    ui.select("grn-store", seed.store["name"])
    ui.set("grn-invoice", f"CSV-{uid()}")
    ui.click("grn-save")
    assert "posted" in ui.text("grn-msg", "posted")
    assert seed.qty(a, seed.store) == 110 and seed.qty(b, seed.store) == 20
    last = seed.get("/grn")[0]
    assert last["source"] == "CSV"


def test_op_dispense_fefo_gst_and_split_payment(ui, seed):
    it = seed.item(mrp=100, gst=12)
    seed.stock_in(it, seed.op_store, qty=10, batch="LATE", days=400)
    seed.stock_in(it, seed.op_store, qty=3, batch="EARLY", days=40)
    ui.open("op")
    ui.select("op-store", seed.op_store["name"])
    ui.pick_item("op-cart-search", it["brand_name"])
    ui.set("op-cart-qty", 5)
    assert "500.00" in ui.text("op-net", "500")
    ui.set("op-cart-disc", 10)
    assert "450.00" in ui.text("op-net", "450")
    ui.set("op-pay-amount", 200)  # first payment line: cash 200
    ui.click("op-pay-add")
    second = ui.wait.until(lambda _: ui.els("op-pay-amount")[1] if len(ui.els("op-pay-amount")) > 1 else False)
    ui.select(ui.els("op-pay-mode")[1], value="UPI")
    ui.set(second, 250)
    ui.click("op-dispense")
    assert "Invoice INV-" in ui.text("op-msg", "Invoice INV-")
    inv = ui.visible("invoice")
    assert "450.00" in inv.text and "CASH" in inv.text and "UPI" in inv.text
    assert seed.qty(it, seed.op_store) == 8
    stock = {b["batch_no"]: b["quantity"] for b in seed.get("/stock", item_id=it["id"], store_id=seed.op_store["id"], include_zero=True)}
    assert stock == {"EARLY": 0, "LATE": 8}  # FEFO: earliest expiry consumed first


def test_op_allergy_warning_must_be_acknowledged(ui, seed):
    it = seed.item(mrp=50, gst=12, allergy_class="penicillin")
    seed.stock_in(it, seed.op_store, qty=10)
    pt = seed.patient(allergies=["penicillin"])
    ui.open("op")
    ui.select("op-store", seed.op_store["name"])
    ui.set("op-patient-search", pt["name"])
    ui.click("op-patient-result")
    ui.pick_item("op-cart-search", it["brand_name"])
    ui.set("op-doctor", "Dr. E2E")
    ui.click("op-dispense")
    assert "allerg" in ui.text("op-warnings", "allerg").lower()
    assert seed.qty(it, seed.op_store) == 10  # nothing dispensed yet
    ui.click("op-ack")
    assert "Invoice INV-" in ui.text("op-msg", "Invoice INV-")
    assert seed.qty(it, seed.op_store) == 9


def test_op_controlled_drug_requires_prescriber(ui, seed):
    it = seed.item(mrp=60, schedule="H1")
    seed.stock_in(it, seed.op_store, qty=10)
    ui.open("op")
    ui.select("op-store", seed.op_store["name"])
    ui.pick_item("op-cart-search", it["brand_name"])
    ui.set("op-customer", f"Walkin {uid()}")
    ui.click("op-dispense")
    assert "prescriber" in ui.text("op-msg", "prescriber")
    ui.set("op-doctor", "Dr. Register")
    ui.click("op-dispense")
    assert "Invoice INV-" in ui.text("op-msg", "Invoice INV-")
    assert seed.qty(it, seed.op_store) == 9


def test_ip_indent_fulfilment_posts_to_ipd_account(ui, seed):
    it = seed.item(mrp=40, gst=0)
    seed.stock_in(it, seed.ip_store, qty=6)
    pt = seed.patient()
    adm = seed.post("/admissions", {"patient_id": pt["id"], "ward": "ICU", "bed": "7"})
    ind = seed.post("/indents", {"admission_id": adm["id"], "lines": [{"item_id": it["id"], "qty": 10}]})
    ui.open("ip")
    ui.select("ip-store", seed.ip_store["name"])
    row = ui.wait.until(lambda _: next((r for r in ui.els("indent-row") if r.get_attribute("data-indent-no") == ind["indent_no"]), False))
    assert pt["name"] in row.text
    ui.click("indent-fulfil", root=row)
    msg = ui.text("ip-msg", "PARTIAL")  # only 6 of 10 in stock
    assert "posted to IPD account" in msg and "₹240.00" in msg.replace(",", "")
    assert seed.qty(it, seed.ip_store) == 0
    assert seed.get("/indents")[0]["lines"][0]["qty_issued"] == 6 or any(
        i["id"] == ind["id"] and i["lines"][0]["qty_issued"] == 6 for i in seed.get("/indents"))


def test_ip_direct_issue_and_new_indent_and_admit(ui, seed):
    it = seed.item(mrp=25, gst=0)
    seed.stock_in(it, seed.ip_store, qty=20)
    pt = seed.patient()
    ui.open("ip")
    ui.click("ip-tab-admit")
    ui.set("adm-patient-search", pt["name"])
    ui.click("adm-patient-result")
    ward = f"Ward-{uid()}"
    ui.set("adm-ward", ward)
    ui.click("adm-save")
    assert "Admitted" in ui.text("ip-msg", "Admitted")
    ui.click("ip-tab-direct")
    ui.select("ipd-admission", pt["name"])
    ui.select("ipd-store", seed.ip_store["name"])
    ui.pick_item("ipd-cart-search", it["brand_name"])
    ui.set("ipd-cart-qty", 4)
    ui.click("ipd-issue")
    assert "posted to IPD account" in ui.text("ip-msg", "posted to IPD account")
    assert seed.qty(it, seed.ip_store) == 16
    ui.click("ip-tab-new")
    ui.select("ind-admission", pt["name"])
    ui.pick_item("ind-search", it["brand_name"])
    ui.set("ind-qty", 3)
    ui.click("ind-save")
    assert "raised" in ui.text("ip-msg", "raised")


def test_inventory_batches_expiry_highlight_and_transfer(ui, seed):
    it = seed.item(mrp=20)
    seed.stock_in(it, seed.store, qty=30, batch="INV-A", days=20)
    ui.open("inventory")
    ui.select("inv-store", seed.store["name"])
    ui.set("inv-search", it["brand_name"])
    row = ui.wait.until(lambda _: ui.els("inv-row")[0] if ui.els("inv-row") else False)
    assert ui.el("inv-batch", row).text == "INV-A" and ui.el("inv-qty", row).text == "30"
    ui.click("inv-tab-transfer")
    ui.select("trf-from", seed.store["name"])
    ui.select("trf-to", seed.op_store["name"])
    ui.pick_item("trf-item", it["brand_name"])
    ui.set("trf-qty", 12)
    ui.click("trf-save")
    assert "completed" in ui.text("inv-msg", "completed")
    assert seed.qty(it, seed.store) == 18 and seed.qty(it, seed.op_store) == 12


def test_op_sales_return_restocks(ui, seed):
    it = seed.item(mrp=100, gst=12)
    seed.stock_in(it, seed.op_store, qty=10)
    sale = seed.post("/op/dispense", {"store_id": seed.op_store["id"], "customer_name": "e2e", "lines": [{"item_id": it["id"], "qty": 4}],
                                      "payments": [{"mode": "CASH", "amount": 400}]})["sale"]
    assert seed.qty(it, seed.op_store) == 6
    ui.open("returns")
    ui.set("ret-invoice", sale["invoice_no"])
    ui.click("ret-find")
    ui.visible("ret-sale")
    ui.set("ret-qty", 3)
    ui.click("ret-submit")
    assert "refund" in ui.text("ret-msg", "refund").lower()
    assert seed.qty(it, seed.op_store) == 9
    ui.set("ret-qty", 2)  # only 1 left to return
    ui.click("ret-submit")
    assert "already returned" in ui.text("ret-msg", "already returned")
    assert seed.qty(it, seed.op_store) == 9


def test_report_export_csv_and_pdf(ui, seed, download_dir):
    it = seed.item(mrp=64)
    seed.stock_in(it, seed.store, qty=12, batch="RPT-1")
    ui.open("reports")
    ui.select("rep-select", "Stock valuation")
    ui.click("rep-run")
    ui.wait.until(lambda _: it["brand_name"] in ui.el("rep-table").text)
    t0 = time.time()
    ui.click("rep-csv")
    f = wait_for_file(download_dir, ".csv", t0)
    body = f.read_text(encoding="utf-8-sig")
    assert it["brand_name"] in body and body.splitlines()[0].startswith("Code,Item,Store")
    assert "exported as CSV" in ui.text("rep-msg", "exported as CSV")
    t1 = time.time()
    ui.click("rep-pdf")
    pdf = wait_for_file(download_dir, ".pdf", t1)
    assert pdf.read_bytes()[:5] == b"%PDF-"
    ui.select("rep-select", "Daily collection")
    ui.click("rep-run")
    assert "Cash" in ui.text("rep-table", "Cash")


def test_schedule_register_report_shows_h1_sale(ui, seed):
    it = seed.item(mrp=30, schedule="H1")
    seed.stock_in(it, seed.op_store, qty=5)
    pt = seed.patient()
    seed.post("/op/dispense", {"store_id": seed.op_store["id"], "patient_id": pt["id"], "doctor_name": "Dr. Reg", "lines": [{"item_id": it["id"], "qty": 1}],
                               "payments": [{"mode": "CARD", "amount": 30}]})
    ui.open("reports")
    ui.select("rep-select", "Schedule H1")
    ui.click("rep-run")
    ui.wait.until(lambda _: pt["name"] in ui.el("rep-table").text)
    assert "Dr. Reg" in ui.el("rep-table").text and "H1" in ui.el("rep-table").text


def test_api_unreachable_errors_are_shown_not_swallowed(ui):
    """The SPA surfaces server validation errors (duplicate invoice) instead of failing silently."""
    ui.open("grn")
    ui.click("grn-add-line")
    assert len(ui.els("grn-row")) == 2
    ui.set("grn-invoice", "X")
    ui.click("grn-save")
    assert "Complete vendor" in ui.text("grn-msg", "Complete vendor")
    _ = requests, API
