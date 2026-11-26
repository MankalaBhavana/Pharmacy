from datetime import date, timedelta

from sqlalchemy import select, text

from app.models import Batch, Item, StockMovement


def test_runs_on_postgres_16(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["postgres"].startswith("16"), r.json()


def test_item_persists_across_sessions(env, session):
    it = env.item()
    row = session.scalar(select(Item).where(Item.id == it["id"]))
    assert row is not None and row.brand_name == it["brand_name"]
    assert it["code"].startswith("ITM")


def test_migration_is_idempotent_and_non_destructive(env, session):
    from alembic import command
    from alembic.config import Config
    import os
    it = env.item()
    cfg = Config(os.path.join(os.path.dirname(__file__), "..", "alembic.ini"))
    cfg.set_main_option("script_location", os.path.join(os.path.dirname(__file__), "..", "alembic"))
    command.upgrade(cfg, "head")
    assert session.scalar(select(Item.id).where(Item.id == it["id"])) == it["id"]
    assert session.execute(text("select version_num from alembic_version")).scalar() == "0001"


def test_grn_creates_batches_stock_and_ledger(env, session):
    it = env.item()
    g = env.grn(it, [("B1", 100, 200, 10), ("B2", 50, 400)])
    assert len(g["lines"]) == 2 and g["grn_no"].startswith("GRN-")
    # free qty is added to stock and dilutes landed cost
    assert env.stock(it) == {"B1": 110, "B2": 50}
    b1 = next(l for l in g["lines"] if l["batch_no"] == "B1")
    assert b1["free_qty"] == 10
    expected = 60 * 100 * 1.12 / 110
    assert abs(b1["landed_cost"] - expected) < 0.001
    moves = session.scalars(select(StockMovement).where(StockMovement.item_id == it["id"])).all()
    assert sorted(m.qty_delta for m in moves) == [50, 110]
    assert session.scalar(select(Batch).where(Batch.item_id == it["id"], Batch.batch_no == "B1")) is not None


def test_grn_freight_is_allocated_into_landed_cost(env):
    it = env.item()
    body = {"vendor_id": env.vendor["id"], "store_id": env.store["id"], "invoice_no": f"F-{env.u}", "freight": 120,
            "lines": [{"item_id": it["id"], "batch_no": "FB", "qty": 100, "rate": 10, "mrp": 20, "gst_rate": 0,
                       "expiry_date": (date.today() + timedelta(days=300)).isoformat()}]}
    g = env.post("/grn", body)
    assert abs(g["lines"][0]["landed_cost"] - 11.2) < 1e-6  # (1000 + 120) / 100


def test_grn_rejects_expired_and_bad_dates(env):
    it = env.item()
    r = env.grn(it, [("OLD", 10, -5)], expect=(409,))
    assert r["code"] == "expired_batch"
    bad = {"vendor_id": env.vendor["id"], "store_id": env.store["id"], "invoice_no": f"X-{env.u}",
           "lines": [{"item_id": it["id"], "batch_no": "M", "qty": 1, "rate": 1, "mrp": 2,
                      "mfg_date": (date.today() + timedelta(days=400)).isoformat(),
                      "expiry_date": (date.today() + timedelta(days=300)).isoformat()}]}
    assert env.post("/grn", bad, expect=(422,))["code"] == "validation_failed"
    assert env.stock(it) == {}


def test_grn_duplicate_invoice_is_rejected_without_double_stock(env):
    it = env.item()
    env.grn(it, [("B1", 10, 200)], invoice="DUP-1")
    r = env.grn(it, [("B1", 10, 200)], invoice="DUP-1", expect=(409,))
    assert "already received" in r["detail"]
    assert env.stock(it) == {"B1": 10}


def test_grn_failure_rolls_back_whole_document(env):
    a, b = env.item(), env.item()
    body = {"vendor_id": env.vendor["id"], "store_id": env.store["id"], "invoice_no": f"RB-{env.u}",
            "lines": [{"item_id": a["id"], "batch_no": "OK", "qty": 5, "rate": 1, "mrp": 2,
                       "expiry_date": (date.today() + timedelta(days=300)).isoformat()},
                      {"item_id": b["id"], "batch_no": "BAD", "qty": 5, "rate": 1, "mrp": 2,
                       "expiry_date": (date.today() - timedelta(days=1)).isoformat()}]}
    env.post("/grn", body, expect=(409,))
    assert env.stock(a) == {} and env.stock(b) == {}


def test_po_receipt_progress(env):
    it = env.item()
    po = env.post("/purchase-orders", {"vendor_id": env.vendor["id"], "store_id": env.store["id"],
                                       "lines": [{"item_id": it["id"], "qty": 100, "rate": 60}]})
    exp = (date.today() + timedelta(days=300)).isoformat()
    line = {"item_id": it["id"], "batch_no": "P1", "qty": 40, "rate": 60, "mrp": 100, "expiry_date": exp}
    env.post("/grn", {"vendor_id": env.vendor["id"], "store_id": env.store["id"], "invoice_no": f"P-{env.u}-1", "po_id": po["id"], "lines": [line]})
    po1 = next(p for p in env.c.get("/api/purchase-orders").json() if p["id"] == po["id"])
    assert po1["status"] == "PARTIAL" and po1["lines"][0]["received_qty"] == 40
    line["batch_no"], line["qty"] = "P2", 60
    env.post("/grn", {"vendor_id": env.vendor["id"], "store_id": env.store["id"], "invoice_no": f"P-{env.u}-2", "po_id": po["id"], "lines": [line]})
    po2 = next(p for p in env.c.get("/api/purchase-orders").json() if p["id"] == po["id"])
    assert po2["status"] == "CLOSED"


def test_purchase_return_reduces_stock_and_blocks_overreturn(env):
    it = env.item()
    g = env.grn(it, [("R1", 20, 200)])
    bid = g["lines"][0]["batch_id"]
    pr = env.post("/purchase-returns", {"vendor_id": env.vendor["id"], "store_id": env.store["id"], "grn_id": g["id"],
                                        "lines": [{"batch_id": bid, "qty": 8}]})
    assert pr["debit_note_no"].startswith("PRN-") and pr["total_amount"] > 0
    assert env.stock(it) == {"R1": 12}
    r = env.post("/purchase-returns", {"vendor_id": env.vendor["id"], "store_id": env.store["id"],
                                       "lines": [{"batch_id": bid, "qty": 13}]}, expect=(409,))
    assert r["code"] == "insufficient_stock"
    assert env.stock(it) == {"R1": 12}
