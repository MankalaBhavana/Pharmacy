import { useState } from "react";
import type { InsuranceClaim } from "../api/types";
import { money, Notice, type Msg } from "../components/ui";

const MOCK_CLAIMS: InsuranceClaim[] = [
  {
    id: 1,
    claim_no: "CLM-202611-0012",
    patient_name: "Ramesh Sharma (UHID-00104)",
    payer_name: "Star Health & Allied Insurance",
    policy_no: "SH-992384102",
    approval_no: "AUTH-88231",
    bill_amount: 14250,
    claimed_amount: 14250,
    approved_amount: 13800,
    status: "Settled",
    created_at: "2026-11-20T10:15:00",
  },
  {
    id: 2,
    claim_no: "CLM-202611-0045",
    patient_name: "Priya Nair (UHID-00219)",
    payer_name: "MediAssist TPA (ICICI Lombard)",
    policy_no: "ICICI-GRP-44120",
    approval_no: "AUTH-99120",
    bill_amount: 8650,
    claimed_amount: 8650,
    approved_amount: 8650,
    status: "Pre-Auth Approved",
    created_at: "2026-11-24T14:30:00",
  },
  {
    id: 3,
    claim_no: "CLM-202611-0062",
    patient_name: "Venkatesh Rao (UHID-00340)",
    payer_name: "Vidal Health TPA",
    policy_no: "VID-8812039",
    approval_no: null,
    bill_amount: 19800,
    claimed_amount: 19800,
    approved_amount: 0,
    status: "Submitted",
    created_at: "2026-11-25T09:45:00",
  },
  {
    id: 4,
    claim_no: "CLM-202611-0071",
    patient_name: "Anita Deshmukh (UHID-00412)",
    payer_name: "HDFC ERGO General Insurance",
    policy_no: "HDFC-IND-55912",
    approval_no: "QUERY-104",
    bill_amount: 6200,
    claimed_amount: 6200,
    approved_amount: 0,
    status: "Query Raised",
    created_at: "2026-11-26T11:20:00",
  },
];

