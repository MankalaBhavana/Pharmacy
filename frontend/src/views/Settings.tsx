import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import type { Item, ItemIn, Schedule, Store, StoreType } from "../api/types";
import { errText, Notice, PhoneInput, Table, type Msg } from "../components/ui";
import { useRef_ } from "../store";

export default function Settings() {
  const [tab, setTab] = useState<"master" | "dosage" | "stores" | "print">("master");
  const [items, setItems] = useState<Item[]>([]);
  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(() => typeof window !== "undefined" && window.location.hash === "#drugs");
  const [editItem, setEditItem] = useState<Item | null>(null);
  const [printSettings, setPrintSettings] = useState<{ name: string; dl: string; phone: string }>(() => {
    try {
      const raw = localStorage.getItem("hospai_print_settings");
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore
    }
    return { name: "", dl: "", phone: "" };
  });
  const [printMsg, setPrintMsg] = useState<Msg>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const { stores, categories, updateCategories, reload: reloadRef } = useRef_();

  const load = useCallback(() => {
    api.items(search).then(setItems).catch((e) => setMsg({ kind: "err", text: errText(e) }));
    reloadRef().catch(() => {});
  }, [search, reloadRef]);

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
                      <button
                        className="btn-del"
                        style={{ marginLeft: 8 }}
                        title="Delete Medicine"
                        onClick={async () => {
                          if (confirm(`Remove ${it.brand_name} from catalog?`)) {
                            try {
                              await api.deleteItem(it.id);
                              load();
                            } catch (e) {
                              alert(errText(e));
                            }
                          }
                        }}
                      >
                        ✕
                      </button>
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
        <CategoryManager categories={categories} onUpdate={updateCategories} />
      )}

      {tab === "stores" && (
        <StoreRackManager stores={stores} onChanged={() => reloadRef().catch(() => {})} />
      )}

      {tab === "print" && (
        <div className="card-box">
          <h3>Print &amp; Barcode Label Settings</h3>
          <p className="section-subtitle">Receipt header, pharmacy license number, thermal printer templates.</p>
          <Notice msg={printMsg} testid="print-msg" />
          <div className="form-row-2" style={{ marginTop: 16 }}>
            <div className="form-col">
              <label>Pharmacy Name (Receipt Header)</label>
              <input
                data-testid="print-pharmacy-name"
                placeholder="e.g. HospAI Central Hospital Pharmacy"
                value={printSettings.name}
                onChange={(e) => { setPrintSettings({ ...printSettings, name: e.target.value }); setPrintMsg(null); }}
                className="full-width"
              />
            </div>
            <div className="form-col">
              <label>Drug License Number (DL No.)</label>
              <input
                data-testid="print-dl-no"
                placeholder="e.g. DL-20B-12345/21B-67890"
                value={printSettings.dl}
                onChange={(e) => { setPrintSettings({ ...printSettings, dl: e.target.value }); setPrintMsg(null); }}
                className="full-width"
              />
            </div>
          </div>
          <div className="form-row-2" style={{ marginTop: 16 }}>
            <div className="form-col">
              <label>Pharmacy Helpline / Dispatch Mobile</label>
              <PhoneInput
                value={printSettings.phone}
                onChange={(formatted) => { setPrintSettings({ ...printSettings, phone: formatted }); setPrintMsg(null); }}
                placeholder="e.g. 9876543210"
              />
            </div>
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 18 }}>
            <button
              type="button"
              className="btn-primary-teal"
              data-testid="print-save-btn"
              onClick={() => {
                localStorage.setItem("hospai_print_settings", JSON.stringify(printSettings));
                setPrintMsg({ kind: "ok", text: "Print & Label settings saved." });
              }}
            >
              Save Settings
            </button>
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

