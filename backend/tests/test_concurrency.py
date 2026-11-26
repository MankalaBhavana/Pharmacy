"""Concurrent stock operations against real PostgreSQL row locks (separate sessions / connections)."""
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta

import pytest
from sqlalchemy import select, func

from app.db import SessionLocal
from app.errors import DomainError
from app.models import Batch, StockBalance
from app.services import inventory, sales


def _run_parallel(fn, n):
    with ThreadPoolExecutor(max_workers=n) as ex:
        futs = [ex.submit(fn, i) for i in range(n)]
        return [f.result() for f in futs]


def _total(session, item_id, store_id):
    return session.scalar(select(func.coalesce(func.sum(StockBalance.quantity), 0)).join(Batch, Batch.id == StockBalance.batch_id)
                          .where(Batch.item_id == item_id, StockBalance.store_id == store_id))


def test_concurrent_op_dispensing_never_oversells(env, session):
    it = env.item(mrp=10, gst=0)
    env.grn(it, [("C1", 10, 100), ("C2", 10, 200)])  # 20 units; 12 buyers x 3 = 36 demanded
    store_id = env.store["id"]

    def buyer(_):
        s = SessionLocal()
        try:
            sales.create_sale(s, sale_type="OTC", store_id=store_id, lines=[sales.LineReq(it["id"], 3)],
                              customer_name="walk-in", payments=[{"mode": "CASH", "amount": 30}])
            s.commit()
            return "ok"
        except DomainError as e:
            s.rollback()
            return e.code
        finally:
            s.close()

    results = _run_parallel(buyer, 12)
    assert results.count("ok") == 6 and results.count("insufficient_stock") == 6, results
    session.expire_all()
    assert _total(session, it["id"], store_id) == 2  # 20 - 6*3, never negative
    assert min(env.stock(it).values()) >= 0


def test_concurrent_mixed_multi_item_sales_do_not_deadlock(env, session):
    a, b = env.item(mrp=10, gst=0), env.item(mrp=10, gst=0)
    env.grn(a, [("A", 40, 100)])
    env.grn(b, [("B", 40, 100)])
    store_id = env.store["id"]

    def buyer(i):
        s = SessionLocal()
        order = [a, b] if i % 2 else [b, a]  # opposite request order on purpose
        try:
            sales.create_sale(s, sale_type="OTC", store_id=store_id, customer_name="w",
                              lines=[sales.LineReq(x["id"], 1) for x in order], payments=[{"mode": "CASH", "amount": 20}])
            s.commit()
            return "ok"
        except Exception as e:  # deadlock would surface as DBAPIError here
            s.rollback()
            return type(e).__name__
        finally:
            s.close()

    assert set(_run_parallel(buyer, 16)) == {"ok"}
    session.expire_all()
    assert _total(session, a["id"], store_id) == 24 and _total(session, b["id"], store_id) == 24


def test_concurrent_transfers_and_sales_conserve_stock(env, session):
    it = env.item(mrp=10, gst=0)
    env.grn(it, [("T", 30, 100)])
    src, dst = env.store["id"], env.store2["id"]

    def op(i):
        s = SessionLocal()
        try:
            if i % 2:
                inventory.transfer_stock(s, src, dst, [(it["id"], 4)])
            else:
                sales.create_sale(s, sale_type="OTC", store_id=src, customer_name="w", lines=[sales.LineReq(it["id"], 4)],
                                  payments=[{"mode": "CASH", "amount": 40}])
            s.commit()
            return "ok"
        except DomainError as e:
            s.rollback()
            return e.code
        finally:
            s.close()

    res = _run_parallel(op, 12)  # 6 transfers + 6 sales x 4 = 48 demanded of 30 available
    ok_t = sum(1 for i, r in enumerate(res) if i % 2 and r == "ok")
    ok_s = sum(1 for i, r in enumerate(res) if not i % 2 and r == "ok")
    assert ok_t * 4 + ok_s * 4 <= 30 and set(res) <= {"ok", "insufficient_stock"}
    session.expire_all()
    assert _total(session, it["id"], src) == 30 - 4 * (ok_t + ok_s)
    assert _total(session, it["id"], dst) == 4 * ok_t


def test_concurrent_returns_cannot_exceed_sold_quantity(env, session):
    it = env.item(mrp=10, gst=0)
    env.grn(it, [("R", 10, 100)])
    sale = env.sell(it, 5)["sale"]
    line_id = sale["lines"][0]["id"]

    def ret(_):
        s = SessionLocal()
        try:
            sales.create_sale_return(s, sale["id"], [{"sale_line_id": line_id, "qty": 2}])
            s.commit()
            return "ok"
        except DomainError as e:
            s.rollback()
            return e.code
        finally:
            s.close()

    res = _run_parallel(ret, 8)
    assert res.count("ok") == 2 and res.count("conflict") == 6, res  # only 4 of 5 units returnable in chunks of 2
    session.expire_all()
    assert _total(session, it["id"], env.store["id"]) == 5 + 4


def test_concurrent_duplicate_grn_invoice_creates_one_receipt(env, session):
    it = env.item()
    inv = f"CONC-{env.u}"
    exp = date.today() + timedelta(days=300)

    def receive(_):
        s = SessionLocal()
        try:
            from app.services import procurement
            procurement.create_grn(s, vendor_id=env.vendor["id"], store_id=env.store["id"], invoice_no=inv,
                                   lines=[{"item_id": it["id"], "batch_no": "Z", "qty": 10, "rate": 5, "mrp": 9, "expiry_date": exp}])
            s.commit()
            return "ok"
        except DomainError as e:
            s.rollback()
            return e.code
        finally:
            s.close()

    res = _run_parallel(receive, 6)
    assert res.count("ok") == 1, res
    session.expire_all()
    assert _total(session, it["id"], env.store["id"]) == 10


@pytest.mark.parametrize("qty", [-1, 0])
def test_non_positive_quantities_rejected(env, qty):
    it = env.item()
    env.grn(it, [("B", 5, 100)])
    r = env.c.post("/api/op/dispense", json={"store_id": env.store["id"], "lines": [{"item_id": it["id"], "qty": qty}],
                                             "payments": [{"mode": "CASH", "amount": 1}]})
    assert r.status_code == 422
