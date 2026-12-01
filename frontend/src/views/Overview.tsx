import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import type { Dashboard } from "../api/types";
import { ClinicalHeader } from "../components/ClinicalHeader";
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

  const kpiCards = [
    { label: "Today's Sales", value: money(todaySales), sub: "Previous day: ₹0.00", icon: "payments", icoCls: "ico-secondary" },
    { label: "OP Sales", value: money(d.op.amount), sub: `${d.op.bills} counter bills`, icon: "person", icoCls: "ico-info", testid: "kpi-op" },
    { label: "IPD Charges", value: money(d.ip.amount), sub: `${d.ip.bills} ward issues posted`, icon: "ward", icoCls: "ico-secondary", testid: "kpi-ip" },
    { label: "Emergency Sales", value: "₹0.00", sub: "0 emergency issues", icon: "emergency", icoCls: "ico-danger" },
    { label: "Pending Indents", value: String(d.pending_indents), sub: "Awaiting ward issue", icon: "pending_actions", icoCls: "ico-info", testid: "kpi-indents" },
    { label: "Stock Value", value: money(totalStockVal), sub: `${totalStockUnits} units available`, icon: "inventory_2", icoCls: "ico-success" },
    {
      label: "Low Stock",
      value: String(d.low_stock_count),
      sub: d.low_stock_count > 0 ? "Items below reorder level" : "All items in safe stock",
      icon: "warning",
      icoCls: "ico-warning",
      valColor: d.low_stock_count > 0 ? "#B45309" : undefined,
      subBold: d.low_stock_count > 0,
      testid: "kpi-lowstock",
    },
    {
      label: "Near Expiry",
      value: String(nearExpiryCount),
      sub: `${expiredCount} expired · ${nearExpiryCount} within 30 days`,
      icon: "event_busy",
      icoCls: "ico-danger",
      valColor: nearExpiryCount > 0 || expiredCount > 0 ? "#BA1A1A" : undefined,
      subColor: expiredCount > 0 ? "#BA1A1A" : undefined,
    },
  ];

  const ledgerItems = [
    { label: "OP Dispensations", count: d.op.bills, color: "#00544F", href: "#op" },
    { label: "IPD Issues", count: d.ip.bills, color: "#0369A1", href: "#ip" },
    { label: "Emergency Issues", count: 0, color: "#BA1A1A", href: "#op" },
    { label: "Returns Processed", count: 0, color: "#B45309", href: "#returns" },
    { label: "GRNs Received", count: 0, color: "#15803D", href: "#grn" },
    { label: "Stock Adjustments", count: 0, color: "#476461", href: "#inventory" },
  ];

  return (
    <div className="view-container">
      <ClinicalHeader
        breadcrumb="Dashboard"
        icon="medical_services"
        title="Pharmacy Dashboard"
        subtitle="Safe Medicines. Better Care."
        search={search}
        onSearchChange={setSearch}
        alertCount={totalAlerts}
        onAlertClick={load}
        actions={
          <>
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
          </>
        }
      />

      <Notice msg={msg} />

      {/* Balanced 4x2 KPI Grid */}
      <section aria-label="Key pharmacy metrics" className="dash-kpi-grid-4x2">
        {kpiCards.map((c) => (
          <article key={c.label} className="dash-kpi-card-v2" data-testid={c.testid}>
            <header className="kpi-v2-head">
              <div className="min-w-0">
                <p className="kpi-v2-label">{c.label}</p>
                <h2 className="kpi-v2-val" style={c.valColor ? { color: c.valColor } : undefined}>{c.value}</h2>
              </div>
              <div className={`kpi-v2-ico ${c.icoCls}`}>
                <span className="material-symbols-outlined" style={{ fontSize: 20 }} aria-hidden="true">{c.icon}</span>
              </div>
            </header>
            <div className="kpi-v2-foot">
              <span
                className="kpi-v2-sub"
                style={{
                  color: c.subColor ?? c.valColor,
                  fontWeight: c.subBold ? 700 : undefined,
                }}
              >
                {c.sub}
              </span>
            </div>
          </article>
        ))}
      </section>

      {/* Today's Pharmacy Activity (Live Operations Ledger) */}
      <section className="dash-ledger-section">
        <div className="dash-ledger-head">
          <h2>Today's Pharmacy Activity</h2>
          <span>Live Operations Ledger</span>
        </div>
        <div className="activity-ledger-grid">
          {ledgerItems.map((item) => (
            <a key={item.label} href={item.href} className="activity-item-v2">
              <span className="act-label">{item.label}</span>
              <span className="act-count" style={{ color: item.color }}>{item.count}</span>
            </a>
          ))}
        </div>
      </section>

      {/* Two-Column Financial & Expiry Tables */}
      <section className="grid2">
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
