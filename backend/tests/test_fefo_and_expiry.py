from datetime import date, timedelta

from sqlalchemy import update

from app.models import Batch


def test_fefo_picks_earliest_expiry_first_and_splits_across_batches(env):
    it = env.item(mrp=100)
    env.grn(it, [("LATE", 50, 400), ("EARLY", 30, 100), ("MID", 40, 250)])
    res = env.sell(it, 45)
    used = {env.c.get(f"/api/sales/{res['sale']['id']}").json()["lines"][i]["batch_id"]: l["qty"]
            for i, l in enumerate(res["sale"]["lines"])}
    assert sorted(used.values()) == [15, 30]  # EARLY fully (30) then 15 from MID
    assert env.stock(it) == {"LATE": 50, "EARLY": 0, "MID": 25}


def test_expired_batch_is_blocked_but_other_batches_serve(env, session):
    it = env.item()
    env.grn(it, [("GOOD", 10, 200), ("SOON", 10, 30)])
    # SOON expires (back-date it directly; receipt of expired goods is itself rejected)
    session.execute(update(Batch).where(Batch.item_id == it["id"], Batch.batch_no == "SOON")
                    .values(expiry_date=date.today() - timedelta(days=1)))
    session.commit()
    r = env.sell(it, 11, expect=(409,))
    assert r["code"] == "insufficient_stock" and r["expired_blocked"] == 10 and r["available"] == 10
    env.sell(it, 10)
    assert env.stock(it) == {"GOOD": 0, "SOON": 10}  # expired units untouched


def test_manual_pick_of_expired_batch_is_blocked(env, session):
    it = env.item()
    g = env.grn(it, [("X1", 10, 30)])
    bid = g["lines"][0]["batch_id"]
    session.execute(update(Batch).where(Batch.id == bid).values(expiry_date=date.today() - timedelta(days=2)))
    session.commit()
    body = {"store_id": env.store["id"], "lines": [{"item_id": it["id"], "qty": 1, "batch_id": bid}],
            "payments": [{"mode": "CASH", "amount": 100}]}
    r = env.c.post("/api/op/dispense", json=body)
    assert r.status_code == 409 and r.json()["code"] == "insufficient_stock"


def test_transfer_uses_fefo_and_keeps_batch_identity(env):
    it = env.item()
    env.grn(it, [("T-LATE", 20, 300), ("T-EARLY", 10, 90)])
    env.post("/transfers", {"from_store_id": env.store["id"], "to_store_id": env.store2["id"],
                            "lines": [{"item_id": it["id"], "qty": 15}]})
    assert env.stock(it) == {"T-LATE": 15, "T-EARLY": 0}
    assert env.stock(it, env.store2) == {"T-EARLY": 10, "T-LATE": 5}


def test_transfer_insufficient_stock_changes_nothing(env):
    it = env.item()
    env.grn(it, [("T1", 10, 300)])
    r = env.post("/transfers", {"from_store_id": env.store["id"], "to_store_id": env.store2["id"],
                                "lines": [{"item_id": it["id"], "qty": 11}]}, expect=(409,))
    assert r["code"] == "insufficient_stock"
    assert env.stock(it) == {"T1": 10} and env.stock(it, env.store2) == {}


def test_stock_adjustment_audit(env):
    it = env.item()
    g = env.grn(it, [("A1", 10, 300)])
    adj = env.post("/adjustments", {"batch_id": g["lines"][0]["batch_id"], "store_id": env.store["id"],
                                    "physical_qty": 7, "reason": "DAMAGE"})
    assert adj["delta"] == -3 and adj["system_qty"] == 10
    assert env.stock(it) == {"A1": 7}
    mv = env.c.get("/api/movements", params={"item_id": it["id"]}).json()
    assert sorted(m["qty_delta"] for m in mv) == [-3, 10]