export default function InsuranceClaims() {
  const [claims, setClaims] = useState<InsuranceClaim[]>(MOCK_CLAIMS);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [activeClaim, setActiveClaim] = useState<InsuranceClaim | null>(null);

  const filtered = claims.filter((c) => {
    const q = search.toLowerCase();
    const matchQ = c.claim_no.toLowerCase().includes(q) || c.patient_name.toLowerCase().includes(q) || c.payer_name.toLowerCase().includes(q);
    if (!matchQ) return false;
    if (filter === "all") return true;
    return c.status === filter;
  });

  const totalClaimed = claims.reduce((a, c) => a + c.claimed_amount, 0);
  const totalApproved = claims.reduce((a, c) => a + c.approved_amount, 0);

  return (
    <div className="view-container">
      <div className="header-actions-bar">
        <div className="breadcrumbs">
          <span>HospAI</span> / <span>Pharmacy</span> / <span className="current">Insurance Claims</span>
        </div>
        <div className="action-buttons">
          <button className="btn-secondary" onClick={() => setShowModal(true)}>+ New Pre-Auth / Claim</button>
          <button className="btn-outline" onClick={() => setClaims([...MOCK_CLAIMS])}>Refresh</button>
        </div>
      </div>

      <div className="page-intro-header">
        <h2>Insurance &amp; TPA Cashless Claims</h2>
        <p className="page-intro-subtitle">
          Real-time pharmacy billing dispatch, cashless approval tracking, pre-authorizations, and TPA reconciliation.
        </p>
      </div>

      <div className="kpis-grid-4">
        <div className="kpi-card-styled">
          <div className="kpi-icon-pill icon-blue">🛡️</div>
          <div className="kpi-info">
            <span className="kpi-label">TOTAL CLAIMED</span>
            <b className="kpi-val">{money(totalClaimed)}</b>
            <small className="kpi-meta">{claims.length} claims submitted</small>
          </div>
        </div>

        <div className="kpi-card-styled">
          <div className="kpi-icon-pill icon-green">✅</div>
          <div className="kpi-info">
            <span className="kpi-label">APPROVED / SETTLED</span>
            <b className="kpi-val">{money(totalApproved)}</b>
            <small className="kpi-meta">{Math.round((totalApproved / (totalClaimed || 1)) * 100)}% clearance rate</small>
          </div>
        </div>

        <div className="kpi-card-styled">
          <div className="kpi-icon-pill icon-cyan">🕒</div>
          <div className="kpi-info">
            <span className="kpi-label">PENDING CASHLESS</span>
            <b className="kpi-val">{claims.filter((c) => c.status === "Pre-Auth Approved" || c.status === "Submitted").length}</b>
            <small className="kpi-meta">Awaiting TPA final clearance</small>
          </div>
        </div>

        <div className="kpi-card-styled">
          <div className="kpi-icon-pill icon-amber">❓</div>
          <div className="kpi-info">
            <span className="kpi-label">QUERIES RAISED</span>
            <b className="kpi-val">{claims.filter((c) => c.status === "Query Raised").length}</b>
            <small className="kpi-meta">Discharge summary needed</small>
          </div>
        </div>
      </div>

      <div className="card-box" style={{ marginTop: 20 }}>
        <div className="tab-nav-bar" style={{ marginBottom: 16 }}>
          <button className={filter === "all" ? "tab-btn active" : "tab-btn"} onClick={() => setFilter("all")}>All Claims ({claims.length})</button>
          <button className={filter === "Pre-Auth Approved" ? "tab-btn active" : "tab-btn"} onClick={() => setFilter("Pre-Auth Approved")}>Pre-Auth Approved</button>
          <button className={filter === "Submitted" ? "tab-btn active" : "tab-btn"} onClick={() => setFilter("Submitted")}>Submitted</button>
          <button className={filter === "Settled" ? "tab-btn active" : "tab-btn"} onClick={() => setFilter("Settled")}>Settled</button>
          <button className={filter === "Query Raised" ? "tab-btn active" : "tab-btn"} onClick={() => setFilter("Query Raised")}>Queries</button>
        </div>

        <div className="search-filter-bar">
          <input
            className="search-input"
            placeholder="Search claim by patient, policy no, or TPA..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <span className="count-text">Showing {filtered.length} claims</span>
        </div>

        <div className="table-responsive">
          <table className="clean-table">
            <thead>
              <tr>
                <th>Claim #</th>
                <th>Patient Name</th>
                <th>Payer / TPA</th>
                <th>Policy / Member ID</th>
                <th className="num">Bill Amount</th>
                <th className="num">Claimed Amount</th>
                <th className="num">Approved Amount</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => (
                <tr key={c.id}>
                  <td><b>{c.claim_no}</b></td>
                  <td>{c.patient_name}</td>
                  <td><span className="badge-pill">{c.payer_name}</span></td>
                  <td>{c.policy_no}</td>
                  <td className="num">{money(c.bill_amount)}</td>
                  <td className="num">{money(c.claimed_amount)}</td>
                  <td className="num"><b className="text-bold-green">{money(c.approved_amount)}</b></td>
                  <td>
                    <span className={`badge-pill ${c.status === "Settled" ? "active" : c.status === "Pre-Auth Approved" ? "badge-teal" : c.status === "Query Raised" ? "badge-warn" : ""}`}>
                      {c.status}
                    </span>
                  </td>
                  <td>
                    <button className="btn-outline-sm" onClick={() => setActiveClaim(c)}>View Pre-Auth</button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr><td colSpan={9} className="muted" style={{ textAlign: "center", padding: "24px 0" }}>No insurance claims matching filter.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <NewClaimModal
          onClose={() => setShowModal(false)}
          onAdd={(cl) => { setClaims([cl, ...claims]); setShowModal(false); }}
        />
      )}

      {activeClaim && (
        <ClaimDetailModal claim={activeClaim} onClose={() => setActiveClaim(null)} />
      )}
    </div>
  );
}

