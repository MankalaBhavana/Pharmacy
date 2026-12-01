import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import type { Vendor } from "../api/types";
import { errText, Notice, PhoneInput, type Msg } from "../components/ui";
import { useRef_ } from "../store";

export default function Suppliers() {
  const { reload: reloadRef } = useRef_();
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [search, setSearch] = useState("");
  const [showAddModal, setShowAddModal] = useState(false);
  const [editVendor, setEditVendor] = useState<Vendor | null>(null);
  const [ledgerVendor, setLedgerVendor] = useState<Vendor | null>(null);
  const [msg, setMsg] = useState<Msg>(null);

  const load = useCallback(() => {
    api.vendors().then(setVendors).catch((e) => setMsg({ kind: "err", text: errText(e) }));
    reloadRef().catch(() => {});
  }, [reloadRef]);

  useEffect(load, [load]);

  const filtered = vendors.filter((v) => {
    const q = search.toLowerCase();
    return v.name.toLowerCase().includes(q) || (v.phone ?? "").includes(q) || (v.gstin ?? "").toLowerCase().includes(q);
  });

  const exportCSV = () => {
    const rows = [["Supplier Name", "Contact Person", "Phone", "GST Number", "Status"]];
    filtered.forEach((v) => rows.push([v.name, v.address ?? "-", v.phone ?? "-", v.gstin ?? "-", v.is_active ? "active" : "inactive"]));
    const csvContent = "data:text/csv;charset=utf-8," + rows.map((e) => e.join(",")).join("\n");
    const link = document.createElement("a");
    link.href = encodeURI(csvContent);
    link.download = "suppliers.csv";
    link.click();
  };

  return (
    <div className="view-container">
      <div className="header-actions-bar">
        <div className="breadcrumbs">
          <span>HospAI</span> / <span>Pharmacy</span> / <span className="current">Suppliers</span>
        </div>
        <div className="action-buttons">
          <button className="btn-secondary" onClick={() => setShowAddModal(true)}>+ Add Supplier</button>
          <button className="btn-outline" onClick={load}>Refresh</button>
        </div>
      </div>

      <div className="card-box">
        <Notice msg={msg} />
        <div className="search-filter-bar">
          <input
            className="search-input"
            placeholder="Search suppliers by name, phone, or GST..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <span className="count-text">Showing {filtered.length} suppliers</span>
          <button className="btn-outline" onClick={exportCSV}>Export CSV</button>
        </div>

        <div className="table-responsive">
          <table className="clean-table">
            <thead>
              <tr>
                <th>Supplier Name</th>
                <th>Contact Person</th>
                <th>Phone / Mobile</th>
                <th>GST Number</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((v) => (
                <tr key={v.id}>
                  <td><b>{v.name}</b></td>
                  <td>{v.address || "-"}</td>
                  <td>{v.phone || "-"}</td>
                  <td>{v.gstin || "-"}</td>
                  <td><span className="badge-pill active">active</span></td>
                  <td>
                    <div className="btn-group-sm">
                      <button className="btn-outline-sm" onClick={() => setLedgerVendor(v)}>View Ledger</button>
                      <button className="btn-outline-sm" onClick={() => setEditVendor(v)}>Edit</button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr><td colSpan={6} className="muted">No suppliers found. Click "+ Add Supplier" to register one.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {(showAddModal || editVendor) && (
        <SupplierModal
          vendor={editVendor}
          onClose={() => { setShowAddModal(false); setEditVendor(null); }}
          onSaved={() => { setShowAddModal(false); setEditVendor(null); load(); }}
        />
      )}

      {ledgerVendor && (
        <SupplierLedgerModal vendor={ledgerVendor} onClose={() => setLedgerVendor(null)} />
      )}
    </div>
  );
}

function SupplierModal({ vendor, onClose, onSaved }: { vendor: Vendor | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(vendor?.name ?? "");
  const [contact, setContact] = useState(vendor?.address ?? "");
  const [phone, setPhone] = useState(vendor?.phone ?? "");
  const [gstin, setGstin] = useState(vendor?.gstin ?? "");
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!name.trim()) return setMsg({ kind: "err", text: "Supplier name is required" });
    setBusy(true);
    try {
      if (vendor) {
        await api.updateVendor(vendor.id, { name: name.trim(), address: contact.trim(), phone: phone.trim(), gstin: gstin.trim() });
      } else {
        await api.createVendor({ name: name.trim(), address: contact.trim(), phone: phone.trim(), gstin: gstin.trim() });
      }
      onSaved();
    } catch (e) {
      setMsg({ kind: "err", text: errText(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-dialog">
        <div className="modal-header">
          <div>
            <h3>{vendor ? "Edit Supplier" : "Register New Supplier"}</h3>
            <p className="modal-subtitle">Configure distributor information, contact person, and GSTIN.</p>
          </div>
          <button className="modal-close-btn" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">
          <div className="form-col" style={{ marginBottom: 12 }}>
            <label>Supplier / Distributor Name *</label>
            <input placeholder="e.g. Medplus pharma" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="form-row-2">
            <div className="form-col">
              <label>Contact Person</label>
              <input placeholder="e.g. Sales Executive / Name" value={contact} onChange={(e) => setContact(e.target.value)} />
            </div>
            <div className="form-col">
              <label>Phone / Mobile</label>
              <PhoneInput
                value={phone}
                onChange={(formatted) => setPhone(formatted)}
                placeholder="Enter mobile number"
              />
            </div>
          </div>
          <div className="form-col" style={{ marginTop: 12 }}>
            <label>GST Number</label>
            <input placeholder="e.g. 29ABCDE1234F1Z5" value={gstin} onChange={(e) => setGstin(e.target.value)} />
          </div>
          <Notice msg={msg} />
        </div>
        <div className="modal-footer">
          <button className="btn-outline" onClick={onClose}>Cancel</button>
          <button className="btn-primary-teal" disabled={busy} onClick={save}>
            {busy ? "Saving…" : vendor ? "Update Supplier" : "Save Supplier"}
          </button>
        </div>
      </div>
    </div>
  );
}

function SupplierLedgerModal({ vendor, onClose }: { vendor: Vendor; onClose: () => void }) {
  return (
    <div className="modal-backdrop">
      <div className="modal-dialog" style={{ maxWidth: 680 }}>
        <div className="modal-header">
          <div>
            <h3>Supplier Ledger: {vendor.name}</h3>
            <p className="modal-subtitle">Delivery receipts, debit notes, and payment balances.</p>
          </div>
          <button className="modal-close-btn" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">
          <div className="kpi-mini-grid">
            <div className="kpi-mini"><span>Total Invoices</span><b>₹0.00</b></div>
            <div className="kpi-mini"><span>Returns / Debit Notes</span><b>₹0.00</b></div>
            <div className="kpi-mini"><span>Net Balance Payable</span><b>₹0.00</b></div>
          </div>
          <table className="clean-table" style={{ marginTop: 16 }}>
            <thead><tr><th>Date</th><th>Doc #</th><th>Type</th><th>Amount</th><th>Status</th></tr></thead>
            <tbody>
              <tr><td colSpan={5} className="muted" style={{ textAlign: "center", padding: "24px 0" }}>No outstanding unsettled transactions for this vendor.</td></tr>
            </tbody>
          </table>
        </div>
        <div className="modal-footer">
          <button className="btn-outline" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
