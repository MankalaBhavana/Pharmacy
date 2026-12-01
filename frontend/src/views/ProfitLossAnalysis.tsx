import { useEffect, useState } from "react";
import { api } from "../api/client";
import type { ProfitAnalysis, ProfitItem } from "../api/types";
import { errText, money, Notice, type Msg } from "../components/ui";

export default function ProfitLossAnalysis() {
  const [range, setRange] = useState<"today" | "mtd" | "30d" | "custom">("mtd");
  const [data, setData] = useState<ProfitAnalysis | null>(null);
  const [search, setSearch] = useState("");
  const [mfgFilter, setMfgFilter] = useState("all");
  const [msg, setMsg] = useState<Msg>(null);

  const load = () => {
    api.profitAnalysis(range).then(setData).catch((e) => setMsg({ kind: "err", text: errText(e) }));
  };

  useEffect(load, [range]);

  const items = (data?.items ?? []).filter((item) => {
    const q = search.toLowerCase();
    return item.medicine_name.toLowerCase().includes(q) || item.generic_name.toLowerCase().includes(q);
  });

  return (
    <div className="view-container">
      <div className="header-actions-bar">
        <div className="breadcrumbs">
          <span>HospAI</span> / <span>Pharmacy</span> / <span className="current">Profit & Loss Analysis</span>
        </div>
        <div className="filter-pill-group">
          <button className={range === "today" ? "pill-btn active" : "pill-btn"} onClick={() => setRange("today")}>Today</button>
          <button className={range === "mtd" ? "pill-btn active" : "pill-btn"} onClick={() => setRange("mtd")}>Month-to-date</button>
          <button className={range === "30d" ? "pill-btn active" : "pill-btn"} onClick={() => setRange("30d")}>Last 30 days</button>
          <button className={range === "custom" ? "pill-btn active" : "pill-btn"} onClick={() => setRange("custom")}>Custom</button>
        </div>
      </div>

      <div className="page-intro-header">
        <h2>Medicine Profit Analysis</h2>
        <p className="page-intro-subtitle">
          Cost from the latest verified GRN, sale price from the live dispensing lots, profit from actual OP/IP sales net of returns.
        </p>
      </div>

      <Notice msg={msg} />

      <div className="kpis-grid-4">
        <div className="kpi-card-styled">
          <div className="kpi-icon-pill icon-blue">💰</div>
          <div className="kpi-info">
            <span className="kpi-label">TOTAL PROFIT (MTD)</span>
            <b className="kpi-val">{money(data?.total_profit ?? 0)}</b>
            <small className="kpi-meta">Today: {money(data?.today_profit ?? 0)} · {data?.profit_margin_pct ?? 0}% margin</small>
          </div>
        </div>

        <div className="kpi-card-styled">
          <div className="kpi-icon-pill icon-cyan">%</div>
          <div className="kpi-info">
            <span className="kpi-label">AVG SUPPLIER MARGIN</span>
            <b className="kpi-val">{data?.avg_supplier_margin ?? 0}%</b>
            <small className="kpi-meta">Median of {data?.medicine_count ?? 0} medicines · 0 below cost</small>
          </div>
        </div>

        <div className="kpi-card-styled">
          <div className="kpi-icon-pill icon-green">🏆</div>
          <div className="kpi-info">
            <span className="kpi-label">TOP PERFORMING MEDICINE</span>
            <b className="kpi-val-text">{data?.top_performing?.name || "None"}</b>
            <small className="kpi-meta">{money(data?.top_performing?.profit ?? 0)} profit · {data?.top_performing?.units_sold ?? 0} sold</small>
          </div>
        </div>

        <div className="kpi-card-styled">
          <div className="kpi-icon-pill icon-amber">⏳</div>
          <div className="kpi-info">
            <span className="kpi-label">NEAR EXPIRY MARGIN LOSS</span>
            <b className="kpi-val">{money(data?.near_expiry_loss ?? 0)}</b>
            <small className="kpi-meta">No stock expiring within 30 days</small>
          </div>
        </div>
      </div>

      <div className="search-filter-bar" style={{ marginTop: 20 }}>
        <input
          className="search-input"
          placeholder="Search patient, medicine, invoice..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="filter-group">
          <label style={{ fontSize: 12, color: "var(--muted)", marginRight: 6 }}>View by Manufacturer</label>
          <select value={mfgFilter} onChange={(e) => setMfgFilter(e.target.value)}>
            <option value="all">All manufacturers</option>
            <option value="micro">Micro Labs Ltd</option>
            <option value="sun">Sun Pharma</option>
            <option value="cipla">Cipla Ltd</option>
          </select>
        </div>
      </div>

      <div className="profit-content-layout">
        <div className="profit-table-card">
          <div className="table-responsive">
            <table className="clean-table table-profit">
              <thead>
                <tr>
                  <th>MEDICINE NAME</th>
                  <th className="num">COST PRICE (₹)</th>
                  <th className="num">SALE PRICE (₹)</th>
                  <th className="num">UNITS SOLD</th>
                  <th className="num">PROFIT EARNED (₹)</th>
                </tr>
              </thead>
              <tbody>
                {items.map((it) => (
                  <tr key={it.id}>
                    <td>
                      <div className="med-title"><b>{it.medicine_name}</b></div>
                      <div className="med-sub">medicine · {it.in_stock} in stock</div>
                    </td>
                    <td className="num">
                      <div><b>{money(it.cost_price)}</b></div>
                      <div className="muted-xs">{it.batch_no ? `GRN-${it.batch_no}` : "Latest GRN"}</div>
                    </td>
                    <td className="num">
                      <div><b>{money(it.sale_price)}</b></div>
                      <div className="text-teal-xs">+{money(it.margin_per_unit)}/unit ({it.margin_pct}%)</div>
                    </td>
                    <td className="num">
                      <div><b>{it.units_sold}</b></div>
                      <div className="muted-xs">{it.units_returned} returned</div>
                    </td>
                    <td className="num">
                      <div className="text-bold-green"><b>{money(it.profit)}</b></div>
                      <div className="muted-xs">on {money(it.revenue)} rev</div>
                    </td>
                  </tr>
                ))}
                {items.length === 0 && (
                  <tr><td colSpan={5} className="muted" style={{ textAlign: "center", padding: "30px 0" }}>No sales records found for this period.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="profit-trends-card">
          <div className="trends-header">
            <h4>Profit Trends - Top Medicines</h4>
            <span className="trends-date">01 Nov 2026 – 26 Nov 2026</span>
          </div>

          <div className="trends-list">
            {(data?.trends ?? items.slice(0, 7)).length === 0 ? (
              <p className="muted" style={{ fontSize: 13, textAlign: "center", padding: "20px 0" }}>No profit trends recorded yet.</p>
            ) : (
              (data?.trends ?? items.slice(0, 7)).map((t: ProfitItem, idx: number) => {
                const maxProfit = data?.trends?.[0]?.profit || 1;
                const pct = Math.min(100, Math.max(15, Math.round((t.profit / maxProfit) * 100)));
                return (
                  <div className="trend-row" key={t.id || idx}>
                    <div className="trend-info">
                      <span className="trend-name">{t.medicine_name}</span>
                      <span className="trend-val">{money(t.profit)}</span>
                    </div>
                    <div className="trend-progress-track">
                      <div className="trend-progress-bar" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="trend-sub">{t.units_sold} units sold</span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
