"""Database cleanup script.

Safe by default: refuses to wipe user data unless `--confirm-wipe-all` is passed.
Use `--clean-e2e-only` to remove only `E2E%` / test-prefixed records.
"""
import sys
from app.db import SessionLocal
import app.models as m


def clean_e2e_only():
    """Remove only E2E-prefixed test stores, vendors, and items without touching user data."""
    with SessionLocal() as s:
        s.query(m.Store).filter(m.Store.name.like("E2E%")).delete(synchronize_session=False)
        s.query(m.Vendor).filter(m.Vendor.name.like("E2E%")).delete(synchronize_session=False)
        s.query(m.Item).filter(m.Item.brand_name.like("E2E%")).delete(synchronize_session=False)
        s.commit()
        print("Cleaned E2E-prefixed test records only; user data preserved.")


def clean_database():
    with SessionLocal() as s:
        print("Cleaning up all sample, seeded, and test records...")
        
        # 1. Leaf / child tables first
        s.query(m.ScheduleRegister).delete(synchronize_session=False)
        s.query(m.SaleReturnLine).delete(synchronize_session=False)
        s.query(m.SaleReturn).delete(synchronize_session=False)
        s.query(m.IPCharge).delete(synchronize_session=False)
        s.query(m.Payment).delete(synchronize_session=False)
        s.query(m.SaleLine).delete(synchronize_session=False)
        s.query(m.Sale).delete(synchronize_session=False)

        s.query(m.WardIndentLine).delete(synchronize_session=False)
        s.query(m.WardIndent).delete(synchronize_session=False)
        s.query(m.Admission).delete(synchronize_session=False)
        s.query(m.Patient).delete(synchronize_session=False)

        s.query(m.PurchaseReturnLine).delete(synchronize_session=False)
        s.query(m.PurchaseReturn).delete(synchronize_session=False)

        s.query(m.StockTransferLine).delete(synchronize_session=False)
        s.query(m.StockTransfer).delete(synchronize_session=False)
        s.query(m.StockAdjustment).delete(synchronize_session=False)
        s.query(m.StockMovement).delete(synchronize_session=False)
        s.query(m.StockBalance).delete(synchronize_session=False)

        s.query(m.GRNLine).delete(synchronize_session=False)
        s.query(m.GRN).delete(synchronize_session=False)
        s.query(m.POLine).delete(synchronize_session=False)
        s.query(m.PurchaseOrder).delete(synchronize_session=False)
        s.query(m.PRLine).delete(synchronize_session=False)
        s.query(m.PurchaseRequisition).delete(synchronize_session=False)

        s.query(m.PrescriptionLine).delete(synchronize_session=False)
        s.query(m.Prescription).delete(synchronize_session=False)

        s.query(m.Batch).delete(synchronize_session=False)
        
        # 2. Delete all items and vendors (fresh start)
        s.query(m.Item).delete(synchronize_session=False)
        s.query(m.Vendor).delete(synchronize_session=False)
        
        # 3. Clean test stores, ensure standard 4 hospital department locations exist
        s.query(m.Store).filter(m.Store.name.like('E2E%')).delete(synchronize_session=False)
        
        stores_data = [
            {"name": "Main Pharmacy Store", "store_type": "MAIN", "location": "Ground Floor - Central Warehouse"},
            {"name": "OP Counter 1", "store_type": "OP_COUNTER", "location": "Ground Floor - OP OPD Block"},
            {"name": "IP Pharmacy", "store_type": "IP_PHARMACY", "location": "1st Floor - IP Inpatient Ward"},
            {"name": "ICU Ward Sub-Store", "store_type": "WARD", "location": "2nd Floor - Critical Care Unit"},
        ]
        for sd in stores_data:
            existing = s.query(m.Store).filter_by(name=sd["name"]).first()
            if not existing:
                s.add(m.Store(name=sd["name"], store_type=sd["store_type"], location=sd["location"], is_active=True))

        s.commit()
        print("Database successfully wiped clean of all sample/seeded records!")

if __name__ == "__main__":
    if "--confirm-wipe-all" in sys.argv:
        clean_database()
    elif "--clean-e2e-only" in sys.argv:
        clean_e2e_only()
    else:
        print("Refusing to wipe database without --confirm-wipe-all (or use --clean-e2e-only). User data preserved.")
