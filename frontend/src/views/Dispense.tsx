import { useEffect, useState } from "react";
import { ClinicalHeader } from "../components/ClinicalHeader";
import IpDispense from "./IpDispense";
import OpDispense from "./OpDispense";

export type DispenseTab = "op" | "ip";

export default function Dispense({ initialTab = "op" }: { initialTab?: DispenseTab }) {
  const [tab, setTab] = useState<DispenseTab>(initialTab);
  const [search, setSearch] = useState("");

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  return (
    <div className="view-container" data-testid="view-dispense">
      <ClinicalHeader
        breadcrumb="Dispense"
        icon="medication"
        title="Dispense Medicine"
        subtitle="Outpatient counter billing & inpatient ward issue"
        search={search}
        onSearchChange={setSearch}
        actions={
          <div className="dispense-header-right">
            <div className="dispense-seg-tabs" role="tablist" aria-label="Dispense mode">
              <button
                type="button"
                role="tab"
                aria-selected={tab === "op"}
                data-testid="dispense-tab-op"
                className={`dispense-seg-btn ${tab === "op" ? "active" : ""}`}
                onClick={() => setTab("op")}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 18 }} aria-hidden="true">medication</span>
                <span>OP Dispense</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "ip"}
                data-testid="dispense-tab-ip"
                className={`dispense-seg-btn ${tab === "ip" ? "active" : ""}`}
                onClick={() => setTab("ip")}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 18 }} aria-hidden="true">ward</span>
                <span>IP Dispense</span>
              </button>
            </div>

            <span className="dashboard-live-pill">
              <span className="live-dot" aria-hidden="true"></span>
              <span>{tab === "op" ? "OP Counter Active" : "IP Pharmacy Active"}</span>
            </span>
          </div>
        }
      />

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
