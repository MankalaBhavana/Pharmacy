import { useEffect, useState } from "react";
import IpDispense from "./IpDispense";
import OpDispense from "./OpDispense";

export type DispenseTab = "op" | "ip";

export default function Dispense({ initialTab = "op" }: { initialTab?: DispenseTab }) {
  const [tab, setTab] = useState<DispenseTab>(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  return (
    <div className="view-container" data-testid="view-dispense">
      <div className="header-actions-bar">
        <div className="breadcrumbs">
          <span>HospAI</span> / <span>Pharmacy</span> / <span className="current">Dispense</span>
        </div>
        <div className="action-buttons">
          <span className="dashboard-live-pill">
            <span className="live-dot"></span>
            {tab === "op" ? "OP Counter Active" : "IP Pharmacy Active"}
          </span>
        </div>
      </div>

      <div className="tab-nav-bar" role="tablist" aria-label="Dispense mode">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "op"}
          data-testid="dispense-tab-op"
          className={`tab-btn ${tab === "op" ? "active" : ""}`}
          onClick={() => setTab("op")}
        >
          💊 OP Dispense
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "ip"}
          data-testid="dispense-tab-ip"
          className={`tab-btn ${tab === "ip" ? "active" : ""}`}
          onClick={() => setTab("ip")}
        >
          🛏 IP Dispense
        </button>
      </div>

      {tab === "op" ? (
        <div data-testid="view-op">
          <OpDispense embedded />
        </div>
      ) : (
        <div data-testid="view-ip">
          <IpDispense />
        </div>
      )}
    </div>
  );
}
