import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import type { Dashboard } from "../api/types";
import { errText, money, Notice, type Msg } from "../components/ui";

export default function Overview() {
  const [d, setD] = useState<Dashboard | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const [search, setSearch] = useState("");

  const load = useCallback(() => {
    api.dashboard().then(setD).catch((e) => setMsg({ kind: "err", text: errText(e) }));
  }, []);
  useEffect(load, [load]);

  if (!d) return <Notice msg={msg} />;

  const todaySales = d.op.amount + d.ip.amount;
  const expiredCount = d.near_expiry.find((x) => x.bucket === "Expired")?.quantity || 0;
  const totalStockUnits = d.near_expiry.reduce((a, b) => a + b.quantity, 0);
  const totalStockVal = d.near_expiry.reduce((a, b) => a + b.value, 0);
  const nearExpiryCount = d.near_expiry.filter((x) => x.bucket !== "Expired").reduce((a, b) => a + b.quantity, 0);
  const totalAlerts = d.low_stock_count + expiredCount;

  const totalCollected = d.payment_modes.reduce((a, p) => a + p.collected, 0);
  const totalRefunded = d.payment_modes.reduce((a, p) => a + p.refunded, 0);
  const totalNet = d.payment_modes.reduce((a, p) => a + p.net, 0);

  const totalExpiryBatches = d.near_expiry.reduce((a, b) => a + b.batches, 0);
  const totalExpiryUnits = d.near_expiry.reduce((a, b) => a + b.quantity, 0);
  const totalExpiryValue = d.near_expiry.reduce((a, b) => a + b.value, 0);

  return (
    <div className="view-container">
      {/* Top Utility Header */}
      <div className="dash-utility-bar">
        <nav aria-label="Breadcrumb" className="breadcrumbs-clinical">
          <span className="crumb-brand">HospAI</span>
          <span className="material-symbols-outlined crumb-sep" aria-hidden="true">chevron_right</span>
          <span className="crumb-mid">Pharmacy</span>
          <span className="material-symbols-outlined crumb-sep" aria-hidden="true">chevron_right</span>
          <span className="crumb-current">Dashboard</span>
        </nav>

        <div className="dashboard-header-controls">
          <div className="dashboard-search-wrap">
            <span className="material-symbols-outlined search-ico" aria-hidden="true">search</span>
            <input
              id="pharmacy-global-search"
              type="search"
              className="dashboard-search-input"
              placeholder="Search patient, medicine, invoice..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="dashboard-date-badge">
            <span className="material-symbols-outlined" style={{ fontSize: 16, color: "#3E4947" }} aria-hidden="true">calendar_today</span>
            <span>Today · {new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span>
          </div>

          <span className="dashboard-live-pill" role="status">
            <span className="live-dot" aria-hidden="true"></span>
            <span>Live</span>
          </span>

          <div className="notif-btn-wrap">
            <button type="button" className="dashboard-bell-btn" title="Pharmacy alerts" onClick={load}>
              <span className="material-symbols-outlined" style={{ fontSize: 20 }}>notifications</span>
            </button>
            {totalAlerts > 0 && (
              <span className="notif-badge">{totalAlerts}</span>
            )}
          </div>
        </div>
      </div>

      {/* Page Heading & Clinical Quick Actions */}
      <div className="dashboard-top-header">
        <div className="dashboard-title-group">
          <div className="dashboard-icon-pill">
            <span className="material-symbols-outlined" style={{ fontSize: 24 }} aria-hidden="true">medical_services</span>
          </div>
          <div>
            <h1 className="dashboard-title">Pharmacy Dashboard</h1>
            <p className="dashboard-subtitle">Safe Medicines. Better Care.</p>
          </div>
        </div>

        <div className="dashboard-action-toolbar">
          <a href="#dispense" className="dash-action-btn dash-btn-pastel-primary">
            <span className="material-symbols-outlined" style={{ fontSize: 18 }} aria-hidden="true">medication</span>
            <span>Dispense</span>
          </a>
          <a href="#dispense" className="dash-action-btn dash-btn-pastel-danger">
            <span className="material-symbols-outlined" style={{ fontSize: 18 }} aria-hidden="true">emergency</span>
            <span>Emergency Dispense</span>
          </a>
          <a href="#grn" className="dash-action-btn dash-btn-pastel-secondary">
            <span className="material-symbols-outlined" style={{ fontSize: 18 }} aria-hidden="true">assignment_add</span>
            <span>New Purchase Request</span>
          </a>
          <a href="#grn" className="dash-action-btn dash-btn-pastel-secondary">
            <span className="material-symbols-outlined" style={{ fontSize: 18 }} aria-hidden="true">inventory</span>
            <span>Receive GRN</span>
          </a>
        </div>
      </div>

      <Notice msg={msg} />

      {/* Balanced 4x2 KPI Grid */}
      <section aria-label="Key pharmacy metrics" className="dash-kpi-grid-4x2">
        {/* 1. Today's Sales */}
        <article className="dash-kpi-card-v2">
          <header className="kpi-v2-head">
            <div className="min-w-0">
              <p className="kpi-v2-label">Today's Sales</p>
              <h2 className="kpi-v2-val">{money(todaySales)}</h2>
            </div>
            <div className="kpi-v2-ico ico-secondary">
              <span className="material-symbols-outlined" style={{ fontSize: 20 }} aria-hidden="true">payments</span>
            </div>
          </header>
          <div className="kpi-v2-foot">
            <span className="kpi-v2-sub">Previous day: ₹0.00</span>
          </div>
        </article>

        {/* 2. OP Sales */}
        <article className="dash-kpi-card-v2" data-testid="kpi-op">
          <header className="kpi-v2-head">
            <div className="min-w-0">
              <p className="kpi-v2-label">OP Sales</p>
              <h2 className="kpi-v2-val">{money(d.op.amount)}</h2>
            </div>
            <div className="kpi-v2-ico ico-info">
              <span className="material-symbols-outlined" style={{ fontSize: 20 }} aria-hidden="true">person</span>
            </div>
          </header>
          <div className="kpi-v2-foot">
            <span className="kpi-v2-sub">{d.op.bills} counter bills</span>
          </div>
        </article>

        {/* 3. IPD Charges */}
        <article className="dash-kpi-card-v2" data-testid="kpi-ip">
          <header className="kpi-v2-head">
            <div className="min-w-0">
              <p className="kpi-v2-label">IPD Charges</p>
              <h2 className="kpi-v2-val">{money(d.ip.amount)}</h2>
            </div>
            <div className="kpi-v2-ico ico-secondary">
              <span className="material-symbols-outlined" style={{ fontSize: 20 }} aria-hidden="true">ward</span>
            </div>
          </header>
          <div className="kpi-v2-foot">
            <span className="kpi-v2-sub">{d.ip.bills} ward issues posted</span>
          </div>
        </article>

        {/* 4. Emergency Sales */}
        <article className="dash-kpi-card-v2">
          <header className="kpi-v2-head">
            <div className="min-w-0">
              <p className="kpi-v2-label">Emergency Sales</p>
              <h2 className="kpi-v2-val">₹0.00</h2>
            </div>
            <div className="kpi-v2-ico ico-danger">
              <span className="material-symbols-outlined" style={{ fontSize: 20 }} aria-hidden="true">emergency</span>
            </div>
          </header>
          <div className="kpi-v2-foot">
            <span className="kpi-v2-sub">0 emergency issues</span>
          </div>
        </article>

        {/* 5. Pending Indents */}
        <article className="dash-kpi-card-v2" data-testid="kpi-indents">
          <header className="kpi-v2-head">
            <div className="min-w-0">
              <p className="kpi-v2-label">Pending Indents</p>
              <h2 className="kpi-v2-val">{d.pending_indents}</h2>
            </div>
            <div className="kpi-v2-ico ico-info">
              <span className="material-symbols-outlined" style={{ fontSize: 20 }} aria-hidden="true">pending_actions</span>
            </div>
          </header>
          <div className="kpi-v2-foot">
            <span className="kpi-v2-sub">Awaiting ward issue</span>
          </div>
        </article>

        {/* 6. Stock Value */}
        <article className="dash-kpi-card-v2">
          <header className="kpi-v2-head">
            <div className="min-w-0">
              <p className="kpi-v2-label">Stock Value</p>
              <h2 className="kpi-v2-val">{money(totalStockVal)}</h2>
            </div>
            <div className="kpi-v2-ico ico-success">
              <span className="material-symbols-outlined" style={{ fontSize: 20 }} aria-hidden="true">inventory_2</span>
            </div>
          </header>
          <div className="kpi-v2-foot">
            <span className="kpi-v2-sub">{totalStockUnits} units available</span>
          </div>
        </article>

        {/* 7. Low Stock */}
        <article className="dash-kpi-card-v2" data-testid="kpi-lowstock">
          <header className="kpi-v2-head">
            <div className="min-w-0">
              <p className="kpi-v2-label">Low Stock</p>
              <h2 className="kpi-v2-val" style={{ color: d.low_stock_count > 0 ? "#B45309" : undefined }}>{d.low_stock_count}</h2>
            </div>
            <div className="kpi-v2-ico ico-warning">
              <span className="material-symbols-outlined" style={{ fontSize: 20 }} aria-hidden="true">warning</span>
            </div>
          </header>
          <div className="kpi-v2-foot">
            <span className="kpi-v2-sub" style={{ color: d.low_stock_count > 0 ? "#B45309" : undefined, fontWeight: d.low_stock_count > 0 ? 700 : 400 }}>
              {d.low_stock_count > 0 ? "Items below reorder level" : "All items in safe stock"}
            </span>
          </div>
        </article>

        {/* 8. Near Expiry */}
        <article className="dash-kpi-card-v2">
          <header className="kpi-v2-head">
            <div className="min-w-0">
              <p className="kpi-v2-label">Near Expiry</p>
              <h2 className="kpi-v2-val" style={{ color: nearExpiryCount > 0 || expiredCount > 0 ? "#BA1A1A" : undefined }}>{nearExpiryCount}</h2>
            </div>
            <div className="kpi-v2-ico ico-danger">
              <span className="material-symbols-outlined" style={{ fontSize: 20 }} aria-hidden="true">event_busy</span>
            </div>
          </header>
          <div className="kpi-v2-foot">
            <span className="kpi-v2-sub" style={{ color: expiredCount > 0 ? "#BA1A1A" : undefined }}>
              {expiredCount} expired · {nearExpiryCount} within 30 days
            </span>
          </div>
        </article>
      </section>

      {/* Today's Pharmacy Activity (Live Operations Ledger) */}
      <section className="dash-ledger-section">
        <div className="dash-ledger-head">
          <h2>Today's Pharmacy Activity</h2>
          <span>Live Operations Ledger</span>
        </div>
        <div className="activity-ledger-grid">
          <a href="#dispense" className="activity-item-v2">
            <span className="act-label">OP Dispensations</span>
            <span className="act-count" style={{ color: "#00544F" }}>{d.op.bills}</span>
          </a>
          <a href="#dispense" className="activity-item-v2">
            <span className="act-label">IPD Issues</span>
            <span className="act-count" style={{ color: "#0369A1" }}>{d.ip.bills}</span>
          </a>
          <a href="#dispense" className="activity-item-v2">
            <span className="act-label">Emergency Issues</span>
            <span className="act-count" style={{ color: "#BA1A1A" }}>0</span>
          </a>
          <a href="#returns" className="activity-item-v2">
            <span className="act-label">Returns Processed</span>
            <span className="act-count" style={{ color: "#B45309" }}>0</span>
          </a>
          <a href="#grn" className="activity-item-v2">
            <span className="act-label">GRNs Received</span>
            <span className="act-count" style={{ color: "#15803D" }}>0</span>
          </a>
          <a href="#inventory" className="activity-item-v2">
            <span className="act-label">Stock Adjustments</span>
            <span className="act-count" style={{ color: "#476461" }}>0</span>
          </a>
        </div>
      </section>

      {/* Two-Column Financial & Expiry Tables */}
      <section className="grid2">
        {/* Payment Mode Summary */}
        <div className="dash-table-card">
          <div className="dash-table-head">
            <h2>Payment mode summary (today)</h2>
            <span className="dash-table-meta">{d.op.bills + d.ip.bills} settled bills</span>
          </div>
          <div className="table-responsive" style={{ marginBottom: 0 }}>
            <table className="dash-clinical-table" data-testid="payment-summary">
              <thead>
                <tr>
                  <th>Mode</th>
                  <th className="num">Collected</th>
                  <th className="num">Refunded</th>
                  <th className="num">Net</th>
                </tr>
              </thead>
              <tbody>
                {d.payment_modes.map((p) => (
                  <tr key={p.mode}>
                    <td>{p.mode === "CREDIT" ? "Credit / Insurance" : p.mode[0] + p.mode.slice(1).toLowerCase()}</td>
                    <td className="num">{money(p.collected)}</td>
                    <td className="num muted-cell">{money(p.refunded)}</td>
                    <td className="num"><b>{money(p.net)}</b></td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td><b>Total</b></td>
                  <td className="num"><b>{money(totalCollected)}</b></td>
                  <td className="num muted-cell"><b>{money(totalRefunded)}</b></td>
                  <td className="num" style={{ color: "#00544F" }}><b>{money(totalNet)}</b></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        {/* Near-Expiry Stock */}
        <div className="dash-table-card">
          <div className="dash-table-head">
            <h2>Near-expiry stock</h2>
            <a href="#inventory" className="dash-table-link">View batch ledger</a>
          </div>
          <div className="table-responsive" style={{ marginBottom: 0 }}>
            <table className="dash-clinical-table" data-testid="expiry-buckets">
              <thead>
                <tr>
                  <th>Window</th>
                  <th className="num">Batches</th>
                  <th className="num">Units</th>
                  <th className="num">Value @ cost</th>
                </tr>
              </thead>
              <tbody>
                {d.near_expiry.map((b) => {
                  const pillClass =
                    b.bucket === "Expired"
                      ? "exp-pill exp-pill-err"
                      : b.bucket.startsWith("0")
                      ? "exp-pill exp-pill-warn"
                      : b.bucket.startsWith("31")
                      ? "exp-pill exp-pill-info"
                      : "exp-pill exp-pill-neutral";
                  return (
                    <tr key={b.bucket} className={b.bucket === "Expired" && b.quantity > 0 ? "row-bad" : ""}>
                      <td><span className={pillClass}>{b.bucket}</span></td>
                      <td className="num" style={b.bucket === "Expired" && b.batches > 0 ? { color: "#BA1A1A", fontWeight: 700 } : undefined}>{b.batches}</td>
                      <td className="num">{b.quantity}</td>
                      <td className="num" style={b.bucket === "Expired" && b.value > 0 ? { color: "#BA1A1A", fontWeight: 700 } : undefined}><b>{money(b.value)}</b></td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td><b>Total at risk</b></td>
                  <td className="num"><b>{totalExpiryBatches}</b></td>
                  <td className="num"><b>{totalExpiryUnits}</b></td>
                  <td className="num"><b>{money(totalExpiryValue)}</b></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </section>

      {/* Low Stock & Reorder Alerts */}
      <section className="dash-table-card">
        <div className="dash-table-head">
          <div>
            <h2>Low stock &amp; reorder alerts</h2>
            <p className="dash-table-sub">Critical formulary items below minimum ward buffer</p>
          </div>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <a href="#inventory" className="dash-table-link">View all {d.low_stock_count} items</a>
            <button className="btn-outline-sm" onClick={load}>Refresh</button>
          </div>
        </div>
        <div className="table-responsive" style={{ marginBottom: 0 }}>
          <table className="dash-clinical-table" data-testid="low-stock-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Medicine</th>
                <th>Generic</th>
                <th className="num">In Stock</th>
                <th className="num">Reorder Level</th>
                <th className="num">Action</th>
              </tr>
            </thead>
            <tbody>
              {d.low_stock.map((r) => (
                <tr key={r.code}>
                  <td><span className="mono-code">{r.code}</span></td>
                  <td><b>{r.brand}</b></td>
                  <td className="muted-cell">{r.generic}</td>
                  <td className="num bad"><b>{r.on_hand}</b></td>
                  <td className="num muted-cell">{r.reorder_level}</td>
                  <td className="num">
                    <a href="#grn" className="dash-po-btn">Create PO</a>
                  </td>
                </tr>
              ))}
              {d.low_stock.length === 0 && (
                <tr><td colSpan={6} className="muted">No low-stock items 🎉</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
