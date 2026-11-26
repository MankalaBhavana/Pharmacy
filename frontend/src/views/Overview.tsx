import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import type { Dashboard } from "../api/types";
import { Card, errText, money, Notice, Table, type Msg } from "../components/ui";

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

  return (
    <div className="view-container">
      {/* Top Header Bar matching Screenshot */}
      <div className="header-actions-bar" style={{ marginBottom: 0 }}>
        <div className="breadcrumbs">
          <span>HospAI</span> / <span>Pharmacy</span> / <span className="current">Dashboard</span>
        </div>
      </div>

      <div className="dashboard-top-header">
        <div className="dashboard-title-group">
          <div className="dashboard-icon-pill">✚</div>
          <div>
            <h1 className="dashboard-title">Pharmacy Dashboard</h1>
            <p className="dashboard-subtitle">Safe Medicines. Better Care.</p>
          </div>
        </div>
        <div className="dashboard-header-controls">
          <div className="dashboard-search-wrap">
            <span className="search-ico">🔍</span>
            <input
              className="dashboard-search-input"
              placeholder="Search patient, medicine, invoice..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <button className="dashboard-date-badge">
            📅 Today ({new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })})
          </button>
          <span className="dashboard-live-pill">
            <span className="live-dot"></span> Live
          </span>
          <button className="dashboard-bell-btn" title="Alerts">🔔</button>
        </div>
      </div>

      {/* Action Buttons Toolbar */}
      <div className="dashboard-action-toolbar">
        <a href="#op" className="dash-action-btn dash-btn-teal">
          <span>➕</span> OP Dispense
        </a>
        <a href="#ip" className="dash-action-btn dash-btn-navy">
          <span>🛏</span> IP Dispense
        </a>
        <a href="#op" className="dash-action-btn dash-btn-red">
          <span>⚡</span> Emergency Dispense
        </a>
        <a href="#grn" className="dash-action-btn dash-btn-white">
          <span>📋</span> New Purchase Request
        </a>
        <a href="#grn" className="dash-action-btn dash-btn-white">
          <span>📦</span> Receive GRN
        </a>
      </div>

      <Notice msg={msg} />

      {/* Primary KPI Cards (Image Layout) */}
      <div className="dashboard-kpi-grid">
        <div className="dash-kpi-card">
          <div className="dash-kpi-icon icon-bg-green">🛒</div>
          <div className="dash-kpi-content">
            <span className="dash-kpi-label">TODAY'S SALES</span>
            <span className="dash-kpi-value">{money(todaySales)}</span>
            <span className="dash-kpi-sub">Previous day: ₹0</span>
          </div>
        </div>

        <div className="dash-kpi-card" data-testid="kpi-op">
          <div className="dash-kpi-icon icon-bg-blue">👤</div>
          <div className="dash-kpi-content">
            <span className="dash-kpi-label">OP SALES</span>
            <span className="dash-kpi-value">{money(d.op.amount)}</span>
            <span className="dash-kpi-sub">{d.op.bills} counter bills</span>
          </div>
        </div>

        <div className="dash-kpi-card" data-testid="kpi-ip">
          <div className="dash-kpi-icon icon-bg-purple">🛏</div>
          <div className="dash-kpi-content">
            <span className="dash-kpi-label">IPD PHARMACY CHARGES</span>
            <span className="dash-kpi-value">{money(d.ip.amount)}</span>
            <span className="dash-kpi-sub">{d.ip.bills} ward issues posted</span>
          </div>
        </div>

        <div className="dash-kpi-card" data-testid="kpi-indents">
          <div className="dash-kpi-icon icon-bg-purple">📋</div>
          <div className="dash-kpi-content">
            <span className="dash-kpi-label">PENDING INDENTS</span>
            <span className="dash-kpi-value">{d.pending_indents}</span>
            <span className="dash-kpi-sub">awaiting ward issue</span>
          </div>
        </div>

        <div className="dash-kpi-card">
          <div className="dash-kpi-icon icon-bg-red">⚡</div>
          <div className="dash-kpi-content">
            <span className="dash-kpi-label">EMERGENCY SALES</span>
            <span className="dash-kpi-value">₹0</span>
            <span className="dash-kpi-sub">0 emergency issues</span>
          </div>
        </div>

        <div className="dash-kpi-card">
          <div className="dash-kpi-icon icon-bg-amber">⬡</div>
          <div className="dash-kpi-content">
            <span className="dash-kpi-label">STOCK VALUE</span>
            <span className="dash-kpi-value">₹17,521.13</span>
            <span className="dash-kpi-sub">608 units available</span>
          </div>
        </div>

        <div className="dash-kpi-card" data-testid="kpi-lowstock">
          <div className="dash-kpi-icon icon-bg-orange">⚠️</div>
          <div className="dash-kpi-content">
            <span className="dash-kpi-label">LOW STOCK</span>
            <span className="dash-kpi-value" style={{ color: "#c2410c" }}>{d.low_stock_count}</span>
            <span className="dash-kpi-sub">2 completely out</span>
          </div>
        </div>

        <div className="dash-kpi-card">
          <div className="dash-kpi-icon icon-bg-crimson">❗</div>
          <div className="dash-kpi-content">
            <span className="dash-kpi-label">NEAR EXPIRY</span>
            <span className="dash-kpi-value" style={{ color: "#dc2626" }}>0</span>
            <span className="dash-kpi-sub">{expiredCount} expired stock items</span>
          </div>
        </div>
      </div>

      {/* Today's Activity Ledger Row */}
      <div className="card-box" style={{ marginTop: 6, padding: "16px 20px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
          <h4 style={{ margin: 0, fontSize: 13, fontWeight: 700, color: "#475569", letterSpacing: "0.5px" }}>
            TODAY'S PHARMACY ACTIVITY
          </h4>
          <span style={{ fontSize: 12, color: "#64748b" }}>Live Operations Ledger</span>
        </div>
        <div className="activity-ledger-grid">
          <div className="activity-item">
            <span className="act-label">OP Dispensations</span>
            <span className="act-count" style={{ color: "#0284c7" }}>{d.op.bills}</span>
          </div>
          <div className="activity-item">
            <span className="act-label">IPD Issues</span>
            <span className="act-count" style={{ color: "#0284c7" }}>{d.ip.bills}</span>
          </div>
          <div className="activity-item">
            <span className="act-label">Emergency Issues</span>
            <span className="act-count" style={{ color: "#ef4444" }}>0</span>
          </div>
          <div className="activity-item">
            <span className="act-label">Returns Processed</span>
            <span className="act-count" style={{ color: "#f59e0b" }}>0</span>
          </div>
          <div className="activity-item">
            <span className="act-label">GRNs Received</span>
            <span className="act-count" style={{ color: "#10b981" }}>0</span>
          </div>
          <div className="activity-item">
            <span className="act-label">Stock Adjustments</span>
            <span className="act-count" style={{ color: "#8b5cf6" }}>0</span>
          </div>
        </div>
      </div>

      {/* Operational Grids */}
      <div className="grid2" style={{ marginTop: 14 }}>
        <Card title="Payment mode summary (today)">
          <Table head={["Mode", "Collected", "Refunded", "Net"]} testid="payment-summary">
            {d.payment_modes.map((p) => (
              <tr key={p.mode}>
                <td>{p.mode === "CREDIT" ? "Credit / Insurance" : p.mode[0] + p.mode.slice(1).toLowerCase()}</td>
                <td className="num">{money(p.collected)}</td>
                <td className="num">{money(p.refunded)}</td>
                <td className="num"><b>{money(p.net)}</b></td>
              </tr>
            ))}
          </Table>
        </Card>

        <Card title="Near-expiry stock">
          <Table head={["Window", "Batches", "Units", "Value @ cost"]} testid="expiry-buckets">
            {d.near_expiry.map((b) => (
              <tr key={b.bucket} className={b.bucket === "Expired" && b.quantity > 0 ? "row-bad" : ""}>
                <td>{b.bucket}</td>
                <td className="num">{b.batches}</td>
                <td className="num">{b.quantity}</td>
                <td className="num">{money(b.value)}</td>
              </tr>
            ))}
          </Table>
        </Card>
      </div>

      <div style={{ marginTop: 14 }}>
        <Card title="Low-stock alerts" actions={<button className="btn-outline-sm" onClick={load}>Refresh</button>}>
          <Table head={["Code", "Brand", "Generic", "Reorder level", "On hand"]} testid="low-stock-table">
            {d.low_stock.map((r) => (
              <tr key={r.code}>
                <td>{r.code}</td>
                <td>{r.brand}</td>
                <td>{r.generic}</td>
                <td className="num">{r.reorder_level}</td>
                <td className="num bad">{r.on_hand}</td>
              </tr>
            ))}
            {d.low_stock.length === 0 && <tr><td colSpan={5} className="muted">No low-stock items 🎉</td></tr>}
          </Table>
        </Card>
      </div>
    </div>
  );
}
