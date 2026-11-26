import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import type { Item, ItemIn, Schedule } from "../api/types";
import { errText, Notice, Table, type Msg } from "../components/ui";
import { useRef_ } from "../store";

export default function Settings() {
  const [tab, setTab] = useState<"master" | "dosage" | "stores" | "print">("master");
  const [items, setItems] = useState<Item[]>([]);
  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(() => typeof window !== "undefined" && window.location.hash === "#drugs");
  const [editItem, setEditItem] = useState<Item | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const { stores } = useRef_();

  const load = useCallback(() => {
    api.items(search).then(setItems).catch((e) => setMsg({ kind: "err", text: errText(e) }));
  }, [search]);

  useEffect(load, [load]);

  const filtered = items.filter((i) => {
    const q = search.toLowerCase();
    return i.brand_name.toLowerCase().includes(q) || i.generic_name.toLowerCase().includes(q) || i.code.toLowerCase().includes(q);
  });

  return (
    <div className="view-container">
      <div className="header-actions-bar">
        <div className="breadcrumbs">
          <span>HospAI</span> / <span>Pharmacy</span> / <span className="current">Settings</span>
        </div>
        <div className="action-buttons">
          <button className="btn-secondary" data-testid="btn-add-medicine" onClick={() => { setEditItem(null); setShowModal(true); }}>
            + Add Medicine to Master
          </button>
          <button className="btn-outline" onClick={load}>Refresh</button>
        </div>
      </div>

      <div className="tab-nav-bar">
        <button className={tab === "master" ? "tab-btn active" : "tab-btn"} onClick={() => setTab("master")}>
          Medicine Master ({items.length})
        </button>
        <button className={tab === "dosage" ? "tab-btn active" : "tab-btn"} onClick={() => setTab("dosage")}>
          Dosage Forms & Categories
        </button>
        <button className={tab === "stores" ? "tab-btn active" : "tab-btn"} onClick={() => setTab("stores")}>
          Store & Rack Locations
        </button>
        <button className={tab === "print" ? "tab-btn active" : "tab-btn"} onClick={() => setTab("print")}>
          Print & Label Settings
        </button>
      </div>

      {tab === "master" && (
        <div className="card-box">
          <Notice msg={msg} testid="item-msg" />
          <div className="search-filter-bar">
            <input
              className="search-input"
              placeholder="Search master catalog..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <span className="count-text">Showing {filtered.length} medicines</span>
          </div>

          <div className="table-responsive">
            <table className="clean-table" data-testid="item-table">
              <thead>
                <tr>
                  <th>Brand / Commercial Name</th>
                  <th>Generic Composition</th>
                  <th>Dosage Form</th>
                  <th>Strength</th>
                  <th>Reorder Level</th>
                  <th>GST %</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((it) => (
                  <tr key={it.id}>
                    <td><b>{it.brand_name}</b> <small className="muted">({it.code})</small></td>
                    <td>{it.generic_name}</td>
                    <td><span className="badge-pill">{it.dosage_form}</span></td>
                    <td>{it.strength || "-"}</td>
                    <td className="num">{it.reorder_level}</td>
                    <td className="num">{it.gst_rate}%</td>
                    <td><span className={it.is_active ? "badge-pill active" : "badge-pill inactive"}>{it.is_active ? "active" : "inactive"}</span></td>
                    <td>
                      <button className="btn-outline-sm" onClick={() => { setEditItem(it); setShowModal(true); }}>Edit</button>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr><td colSpan={8} className="muted">No medicines found. Click "+ Add Medicine to Master" above.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "dosage" && (
        <div className="card-box">
          <h3>Dosage Forms & Therapeutic Categories</h3>
          <p className="section-subtitle">Configured pharmaceutical dosage forms and classifications.</p>
          <div className="form-grid-3" style={{ marginTop: 16 }}>
            {["Tablets", "Capsules", "Oral Liquids / Syrups", "Injections (IV/IM)", "Ointments & Gels", "Inhalers & Sprays"].map((f) => (
              <div key={f} className="kpi-mini"><b>{f}</b><small>Standard Formulation</small></div>
            ))}
          </div>
        </div>
      )}

      {tab === "stores" && (
        <div className="card-box">
          <h3>Store & Rack Locations</h3>
          <p className="section-subtitle">Dispensary counters, ward storage, and warehouse locations.</p>
          <Table head={["Store Name", "Type", "Location / Rack", "Status"]}>
            {stores.map((s) => (
              <tr key={s.id}>
                <td><b>{s.name}</b></td>
                <td><span className="badge-pill">{s.store_type}</span></td>
                <td>{s.location || "Central Storage"}</td>
                <td><span className="badge-pill active">active</span></td>
              </tr>
            ))}
          </Table>
        </div>
      )}

      {tab === "print" && (
        <div className="card-box">
          <h3>Print & Barcode Label Settings</h3>
          <p className="section-subtitle">Receipt header, pharmacy license number, thermal printer templates.</p>
          <div className="form-row-2" style={{ marginTop: 16 }}>
            <div>
              <label>Pharmacy Name (Receipt Header)</label>
              <input defaultValue="HospAI Central Hospital Pharmacy" className="full-width" />
            </div>
            <div>
              <label>Drug License Number (DL No.)</label>
              <input defaultValue="DL-20B-12345/21B-67890" className="full-width" />
            </div>
          </div>
        </div>
      )}

      {showModal && (
        <RegisterMedicineModal
          item={editItem}
          onClose={() => setShowModal(false)}
          onSaved={() => { setShowModal(false); load(); }}
        />
      )}
    </div>
  );
}

function RegisterMedicineModal({ item, onClose, onSaved }: { item: Item | null; onClose: () => void; onSaved: () => void }) {
  const [brand, setBrand] = useState(item?.brand_name ?? "");
  const [generic, setGeneric] = useState(item?.generic_name ?? "");
  const [strength, setStrength] = useState(item?.strength ?? "");
  const [form, setForm] = useState(item?.dosage_form ?? "Tablet");
  const [packUnit, setPackUnit] = useState("Strip");
  const [packSize, setPackSize] = useState(item?.pack_size ?? 10);
  const [hsn, setHsn] = useState(item?.hsn ?? "3004");
  const [gst, setGst] = useState(String(item?.gst_rate ?? "12"));
  const [schedule, setSchedule] = useState<Schedule>(item?.schedule ?? "OTC");
  const [manufacturer, setManufacturer] = useState(item?.therapeutic_class ?? "");
  const [reorder, setReorder] = useState(String(item?.reorder_level ?? "20"));
  const [mrp, setMrp] = useState(String(item?.default_mrp ?? "50"));
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!brand.trim() || !generic.trim()) {
      return setMsg({ kind: "err", text: "Brand name and generic composition are required" });
    }
    setBusy(true);
    const body: ItemIn = {
      brand_name: brand.trim(),
      generic_name: generic.trim(),
      strength: strength.trim(),
      dosage_form: form,
      pack_size: Number(packSize) || 1,
      hsn: hsn.trim() || "3004",
      gst_rate: Number(gst) || 12,
      schedule,
      reorder_level: Number(reorder) || 0,
      default_mrp: Number(mrp) || 0,
      therapeutic_class: manufacturer.trim() || null,
      is_active: true,
    };
    try {
      if (item) {
        await api.updateItem(item.id, body);
        setMsg({ kind: "ok", text: `Item ${body.brand_name} updated` });
      } else {
        await api.createItem(body);
        setMsg({ kind: "ok", text: `Item ${body.brand_name} created` });
      }
      setTimeout(onSaved, 800);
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
            <h3>{item ? "Edit Medicine in Master Catalog" : "Register Medicine in Master Catalog"}</h3>
            <p className="modal-subtitle">Configured master record used across OP Dispensing, IPD Medication Orders, and GRN verification.</p>
          </div>
          <button className="modal-close-btn" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">
          <div className="form-col" style={{ marginBottom: 14 }}>
            <label>Commercial / Brand Name *</label>
            <input
              data-testid="item-brand"
              placeholder="e.g. Dolo 650mg Tablet"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
            />
          </div>

          <div className="form-row-2">
            <div className="form-col">
              <label>Generic Salt / Composition</label>
              <input
                data-testid="item-generic"
                placeholder="e.g. Paracetamol"
                value={generic}
                onChange={(e) => setGeneric(e.target.value)}
              />
            </div>
            <div className="form-col">
              <label>Strength</label>
              <input
                data-testid="item-strength"
                placeholder="e.g. 650mg"
                value={strength}
                onChange={(e) => setStrength(e.target.value)}
              />
            </div>
          </div>

          <div className="form-row-3" style={{ marginTop: 14 }}>
            <div className="form-col">
              <label>Dosage Form</label>
              <select value={form} onChange={(e) => setForm(e.target.value)}>
                <option value="Tablet">Tablet</option>
                <option value="Capsule">Capsule</option>
                <option value="Syrup">Syrup</option>
                <option value="Injection">Injection</option>
                <option value="Ointment">Ointment</option>
                <option value="Drops">Drops</option>
              </select>
            </div>
            <div className="form-col">
              <label>Unit / Packaging</label>
              <select value={packUnit} onChange={(e) => setPackUnit(e.target.value)}>
                <option value="Strip">Strip</option>
                <option value="Box">Box</option>
                <option value="Bottle">Bottle</option>
                <option value="Vial">Vial</option>
                <option value="Ampoule">Ampoule</option>
              </select>
            </div>
            <div className="form-col">
              <label>Pack Size (units)</label>
              <input
                type="number"
                min={1}
                data-testid="item-pack"
                placeholder="10"
                value={packSize}
                onChange={(e) => setPackSize(Number(e.target.value) || 1)}
              />
            </div>
          </div>

          <div className="form-row-2" style={{ marginTop: 14 }}>
            <div className="form-col">
              <label>HSN / SAC Code</label>
              <input
                data-testid="item-hsn"
                placeholder="3004"
                value={hsn}
                onChange={(e) => setHsn(e.target.value)}
              />
            </div>
            <div className="form-col">
              <label>GST Tax Rate (%)</label>
              <select data-testid="item-gst" value={gst} onChange={(e) => setGst(e.target.value)}>
                <option value="0">0%</option>
                <option value="5">5%</option>
                <option value="12">12%</option>
                <option value="18">18%</option>
                <option value="28">28%</option>
              </select>
            </div>
          </div>

          <div className="form-row-2" style={{ marginTop: 14 }}>
            <div className="form-col">
              <label>Manufacturer / Brand</label>
              <input
                placeholder="e.g. Micro Labs Ltd"
                value={manufacturer}
                onChange={(e) => setManufacturer(e.target.value)}
              />
            </div>
            <div className="form-col">
              <label>Reorder Alert Threshold</label>
              <input
                type="number"
                data-testid="item-reorder"
                placeholder="20"
                value={reorder}
                onChange={(e) => setReorder(e.target.value)}
              />
            </div>
          </div>

          <div className="form-row-2" style={{ marginTop: 14 }}>
            <div className="form-col">
              <label>Drug Schedule</label>
              <select data-testid="item-schedule" value={schedule} onChange={(e) => setSchedule(e.target.value as Schedule)}>
                <option value="OTC">OTC (Over The Counter)</option>
                <option value="H">Schedule H (Prescription Required)</option>
                <option value="H1">Schedule H1 (Controlled Log)</option>
                <option value="X">Schedule X (Psychotropic)</option>
                <option value="NARCOTIC">Narcotic (Strict Double Lock)</option>
              </select>
            </div>
            <div className="form-col">
              <label>Default MRP (₹)</label>
              <input
                type="number"
                step="0.01"
                data-testid="item-mrp"
                placeholder="50.00"
                value={mrp}
                onChange={(e) => setMrp(e.target.value)}
              />
            </div>
          </div>

          <Notice msg={msg} testid="item-msg" />
        </div>
        <div className="modal-footer">
          <button className="btn-outline" onClick={onClose}>Cancel</button>
          <button className="btn-primary-teal" data-testid="item-save" disabled={busy} onClick={save}>
            {busy ? "Saving…" : "Save Medicine"}
          </button>
        </div>
      </div>
    </div>
  );
}
