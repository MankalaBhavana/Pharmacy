from datetime import date, timedelta


def test_op_sale_totals_gst_roundoff_and_payments(env):
    it = env.item(mrp=99.5, gst=12)
    env.grn(it, [("B", 100, 300)])
    res = env.sell(it, 3, pay_mode="UPI")["sale"]
    # 3 x 99.50 = 298.50 -> rounded to 299, round-off +0.50
    assert res["subtotal"] == 298.5 and res["net_amount"] == 299 and res["round_off"] == 0.5
    assert abs(res["taxable_amount"] + res["tax_total"] - 298.5) < 0.011
    assert abs(res["tax_total"] - 298.5 * 12 / 112) < 0.011
    assert res["payments"][0]["mode"] == "UPI" and res["invoice_no"].startswith("INV-")
    assert env.stock(it) == {"B": 97}


def test_discounts_and_split_payments(env):
    it = env.item(mrp=100, gst=0)
    env.grn(it, [("B", 100, 300)])
    body = {"store_id": env.store["id"], "lines": [{"item_id": it["id"], "qty": 4, "discount_pct": 10}],
            "bill_discount_amount": 20,  # 400 - 40 - 20 = 340
            "payments": [{"mode": "CASH", "amount": 140}, {"mode": "CARD", "amount": 200}]}
    sale = env.post("/op/dispense", body)["sale"]
    assert sale["net_amount"] == 340 and sale["discount_total"] == 60
    assert {p["mode"]: p["amount"] for p in sale["payments"]} == {"CASH": 140, "CARD": 200}


def test_payment_mismatch_rejected_and_stock_untouched(env):
    it = env.item(mrp=100, gst=0)
    env.grn(it, [("B", 10, 300)])
    body = {"store_id": env.store["id"], "lines": [{"item_id": it["id"], "qty": 2}],
            "payments": [{"mode": "CASH", "amount": 150}]}
    r = env.c.post("/api/op/dispense", json=body)
    assert r.status_code == 422
    assert env.stock(it) == {"B": 10}  # whole transaction rolled back


def test_scheduled_drug_rules_and_register(env):
    h1 = env.item(schedule="H1", mrp=50)
    x = env.item(schedule="NARCOTIC", mrp=80)
    env.grn(h1, [("H", 20, 300)])
    env.grn(x, [("N", 20, 300)])
    r = env.sell(h1, 1, expect=(422,))
    assert "prescriber" in r["detail"]
    r = env.sell(x, 1, doctor_name="Dr A", expect=(422,))
    assert "registered patient" in r["detail"]
    pt = env.patient()
    env.sell(h1, 2, doctor_name="Dr A", patient_id=pt["id"])
    env.sell(x, 1, doctor_name="Dr A", patient_id=pt["id"])
    reg = env.c.get("/api/reports/schedule-register").json()["rows"]
    mine = [row for row in reg if row["patient"] == pt["name"]]
    assert sorted((r["schedule"], r["qty"]) for r in mine) == [("H1", 2), ("NARCOTIC", 1)]


def test_allergy_and_duplicate_therapy_warnings_need_acknowledgement(env):
    a = env.item(generic=f"Amoxicillin{env.u}", mrp=10, allergy_class="penicillin")
    b = env.item(generic=a["generic_name"], mrp=12)
    env.grn(a, [("A", 10, 300)])
    env.grn(b, [("B", 10, 300)])
    pt = env.patient(allergies=["penicillin"])
    body = {"store_id": env.store["id"], "patient_id": pt["id"], "doctor_name": "Dr Z",
            "lines": [{"item_id": a["id"], "qty": 1}, {"item_id": b["id"], "qty": 1}],
            "payments": [{"mode": "CASH", "amount": 22}]}
    r = env.c.post("/api/op/dispense", json=body)
    assert r.status_code == 422 and r.json()["code"] == "compliance"
    types = {w["type"] for w in r.json()["warnings"]}
    assert types == {"ALLERGY", "DUPLICATE_THERAPY"}
    assert env.stock(a) == {"A": 10}
    body["acknowledge_warnings"] = True
    ok = env.c.post("/api/op/dispense", json=body)
    assert ok.status_code == 201 and len(ok.json()["warnings"]) >= 2


def test_prescription_load_and_single_use(env):
    it = env.item(schedule="H", mrp=20, gst=0)
    env.grn(it, [("B", 20, 300)])
    pt = env.patient()
    rx = env.post("/prescriptions", {"patient_id": pt["id"], "doctor_name": "Dr Rx",
                                     "lines": [{"item_id": it["id"], "qty": 2, "dosage": "1-0-1"}]})
    assert env.c.get("/api/prescriptions", params={"patient_id": pt["id"]}).json()[0]["rx_no"] == rx["rx_no"]
    env.sell(it, 2, prescription_id=rx["id"], patient_id=pt["id"])
    r = env.sell(it, 2, prescription_id=rx["id"], patient_id=pt["id"], expect=(409,))
    assert "already dispensed" in r["detail"]


def test_alternate_brand_lookup(env):
    g = f"Paracetamol{env.u}"  # unique so repeated runs on a persistent DB stay isolated
    a = env.item(generic=g, strength="650mg")
    b = env.item(generic=g, strength="650mg")
    env.item(generic=g, strength="500mg")
    env.grn(b, [("B", 7, 300)])
    alts = env.c.get(f"/api/items/{a['id']}/alternates", params={"store_id": env.store["id"]}).json()
    assert [x["id"] for x in alts] == [b["id"]] and alts[0]["available"] == 7


def _admit(env):
    pt = env.patient()
    adm = env.post("/admissions", {"patient_id": pt["id"], "ward": "ICU", "bed": "3"})
    return pt, adm