function StoreRackManager({ stores, onChanged }: { stores: Store[]; onChanged: () => void }) {
  const [showAdd, setShowAdd] = useState(false);
  const [editStore, setEditStore] = useState<Store | null>(null);
  const [name, setName] = useState("");
  const [storeType, setStoreType] = useState<StoreType>("MAIN");
  const [location, setLocation] = useState("");
  const [busy, setBusy] = useState(false);
  const [stMsg, setStMsg] = useState<Msg>(null);

  const openAdd = () => {
    setEditStore(null);
    setName("");
    setStoreType("MAIN");
    setLocation("");
    setStMsg(null);
    setShowAdd(true);
  };

  const openEdit = (s: Store) => {
    setEditStore(s);
    setName(s.name);
    setStoreType(s.store_type);
    setLocation(s.location ?? "");
    setStMsg(null);
    setShowAdd(true);
  };

  const save = async () => {
    if (!name.trim()) return setStMsg({ kind: "err", text: "Store / Rack name is required." });
    setBusy(true);
    setStMsg(null);
    try {
      if (editStore) {
        await api.updateStore(editStore.id, { name: name.trim(), store_type: storeType, location: location.trim() });
        setStMsg({ kind: "ok", text: `Store / Rack "${name.trim()}" updated.` });
      } else {
        await api.createStore({ name: name.trim(), store_type: storeType, location: location.trim() });
        setStMsg({ kind: "ok", text: `Store / Rack "${name.trim()}" added.` });
      }
      setShowAdd(false);
      onChanged();
    } catch (e) {
      setStMsg({ kind: "err", text: errText(e) });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (s: Store) => {
    if (!confirm(`Remove "${s.name}" from Store & Rack Locations?`)) return;
    setStMsg(null);
    try {
      await api.deleteStore(s.id);
      setStMsg({ kind: "ok", text: `Removed "${s.name}".` });
      onChanged();
    } catch (e) {
      setStMsg({ kind: "err", text: errText(e) });
    }
  };

  return (
    <div className="card-box">
      <div className="table-header-bar" style={{ marginBottom: 10 }}>
        <div>
          <h3>Store &amp; Rack Locations ({stores.length})</h3>
          <p className="section-subtitle">Manage dispensary counters, racks, ward storage, and warehouse locations.</p>
        </div>
        <button type="button" className="btn-secondary" data-testid="btn-add-store" onClick={openAdd}>
          + Add Store / Rack
        </button>
      </div>

      <Notice msg={stMsg} testid="store-msg" />

      {showAdd && (
        <div
          style={{
            background: "#f8fafc",
            border: "1px solid #e2e8f0",
            borderRadius: "10px",
            padding: "16px",
            marginBottom: "16px",
          }}
        >
          <h4 style={{ margin: "0 0 12px", fontSize: "14px", color: "#0f172a" }}>
            {editStore ? "Edit Store / Rack Location" : "Add New Store / Rack Location"}
          </h4>
          <div className="form-row-3">
            <div className="form-col">
              <label>Store / Rack Name *</label>
              <input
                data-testid="store-name-input"
                placeholder="e.g. Rack A-1 / Cold Storage"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="form-col">
              <label>Type</label>
              <select
                data-testid="store-type-select"
                value={storeType}
                onChange={(e) => setStoreType(e.target.value as StoreType)}
              >
                <option value="MAIN">MAIN</option>
                <option value="OP_COUNTER">OP_COUNTER</option>
                <option value="IP_PHARMACY">IP_PHARMACY</option>
                <option value="WARD">WARD</option>
              </select>
            </div>
            <div className="form-col">
              <label>Location / Rack Details</label>
              <input
                data-testid="store-location-input"
                placeholder="e.g. Ground Floor - Rack B2"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
              />
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 12 }}>
            <button type="button" className="btn-outline" onClick={() => setShowAdd(false)}>Cancel</button>
            <button type="button" className="btn-primary-teal" data-testid="store-save-btn" disabled={busy} onClick={save}>
              {busy ? "Saving..." : editStore ? "Update Store / Rack" : "Save Store / Rack"}
            </button>
          </div>
        </div>
      )}

      <Table head={["Store / Rack Name", "Type", "Location / Rack", "Status", "Action"]} testid="store-table">
        {stores.map((s) => (
          <tr key={s.id}>
            <td><b>{s.name}</b></td>
            <td><span className="badge-pill">{s.store_type}</span></td>
            <td>{s.location || "—"}</td>
            <td><span className="badge-pill active">active</span></td>
            <td>
              <div className="btn-group-sm">
                <button type="button" className="btn-outline-sm" data-testid={`store-edit-${s.id}`} onClick={() => openEdit(s)}>
                  Edit
                </button>
                <button type="button" className="btn-del" data-testid={`store-del-${s.id}`} title="Remove Store / Rack" onClick={() => remove(s)}>
                  ✕
                </button>
              </div>
            </td>
          </tr>
        ))}
        {stores.length === 0 && (
          <tr><td colSpan={5} className="muted">No stores or racks configured. Click "+ Add Store / Rack" above.</td></tr>
        )}
      </Table>
    </div>
  );
}