function NewClaimModal({ onClose, onAdd }: { onClose: () => void; onAdd: (c: InsuranceClaim) => void }) {
  const [patient, setPatient] = useState("");
  const [payer, setPayer] = useState("Star Health & Allied Insurance");
  const [policy, setPolicy] = useState("");
  const [amount, setAmount] = useState("5000");
  const [msg, setMsg] = useState<Msg>(null);

  const submit = () => {
    if (!patient.trim() || !policy.trim()) {
      return setMsg({ kind: "err", text: "Patient name and policy number are required" });
    }
    const amt = Number(amount) || 0;
    const newClaim: InsuranceClaim = {
      id: Date.now(),
      claim_no: `CLM-202611-${Math.floor(1000 + Math.random() * 9000)}`,
      patient_name: patient.trim(),
      payer_name: payer,
      policy_no: policy.trim(),
      approval_no: `AUTH-${Math.floor(10000 + Math.random() * 90000)}`,
      bill_amount: amt,
      claimed_amount: amt,
      approved_amount: amt,
      status: "Pre-Auth Approved",
      created_at: new Date().toISOString(),
    };
    onAdd(newClaim);
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-dialog">
        <div className="modal-header">
          <div>
            <h3>Initiate Cashless Insurance Pre-Auth</h3>
            <p className="modal-subtitle">Submit pharmacy invoice bundle to TPA for cashless insurance approval.</p>
          </div>
          <button className="modal-close-btn" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">
          <div className="form-col" style={{ marginBottom: 12 }}>
            <label>Patient Name / UHID *</label>
            <input placeholder="e.g. Ramesh Sharma (UHID-00104)" value={patient} onChange={(e) => setPatient(e.target.value)} />
          </div>
          <div className="form-row-2">
            <div className="form-col">
              <label>Insurance Provider / TPA *</label>
              <select value={payer} onChange={(e) => setPayer(e.target.value)}>
                <option value="Star Health & Allied Insurance">Star Health & Allied Insurance</option>
                <option value="MediAssist TPA (ICICI Lombard)">MediAssist TPA (ICICI Lombard)</option>
                <option value="Vidal Health TPA">Vidal Health TPA</option>
                <option value="HDFC ERGO General Insurance">HDFC ERGO General Insurance</option>
                <option value="Paramount Health TPA">Paramount Health TPA</option>
                <option value="Heritage Health TPA">Heritage Health TPA</option>
              </select>
            </div>
            <div className="form-col">
              <label>Policy / Member ID *</label>
              <input placeholder="e.g. SH-992384102" value={policy} onChange={(e) => setPolicy(e.target.value)} />
            </div>
          </div>
          <div className="form-col" style={{ marginTop: 12 }}>
            <label>Estimated Pharmacy Bill Amount (₹) *</label>
            <input type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <Notice msg={msg} />
        </div>
        <div className="modal-footer">
          <button className="btn-outline" onClick={onClose}>Cancel</button>
          <button className="btn-primary-teal" onClick={submit}>Submit Pre-Auth</button>
        </div>
      </div>
    </div>
  );
}

function ClaimDetailModal({ claim, onClose }: { claim: InsuranceClaim; onClose: () => void }) {
  return (
    <div className="modal-backdrop">
      <div className="modal-dialog">
        <div className="modal-header">
          <div>
            <h3>Pre-Authorization Approval Details</h3>
            <p className="modal-subtitle">{claim.claim_no} · {claim.payer_name}</p>
          </div>
          <button className="modal-close-btn" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">
          <div className="kpi-mini-grid">
            <div className="kpi-mini"><span>Approval Number</span><b>{claim.approval_no || "Under Review"}</b></div>
            <div className="kpi-mini"><span>Claim Status</span><b className="text-teal">{claim.status}</b></div>
            <div className="kpi-mini"><span>Approved Limit</span><b className="text-bold-green">{money(claim.approved_amount)}</b></div>
          </div>
          <div style={{ marginTop: 16 }}>
            <p><b>Patient:</b> {claim.patient_name}</p>
            <p><b>Policy / Card ID:</b> {claim.policy_no}</p>
            <p><b>Submission Date:</b> {new Date(claim.created_at).toLocaleString()}</p>
            <p><b>Settlement Mechanism:</b> Direct NEFT to Hospital Pharmacy Account on discharge.</p>
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn-outline" onClick={() => window.print()}>Print Approval Letter</button>
          <button className="btn-primary-teal" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
}