def test_ip_indent_partial_then_full_fulfilment_and_ipd_charge(env):
    it = env.item(mrp=100, gst=0)
    env.grn(it, [("IP", 6, 300)], store=env.ip_store)
    pt, adm = _admit(env)
    ind = env.post("/indents", {"admission_id": adm["id"], "lines": [{"item_id": it["id"], "qty": 10}]})
    assert any(i["id"] == ind["id"] for i in env.c.get("/api/indents", params={"status": "OPEN"}).json())
    f1 = env.post("/indents/%d/fulfil" % ind["id"], {"store_id": env.ip_store["id"]}, expect=(200,))
    assert f1["indent"]["status"] == "PARTIAL" and f1["indent"]["lines"][0]["qty_issued"] == 6
    assert f1["sale"]["charge_to"] == "IPD" and f1["sale"]["net_amount"] == 600 and f1["sale"]["payments"] == []
    env.grn(it, [("IP2", 10, 300)], store=env.ip_store)
    f2 = env.post("/indents/%d/fulfil" % ind["id"], {"store_id": env.ip_store["id"]}, expect=(200,))
    assert f2["indent"]["status"] == "FULFILLED" and f2["indent"]["lines"][0]["qty_issued"] == 10
    assert env.post("/indents/%d/fulfil" % ind["id"], {"store_id": env.ip_store["id"]}, expect=(409,))["code"] == "conflict"
    assert env.stock(it, env.ip_store) == {"IP": 0, "IP2": 6}


def test_ip_cash_and_discharged_patient_rules(env):
    it = env.item(mrp=50, gst=0)
    env.grn(it, [("IP", 10, 300)], store=env.ip_store)
    pt, adm = _admit(env)
    r = env.c.post("/api/ip/dispense", json={"admission_id": adm["id"], "store_id": env.ip_store["id"], "charge_to": "PAID",
                                             "lines": [{"item_id": it["id"], "qty": 2}], "payments": [{"mode": "CASH", "amount": 100}]})
    assert r.status_code == 201 and r.json()["sale"]["payments"][0]["amount"] == 100
    r = env.c.post("/api/ip/dispense", json={"admission_id": 99999999, "store_id": env.ip_store["id"],
                                             "lines": [{"item_id": it["id"], "qty": 1}]})
    assert r.status_code == 404


def test_op_return_restocks_and_blocks_over_return(env):
    it = env.item(mrp=100, gst=12)
    env.grn(it, [("B", 10, 300)])
    sale = env.sell(it, 5)["sale"]
    line = sale["lines"][0]
    ret = env.post("/op/returns", {"sale_id": sale["id"], "refund_mode": "CASH", "lines": [{"sale_line_id": line["id"], "qty": 2}]})
    assert ret["total_refund"] == round(line["net_amount"] * 2 / 5, 2)
    assert env.stock(it) == {"B": 7}
    r = env.post("/op/returns", {"sale_id": sale["id"], "lines": [{"sale_line_id": line["id"], "qty": 4}]}, expect=(409,))
    assert "already returned 2" in r["detail"]
    env.post("/op/returns", {"sale_id": sale["id"], "lines": [{"sale_line_id": line["id"], "qty": 3}]})
    assert env.c.get(f"/api/sales/{sale['id']}").json()["status"] == "RETURNED"
    assert env.stock(it) == {"B": 10}


def test_returns_are_scoped_by_sale_type(env):
    it = env.item(mrp=10, gst=0)
    env.grn(it, [("B", 10, 300)], store=env.ip_store)
    pt, adm = _admit(env)
    ip = env.post("/ip/dispense", {"admission_id": adm["id"], "store_id": env.ip_store["id"], "lines": [{"item_id": it["id"], "qty": 4}]})["sale"]
    r = env.post("/op/returns", {"sale_id": ip["id"], "lines": [{"sale_line_id": ip["lines"][0]["id"], "qty": 1}]}, expect=(422,))
    assert "expected OP/OTC" in r["detail"]
    ret = env.post("/ip/returns", {"sale_id": ip["id"], "lines": [{"sale_line_id": ip["lines"][0]["id"], "qty": 3}]})
    assert ret["refund_mode"] == "IPD" and ret["total_refund"] == 30
    assert env.stock(it, env.ip_store) == {"B": 9}


def test_reports_dashboard_and_exports(env):
    it = env.item(mrp=100, gst=12, reorder_level=1000)
    env.grn(it, [("B", 10, 20)])
    env.sell(it, 1, pay_mode="CARD")
    d = env.c.get("/api/dashboard").json()
    assert d["op"]["bills"] >= 1 and {m["mode"] for m in d["payment_modes"]} == {"CASH", "CARD", "UPI", "CREDIT"}
    assert [b["bucket"] for b in d["near_expiry"]] == ["Expired", "0-30 days", "31-60 days", "61-90 days"]
    assert d["near_expiry"][1]["quantity"] >= 9
    assert any(r["brand"] == it["brand_name"] for r in env.c.get("/api/reports/low-stock").json()["rows"])
    for name in ("stock-valuation", "daily-collection", "gst-summary", "expiry", "non-moving", "schedule-register"):
        assert env.c.get(f"/api/reports/{name}").status_code == 200, name
    csv = env.c.get("/api/reports/stock-valuation", params={"format": "csv"})
    assert csv.headers["content-type"].startswith("text/csv") and it["brand_name"] in csv.text
    pdf = env.c.get("/api/reports/gst-summary", params={"format": "pdf"})
    assert pdf.content[:5] == b"%PDF-"
    assert env.c.get("/api/reports/nope").status_code == 404
    _ = date, timedelta