function CategoryManager({ categories, onUpdate }: { categories: string[]; onUpdate: (next: string[]) => void }) {
  const [newCat, setNewCat] = useState("");
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [editVal, setEditVal] = useState("");
  const [catMsg, setCatMsg] = useState<Msg>(null);

  const addCategory = () => {
    const trimmed = newCat.trim();
    if (!trimmed) return setCatMsg({ kind: "err", text: "Category name cannot be empty." });
    if (categories.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
      return setCatMsg({ kind: "err", text: `Category "${trimmed}" already exists.` });
    }
    onUpdate([...categories, trimmed]);
    setNewCat("");
    setCatMsg({ kind: "ok", text: `Category "${trimmed}" added.` });
  };

  const saveEdit = (idx: number) => {
    const trimmed = editVal.trim();
    if (!trimmed) return setCatMsg({ kind: "err", text: "Category name cannot be empty." });
    if (categories.some((c, i) => i !== idx && c.toLowerCase() === trimmed.toLowerCase())) {
      return setCatMsg({ kind: "err", text: `Category "${trimmed}" already exists.` });
    }
    const next = categories.map((c, i) => (i === idx ? trimmed : c));
    onUpdate(next);
    setEditingIdx(null);
    setCatMsg({ kind: "ok", text: `Category updated to "${trimmed}".` });
  };

  const removeCategory = (idx: number) => {
    const removed = categories[idx];
    onUpdate(categories.filter((_, i) => i !== idx));
    setCatMsg({ kind: "ok", text: `Category "${removed}" removed.` });
  };

  return (
    <div className="card-box">
      <h3>Dosage Forms &amp; Categories ({categories.length})</h3>
      <p className="section-subtitle">
        Manage pharmaceutical categories and dosage forms. Updates reflect immediately in Medicine Master, Purchase Requests, and GRN.
      </p>

      <div style={{ display: "flex", gap: 10, marginTop: 14, marginBottom: 14, maxWidth: 480 }}>
        <input
          data-testid="category-add-input"
          className="full-width"
          placeholder="Enter category / dosage form (e.g. Vial, Strip, Cream)..."
          value={newCat}
          onChange={(e) => { setNewCat(e.target.value); setCatMsg(null); }}
          onKeyDown={(e) => e.key === "Enter" && addCategory()}
        />
        <button type="button" className="btn-secondary" data-testid="category-add-btn" onClick={addCategory} style={{ whiteSpace: "nowrap" }}>
          + Add Category
        </button>
      </div>

      <Notice msg={catMsg} testid="category-msg" />

      <div className="form-grid-3" style={{ marginTop: 12 }}>
        {categories.map((cat, idx) => (
          <div key={`${cat}-${idx}`} className="category-card">
            {editingIdx === idx ? (
              <div style={{ display: "flex", gap: 6, width: "100%", alignItems: "center" }}>
                <input
                  data-testid="category-edit-input"
                  className="input-sm full-width"
                  value={editVal}
                  onChange={(e) => setEditVal(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && saveEdit(idx)}
                />
                <button type="button" className="btn-outline-sm" onClick={() => saveEdit(idx)}>Save</button>
                <button type="button" className="btn-outline-sm" onClick={() => setEditingIdx(null)}>Cancel</button>
              </div>
            ) : (
              <>
                <div style={{ minWidth: 0 }}>
                  <div className="category-card-title">{cat}</div>
                  <div className="category-card-sub">Configured Category</div>
                </div>
                <div style={{ display: "flex", gap: 6, alignItems: "center", flexShrink: 0 }}>
                  <button
                    type="button"
                    className="btn-outline-sm"
                    data-testid={`category-edit-${idx}`}
                    onClick={() => { setEditingIdx(idx); setEditVal(cat); setCatMsg(null); }}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="btn-del"
                    data-testid={`category-del-${idx}`}
                    title="Remove Category"
                    onClick={() => removeCategory(idx)}
                  >
                    ✕
                  </button>
                </div>
              </>
            )}
          </div>
        ))}
        {categories.length === 0 && (
          <p className="muted">No categories configured. Add a category above.</p>
        )}
      </div>
    </div>
  );
}

function RegisterMedicineModal({ item, onClose, onSaved }: { item: Item | null; onClose: () => void; onSaved: () => void }) {
  const { categories } = useRef_();
  const [brand, setBrand] = useState(item?.brand_name ?? "");
  const [generic, setGeneric] = useState(item?.generic_name ?? "");
  const [strength, setStrength] = useState(item?.strength ?? "");
  const [form, setForm] = useState(item?.dosage_form ?? "Tablet");
  const [packUnit, setPackUnit] = useState("Strip");
  const [packSize, setPackSize] = useState<string | number>(item?.pack_size ?? "");
  const [hsn, setHsn] = useState(item?.hsn ?? "");
  const [gst, setGst] = useState(item ? String(item.gst_rate) : "12");
  const [schedule, setSchedule] = useState<Schedule>(item?.schedule ?? "OTC");
  const [manufacturer, setManufacturer] = useState(item?.therapeutic_class ?? "");
  const [reorder, setReorder] = useState(item ? String(item.reorder_level) : "");
  const [mrp, setMrp] = useState(item ? String(item.default_mrp) : "");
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
              <label>Category / Dosage Form</label>
              <select value={form} onChange={(e) => setForm(e.target.value)}>
                {categories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
                {form && !categories.includes(form) && <option value={form}>{form}</option>}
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
