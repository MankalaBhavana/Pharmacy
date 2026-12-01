import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { api } from "../api/client";
import type { BatchStock, Dashboard } from "../api/types";

interface ClinicalHeaderProps {
  breadcrumb: string;
  icon: string;
  title: string;
  subtitle: string;
  search?: string;
  onSearchChange?: (val: string) => void;
  alertCount?: number;
  onAlertClick?: () => void;
  actions?: ReactNode;
}

/** Shared clinical utility header + page heading matching pharmacy_dashboard.html. */
export function ClinicalHeader({
  breadcrumb,
  icon,
  title,
  subtitle,
  search = "",
  onSearchChange,
  alertCount,
  onAlertClick,
  actions,
}: ClinicalHeaderProps) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [lowStock, setLowStock] = useState<Dashboard["low_stock"]>([]);
  const [expiredBatches, setExpiredBatches] = useState<BatchStock[]>([]);
  const [liveCount, setLiveCount] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);

  const loadAlerts = useCallback(async () => {
    setLoading(true);
    try {
      const [dash, batches] = await Promise.all([
        api.dashboard(),
        api.stock({}),
      ]);
      const exp = batches
        .filter((b) => b.expired || b.days_to_expiry <= 30)
        .sort((a, b) => a.days_to_expiry - b.days_to_expiry);
      setLowStock(dash.low_stock);
      setExpiredBatches(exp);
      setLiveCount(dash.low_stock.length + exp.length);
    } catch {
      // ignore background alert fetch errors
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAlerts();
  }, [loadAlerts]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  const badgeCount = alertCount ?? liveCount;

  const toggleAlerts = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      loadAlerts();
      onAlertClick?.();
    }
  };

  return (
    <>
      <div className="dash-utility-bar">
        <nav aria-label="Breadcrumb" className="breadcrumbs-clinical">
          <span className="crumb-brand">HospAI</span>
          <span className="material-symbols-outlined crumb-sep" aria-hidden="true">chevron_right</span>
          <span className="crumb-mid">Pharmacy</span>
          <span className="material-symbols-outlined crumb-sep" aria-hidden="true">chevron_right</span>
          <span className="crumb-current">{breadcrumb}</span>
        </nav>

        <div className="dashboard-header-controls">
          <div className="dashboard-search-wrap">
            <span className="material-symbols-outlined search-ico" aria-hidden="true">search</span>
            <input
              type="search"
              className="dashboard-search-input"
              placeholder="Search patient, medicine, invoice..."
              value={search}
              onChange={(e) => onSearchChange?.(e.target.value)}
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

          <div className="notif-btn-wrap" ref={wrapRef}>
            <button
              type="button"
              data-testid="notif-bell-btn"
              className="dashboard-bell-btn"
              title="View Low Stock & Expired Batch Alerts"
              aria-expanded={open}
              onClick={toggleAlerts}
            >
              <span className="material-symbols-outlined" style={{ fontSize: 20 }}>notifications</span>
            </button>
            {badgeCount > 0 && <span className="notif-badge">{badgeCount}</span>}

            {open && (
              <div className="notif-popover" data-testid="notif-panel" role="dialog" aria-label="Pharmacy alerts">
                <div className="notif-popover-head">
                  <div>
                    <h3>Pharmacy Alerts</h3>
                    <span>Low stock &amp; expired / near-expiry batches</span>
                  </div>
                  <button type="button" className="modal-close-btn" onClick={() => setOpen(false)}>✕</button>
                </div>

                {loading && <div className="notif-empty">Loading alerts…</div>}

                {!loading && (
                  <div className="notif-popover-body">
                    <div className="notif-section">
                      <div className="notif-section-title">
                        <span className="material-symbols-outlined" style={{ fontSize: 16, color: "#B45309" }}>warning</span>
                        <span>Low Stock Medicines ({lowStock.length})</span>
                        <a href="#grn" onClick={() => setOpen(false)} className="notif-section-link">Create PO</a>
                      </div>
                      {lowStock.length === 0 ? (
                        <p className="notif-empty">All medicines are above reorder level.</p>
                      ) : (
                        <ul className="notif-list">
                          {lowStock.map((item) => (
                            <li key={item.code} className="notif-item">
                              <div className="notif-item-main">
                                <b>{item.brand}</b>
                                <small>{item.generic} · {item.code}</small>
                              </div>
                              <span className="exp-pill exp-pill-warn">
                                {item.on_hand} / {item.reorder_level}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="notif-section">
                      <div className="notif-section-title">
                        <span className="material-symbols-outlined" style={{ fontSize: 16, color: "#BA1A1A" }}>event_busy</span>
                        <span>Expired &amp; Near-Expiry Batches ({expiredBatches.length})</span>
                        <a href="#inventory" onClick={() => setOpen(false)} className="notif-section-link">View Stock</a>
                      </div>
                      {expiredBatches.length === 0 ? (
                        <p className="notif-empty">No expired or near-expiry batches.</p>
                      ) : (
                        <ul className="notif-list">
                          {expiredBatches.map((b) => (
                            <li key={`${b.batch_id}-${b.store_id}`} className="notif-item">
                              <div className="notif-item-main">
                                <b>{b.item_name}</b>
                                <small>Batch {b.batch_no} · {b.store_name} · Exp {b.expiry_date}</small>
                              </div>
                              <span className={b.expired ? "exp-pill exp-pill-err" : "exp-pill exp-pill-warn"}>
                                {b.expired ? `EXPIRED (${b.quantity})` : `${b.days_to_expiry}d (${b.quantity})`}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="dashboard-top-header">
        <div className="dashboard-title-group">
          <div className="dashboard-icon-pill">
            <span className="material-symbols-outlined" style={{ fontSize: 24 }} aria-hidden="true">{icon}</span>
          </div>
          <div>
            <h1 className="dashboard-title">{title}</h1>
            <p className="dashboard-subtitle">{subtitle}</p>
          </div>
        </div>

        {actions && <div className="dashboard-action-toolbar">{actions}</div>}
      </div>
    </>
  );
}
