"""Dynamic CSV / OCR-text extraction (pure functions + upload endpoint)."""
from datetime import date

from app.models import Item
from app.services import import_parser as ip


def _items():
    mk = lambda i, brand, gen, st, mrp: Item(id=i, code=f"C{i}", brand_name=brand, generic_name=gen, strength=st,
                                             gst_rate=12, default_mrp=mrp, pack_size=10)
    return [mk(1, "Dolo 650", "Paracetamol", "650mg", 30), mk(2, "Augmentin 625", "Amoxicillin+Clav", "625mg", 200)]


def test_dates_cover_common_invoice_formats():
    assert ip.parse_date("03/27") == date(2027, 3, 31)
    assert ip.parse_date("Feb-2028") == date(2028, 2, 29)
    assert ip.parse_date("15-08-2027") == date(2027, 8, 15)
    assert ip.parse_date("2027-12-01") == date(2027, 12, 1)
    assert ip.parse_date("garbage") is None


def test_csv_with_arbitrary_header_names_and_delimiter():
    csv = ("Particulars;Batch No.;Exp Date;Qty Recd;Free;PTR;M.R.P;GST %\n"
           "DOLO-650 TAB;DL123;03/27;100;10;22.5;30;12\n"
           "Augmentin 625 Tablets;AG9X1;Aug-2027;50;0;140;200;12\n"
           "Mystery Syrup;ZZ1;12/28;5;0;10;20;5\n"
           "Total;;;155;;;;\n")
    rows = ip.parse_csv_text(csv, _items())
    assert len(rows) == 3  # 'Total' row dropped
    d = rows[0]
    assert (d["item_id"], d["batch_no"], d["expiry_date"], d["qty"], d["free_qty"], d["rate"], d["mrp"]) == \
           (1, "DL123", "2027-03-31", 100, 10, 22.5, 30.0)
    assert rows[1]["item_id"] == 2 and rows[1]["expiry_date"] == "2027-08-31"
    assert rows[2]["item_id"] is None and any("not matched" in w for w in rows[2]["warnings"])


def test_csv_unnamed_date_columns_are_sniffed_from_content():
    csv = "Item,Batch,Dates,Qty,Rate\nDolo 650,B1,03/27,10,5\nAugmentin 625,B2,04/28,10,5\n"
    rows = ip.parse_csv_text(csv, _items())
    assert rows[0]["expiry_date"] == "2027-03-31"


def test_free_text_table_from_ocr_with_header_row():
    text = ("TAX INVOICE  Sun Distributors\n"
            "Item Name        Batch    Expiry   Qty   Rate    MRP\n"
            "Dolo 650         DL77     05/28    200   22.00   30.00\n"
            "Augmentin 625    AG55     06/27    20    140.00  200.00\n")
    rows = ip.parse_free_text(text, _items())
    assert [(r["item_id"], r["batch_no"], r["qty"]) for r in rows] == [(1, "DL77", 200), (2, "AG55", 20)]


def test_free_text_lines_without_header():
    text = "1 Dolo 650 Tab DL88 07/28 100 10 22.00 30.00 12\nsome footer without numbers\n"
    rows = ip.parse_free_text(text, _items())
    assert len(rows) == 1
    r = rows[0]
    assert r["item_id"] == 1 and r["batch_no"] == "DL88" and r["expiry_date"] == "2028-07-31"
    assert (r["qty"], r["free_qty"], r["rate"], r["mrp"], r["gst_rate"]) == (100, 10, 22.0, 30.0, 12.0)


def test_extract_endpoint_then_grn_roundtrip(env):
    it = env.item(generic="Metformin", mrp=40)
    it2 = env.c.get("/api/items", params={"q": it["brand_name"]}).json()[0]
    csv = f"Product,Lot,Expiry,Quantity,Rate,MRP\n{it2['brand_name']} 500mg,LT1,12/29,30,25,40\n".encode()
    r = env.c.post("/api/grn/extract", files={"file": ("inv.csv", csv, "text/csv")})
    assert r.status_code == 200, r.text
    line = r.json()["lines"][0]
    assert r.json()["source"] == "CSV" and line["item_id"] == it["id"] and line["expiry_date"] == "2029-12-31"
    g = env.post("/grn", {"vendor_id": env.vendor["id"], "store_id": env.store["id"], "invoice_no": f"IMP-{env.u}", "source": "CSV",
                          "lines": [{"item_id": line["item_id"], "batch_no": line["batch_no"], "expiry_date": line["expiry_date"],
                                     "qty": line["qty"], "rate": line["rate"], "mrp": line["mrp"]}]})
    assert g["source"] == "CSV" and env.stock(it) == {"LT1": 30}


def test_extract_rejects_unsupported_and_empty(env):
    assert env.c.post("/api/grn/extract", files={"file": ("x.exe", b"MZ", "application/octet-stream")}).status_code == 422
    assert env.c.post("/api/grn/extract", files={"file": ("e.csv", b"a,b\n", "text/csv")}).status_code == 422
