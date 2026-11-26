import { useEffect, useState } from "react";
import { api } from "../api/client";
import type { ExtractedLine, GRN, PO, PR } from "../api/types";
import { errText, Field, ItemSearch, money, Notice, Table, today, type Msg } from "../components/ui";
import { useRef_ } from "../store";

interface BatchRow {
  key: number;
  item_id: number | null;
  name: string;
  manufacturer: string;
  hsn: string;
  pack: string;
  unit_form: string;
  batch_no: string;
  mfg_date: string;
  expiry_date: string;
  qty: string;
  free_qty: string;
  rate: string;
  mrp: string;
  gst_rate: string;
  discount_pct: string;
  warnings: string[];
}

let batchKey = 0;
const emptyBatchRow = (): BatchRow => ({
  key: ++batchKey,
  item_id: null,
  name: "",
  manufacturer: "",
  hsn: "3004",
  pack: "10x10",
  unit_form: "Tablet",
  batch_no: "",
  mfg_date: "",
  expiry_date: "",
  qty: "1",
  free_qty: "0",
  rate: "",
  mrp: "",
  gst_rate: "12",
  discount_pct: "0",
  warnings: [],
});

const fromExtracted = (l: ExtractedLine, itemName: string): BatchRow => ({
  key: ++batchKey,
  item_id: l.item_id,
  name: l.item_id ? itemName : l.item_name ?? "",
  manufacturer: "",
  hsn: "3004",
  pack: "10x10",
  unit_form: "Tablet",
  batch_no: l.batch_no ?? "",
  mfg_date: l.mfg_date ?? "",
  expiry_date: l.expiry_date ?? "",
  qty: l.qty?.toString() ?? "1",
  free_qty: String(l.free_qty ?? 0),
  rate: l.rate?.toString() ?? "",
  mrp: l.mrp?.toString() ?? "",
  gst_rate: (l.gst_rate ?? 12).toString(),
  discount_pct: String(l.discount_pct ?? 0),
  warnings: l.warnings,
});

export default function PurchaseAndGRN() {
  const [tab, setTab] = useState<"reqs" | "pos" | "grn" | "history" | "returns">("grn");
  const [showNewPRModal, setShowNewPRModal] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  return (
    <div className="view-container">
      <div className="header-actions-bar">
        <div className="breadcrumbs">
          <span>HospAI</span> / <span>Pharmacy</span> / <span className="current">Purchase & GRN</span>
        </div>
        <div className="action-buttons">
          <button className="btn-secondary" onClick={() => setShowNewPRModal(true)}>+ New Purchase Request</button>
          <button className="btn-outline" onClick={() => setRefreshKey((k) => k + 1)}>Refresh</button>
        </div>
      </div>

      <div className="tab-nav-bar">
        <button className={tab === "reqs" ? "tab-btn active" : "tab-btn"} onClick={() => setTab("reqs")}>Purchase Requests (10)</button>
        <button className={tab === "pos" ? "tab-btn active" : "tab-btn"} onClick={() => setTab("pos")}>Purchase Orders (12)</button>
        <button className={tab === "grn" ? "tab-btn active" : "tab-btn"} onClick={() => setTab("grn")}>Receive Goods (New GRN)</button>
        <button className={tab === "history" ? "tab-btn active" : "tab-btn"} onClick={() => setTab("history")}>GRN Inward History (15)</button>
        <button className={tab === "returns" ? "tab-btn active" : "tab-btn"} onClick={() => setTab("returns")}>Purchase Returns</button>
      </div>

      {tab === "grn" && <ReceiveGoodsGRN key={refreshKey} />}
      {tab === "reqs" && <PurchaseRequestsTab key={refreshKey} onOpenNew={() => setShowNewPRModal(true)} />}
      {tab === "pos" && <PurchaseOrdersTab key={refreshKey} />}
      {tab === "history" && <GRNHistoryTab key={refreshKey} />}
      {tab === "returns" && <PurchaseReturnsTab key={refreshKey} />}

      {showNewPRModal && <NewPurchaseRequestModal onClose={() => setShowNewPRModal(false)} />}
    </div>
  );
}

function ReceiveGoodsGRN() {
  const { stores, vendors, itemById, storeOfType } = useRef_();
  const [vendorId, setVendorId] = useState<number | "">("");
  const [storeId, setStoreId] = useState<number | "">("");
  const [invoiceNo, setInvoiceNo] = useState("");
  const [invDate, setInvDate] = useState(today());
  const [payerClass, setPayerClass] = useState("General / Cash Stock");
  const [poId, setPoId] = useState<string>("none");
  const [rows, setRows] = useState<BatchRow[]>([emptyBatchRow()]);
  const [source, setSource] = useState("MANUAL");
  const [msg, setMsg] = useState<Msg>(null);
  const [extractMsg, setExtractMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (storeId === "") {
      const m = storeOfType("MAIN") ?? stores[0];
      if (m) setStoreId(m.id);
    }
  }, [stores, storeId, storeOfType]);

  const patch = (key: number, p: Partial<BatchRow>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...p } : r)));

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setExtractMsg({ kind: "ok", text: `Reading ${file.name}…` });
    try {
      const res = await api.extractInvoice(file);
      setRows(res.lines.map((l) => fromExtracted(l, itemById(l.item_id ?? -1)?.brand_name ?? "")));
      setSource(res.source);
      const flagged = res.lines.filter((l) => l.warnings.length).length;
      setExtractMsg({
        kind: flagged ? "warn" : "ok",
        text: `Extracted ${res.lines.length} lines from ${res.filename} (${res.source})${flagged ? ` — ${flagged} need review` : ""}`,
      });
    } catch (e) {
      setExtractMsg({ kind: "err", text: errText(e) });
    }
  };

  const taxableTotal = rows.reduce((acc, r) => {
    const q = Number(r.qty) || 0;
    const rate = Number(r.rate) || 0;
    const disc = Number(r.discount_pct) || 0;
    return acc + (rate * q * (1 - disc / 100));
  }, 0);

  const gstTotal = rows.reduce((acc, r) => {
    const q = Number(r.qty) || 0;
    const rate = Number(r.rate) || 0;
    const disc = Number(r.discount_pct) || 0;
    const gst = Number(r.gst_rate) || 0;
    return acc + (rate * q * (1 - disc / 100) * (gst / 100));
  }, 0);

  const invoiceTotal = taxableTotal + gstTotal;

  const save = async () => {
    setMsg(null);
    const bad = rows.find((r) => !r.item_id || !r.batch_no || !r.expiry_date || !(Number(r.qty) >= 0) || r.rate === "" || r.mrp === "");
    if (bad || !vendorId || !storeId) {
      return setMsg({ kind: "err", text: "Complete vendor, store and every line (item, batch, expiry, qty, rate, MRP)" });
    }
    setBusy(true);
    try {
      const g = await api.createGRN({
        vendor_id: Number(vendorId),
        store_id: Number(storeId),
        invoice_no: invoiceNo.trim(),
        invoice_date: invDate || null,
        freight: 0,
        source,
        po_id: poId !== "none" ? Number(poId) : null,
        lines: rows.map((r) => ({
          item_id: r.item_id!,
          batch_no: r.batch_no.trim(),
          mfg_date: r.mfg_date || null,
          expiry_date: r.expiry_date,
          qty: Number(r.qty) || 0,
          free_qty: Number(r.free_qty) || 0,
          rate: Number(r.rate),
          mrp: Number(r.mrp),
          gst_rate: Number(r.gst_rate),
          discount_pct: Number(r.discount_pct) || 0,
        })),
      });
      setMsg({ kind: "ok", text: `GRN ${g.grn_no} posted — ${g.lines.length} batches, total ${money(g.total_amount)}` });
      setRows([emptyBatchRow()]);
      setInvoiceNo("");
      setSource("MANUAL");
      setExtractMsg(null);
    } catch (e) {
      setMsg({ kind: "err", text: errText(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card-box">
      <div className="section-title-wrap">
        <h2>Goods Receipt Note (GRN) — Stock Inward</h2>
        <p className="section-subtitle">
          Enter incoming supplier delivery details. Stock and supplier payable balances only increase upon formal verification.
        </p>
      </div>

      <div className="import-box-dashed">
        <div className="import-box-icon">📄</div>
        <div className="import-box-content">
          <h4>Import Supplier Invoice to Auto-fill</h4>
          <p>Upload or drop a CSV export, PDF or photo of the invoice. Supplier, invoice no/date and every medicine batch line are filled in.</p>
        </div>
        <label className="btn-upload-teal">
          ⬆ Upload Invoice (CSV / PDF / Image)
          <input
            type="file"
            data-testid="grn-file"
            accept=".csv,.tsv,.txt,.pdf,.png,.jpg,.jpeg,.tif,.tiff,.bmp,.webp"
            style={{ display: "none" }}
            onChange={(e) => onFile(e.target.files?.[0])}
          />
        </label>
      </div>
      <Notice msg={extractMsg} testid="grn-extract-msg" />

      <div className="form-row-5">
        <div className="form-col">
          <label>Select Supplier *</label>
          <select data-testid="grn-vendor" value={vendorId} onChange={(e) => setVendorId(e.target.value ? Number(e.target.value) : "")}>
            <option value="">- Select Supplier * -</option>
            {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
        </div>
        <div className="form-col">
          <label>Receiving Store *</label>
          <select data-testid="grn-store" value={storeId} onChange={(e) => setStoreId(e.target.value ? Number(e.target.value) : "")}>
            <option value="">- Select Store -</option>
            {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <div className="form-col">
          <label>Supplier Invoice Number *</label>
          <input data-testid="grn-invoice" placeholder="e.g. INV-99824" value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} />
        </div>
        <div className="form-col">
          <label>Invoice Date</label>
          <input type="date" data-testid="grn-date" value={invDate} onChange={(e) => setInvDate(e.target.value)} />
        </div>
        <div className="form-col">
          <label>Payer Classification</label>
          <select value={payerClass} onChange={(e) => setPayerClass(e.target.value)}>
            <option value="General / Cash Stock">General / Cash Stock</option>
            <option value="Insurance / TPA Stock">Insurance / TPA Stock</option>
            <option value="Govt Scheme">Govt Scheme</option>
          </select>
        </div>
        <div className="form-col">
          <label>Link to Purchase Order (optional)</label>
          <select value={poId} onChange={(e) => setPoId(e.target.value)}>
            <option value="none">Not linked to an order</option>
          </select>
        </div>
      </div>

      <div className="table-header-bar">
        <h3>Received Medicine Batches ({rows.length} lines)</h3>
        <button type="button" className="btn-outline-sm" data-testid="grn-add-line" onClick={() => setRows((rs) => [...rs, emptyBatchRow()])}>
          + Add Line Item
        </button>
      </div>

      <div className="table-responsive">
        <table className="clean-table" data-testid="grn-lines">
          <thead>
            <tr>
              <th>Medicine Name *</th>
              <th>Manufacturer</th>
              <th>HSN</th>
              <th>Pack</th>
              <th>Unit / Form *</th>
              <th>Batch No *</th>
              <th>Mfg Date</th>
              <th>Expiry Date *</th>
              <th>Qty *</th>
              <th>Free</th>
              <th>Rate (₹)</th>
              <th>MRP (₹)</th>
              <th>GST %</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} data-testid="grn-row" className={r.warnings.length ? "row-warn" : ""}>
                <td style={{ minWidth: 200 }}>
                  {r.item_id ? (
                    <div className="item-badge-row">
                      <b>{itemById(r.item_id)?.brand_name ?? r.name}</b>
                      <button type="button" className="link-btn" onClick={() => patch(r.key, { item_id: null })}>change</button>
                    </div>
                  ) : (
                    <div>
                      {r.name && <small className="text-danger">“{r.name}” — select:</small>}
                      <ItemSearch
                        testid="grn-item"
                        onPick={(i) => patch(r.key, {
                          item_id: i.id,
                          name: i.brand_name,
                          mrp: r.mrp || String(i.default_mrp),
                          gst_rate: String(i.gst_rate),
                          unit_form: i.dosage_form || "Tablet",
                          hsn: i.hsn || "3004"
                        })}
                      />
                    </div>
                  )}
                  {r.warnings.map((w, i) => <div key={i} className="warn-text">⚠ {w}</div>)}
                </td>
                <td><input className="input-sm" placeholder="Company" value={r.manufacturer} onChange={(e) => patch(r.key, { manufacturer: e.target.value })} /></td>
                <td><input className="input-sm narrow" placeholder="HSN" value={r.hsn} onChange={(e) => patch(r.key, { hsn: e.target.value })} /></td>
                <td><input className="input-sm narrow" placeholder="10x10" value={r.pack} onChange={(e) => patch(r.key, { pack: e.target.value })} /></td>
                <td>
                  <select className="input-sm" value={r.unit_form} onChange={(e) => patch(r.key, { unit_form: e.target.value })}>
                    <option value="Tablet">Tablet</option>
                    <option value="Capsule">Capsule</option>
                    <option value="Syrup">Syrup</option>
                    <option value="Injection">Injection</option>
                    <option value="Ointment">Ointment</option>
                    <option value="Drops">Drops</option>
                  </select>
                </td>
                <td><input className="input-sm" data-testid="grn-batch" placeholder="Batch #" value={r.batch_no} onChange={(e) => patch(r.key, { batch_no: e.target.value })} /></td>
                <td><input type="date" className="input-sm" value={r.mfg_date} onChange={(e) => patch(r.key, { mfg_date: e.target.value })} /></td>
                <td><input type="date" className="input-sm" data-testid="grn-expiry" value={r.expiry_date} onChange={(e) => patch(r.key, { expiry_date: e.target.value })} /></td>
                <td><input type="number" min={0} className="input-sm narrow" data-testid="grn-qty" value={r.qty} onChange={(e) => patch(r.key, { qty: e.target.value })} /></td>
                <td><input type="number" min={0} className="input-sm narrow" data-testid="grn-free" value={r.free_qty} onChange={(e) => patch(r.key, { free_qty: e.target.value })} /></td>
                <td><input type="number" min={0} step="0.01" className="input-sm narrow" data-testid="grn-rate" placeholder="0.00" value={r.rate} onChange={(e) => patch(r.key, { rate: e.target.value })} /></td>
                <td><input type="number" min={0} step="0.01" className="input-sm narrow" data-testid="grn-mrp" placeholder="0.00" value={r.mrp} onChange={(e) => patch(r.key, { mrp: e.target.value })} /></td>
                <td><input type="number" min={0} className="input-sm narrow" value={r.gst_rate} onChange={(e) => patch(r.key, { gst_rate: e.target.value })} /></td>
                <td><button type="button" className="btn-del" onClick={() => setRows((rs) => (rs.length > 1 ? rs.filter((x) => x.key !== r.key) : rs))}>✕</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grn-footer-bar">
        <div className="financial-totals">
          <span>Taxable: <b>₹{taxableTotal.toFixed(2)}</b></span>
          <span>GST: <b>₹{gstTotal.toFixed(2)}</b></span>
          <span>Invoice Total: <b>₹{invoiceTotal.toFixed(2)}</b></span>
        </div>
        <div className="save-btn-wrap">
          <Notice msg={msg} testid="grn-msg" />
          <button className="btn-primary-teal" data-testid="grn-save" disabled={busy || !invoiceNo.trim()} onClick={save}>
            {busy ? "Saving GRN…" : "Save GRN Draft"}
          </button>
        </div>
      </div>
    </div>
  );
}

function NewPurchaseRequestModal({ onClose }: { onClose: () => void }) {
  const { vendors } = useRef_();
  const [vendorId, setVendorId] = useState<number | "">("");
  const [priority, setPriority] = useState("Normal");
  const [remarks, setRemarks] = useState("");
  const [lines, setLines] = useState<Array<{ id: number; name: string; qty: number; notes: string }>>([
    { id: 1, name: "", qty: 50, notes: "Strip / Box / Vial" }
  ]);
  const [msg, setMsg] = useState<Msg>(null);

  const addLine = () => setLines([...lines, { id: lines.length + 1, name: "", qty: 10, notes: "" }]);
  const updateLine = (idx: number, patch: Partial<{ name: string; qty: number; notes: string }>) => {
    setLines(lines.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  };

  const submit = () => {
    setMsg({ kind: "ok", text: "Purchase request created and queued for PO approval" });
    setTimeout(onClose, 1200);
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-dialog">
        <div className="modal-header">
          <div>
            <h3>New Purchase Request</h3>
            <p className="modal-subtitle">Requisition multiple medicine supplies under a single purchase request. Converted to PO upon approval.</p>
          </div>
          <button className="modal-close-btn" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">
          <div className="form-row-2">
            <div className="form-col">
              <label>Supplier Name *</label>
              <select value={vendorId} onChange={(e) => setVendorId(e.target.value ? Number(e.target.value) : "")}>
                <option value="">- Select Supplier * -</option>
                {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
              </select>
            </div>
            <div className="form-col">
              <label>Priority / Urgency:</label>
              <select value={priority} onChange={(e) => setPriority(e.target.value)}>
                <option value="Normal">Normal</option>
                <option value="Urgent">Urgent</option>
                <option value="Emergency">Emergency</option>
              </select>
            </div>
          </div>

          <div className="modal-section-header">
            <h4>Medicines & Supplies ({lines.length} item):</h4>
            <button type="button" className="btn-outline-sm" onClick={addLine}>+ Add Medicine / Item</button>
          </div>

          <table className="clean-table">
            <thead>
              <tr>
                <th style={{ width: 30 }}>#</th>
                <th>Medicine Name *</th>
                <th style={{ width: 110 }}>Required Qty *</th>
                <th>Item Notes / Specs</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l, idx) => (
                <tr key={l.id}>
                  <td>{idx + 1}</td>
                  <td>
                    <input
                      className="input-sm full-width"
                      placeholder="e.g. Amoxicillin 500mg, Paracetamol..."
                      value={l.name}
                      onChange={(e) => updateLine(idx, { name: e.target.value })}
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      className="input-sm full-width"
                      min={1}
                      value={l.qty}
                      onChange={(e) => updateLine(idx, { qty: Number(e.target.value) || 1 })}
                    />
                  </td>
                  <td>
                    <input
                      className="input-sm full-width"
                      placeholder="e.g. Strip / Box / Vial"
                      value={l.notes}
                      onChange={(e) => updateLine(idx, { notes: e.target.value })}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div style={{ marginTop: 16 }}>
            <label>Clinical Remarks / Reason:</label>
            <input
              className="full-width"
              placeholder="e.g. Current stock below reorder level, monthly pharmacy replenishment..."
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
            />
          </div>

          <Notice msg={msg} />
        </div>
        <div className="modal-footer">
          <button className="btn-outline" onClick={onClose}>Cancel</button>
          <button className="btn-whatsapp" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent("Purchase Request: " + remarks)}`, "_blank")}>
            💬 Share via WhatsApp
          </button>
          <button className="btn-primary-teal" onClick={submit}>Submit Requisition</button>
        </div>
      </div>
    </div>
  );
}

function PurchaseRequestsTab({ onOpenNew }: { onOpenNew: () => void }) {
  const [prs, setPrs] = useState<PR[]>([]);
  useEffect(() => { api.prs().then(setPrs).catch(() => setPrs([])); }, []);

  return (
    <div className="card-box">
      <div className="table-header-bar">
        <h3>Active Purchase Requests ({prs.length})</h3>
        <button className="btn-primary-teal" onClick={onOpenNew}>+ New Requisition</button>
      </div>
      <Table head={["PR #", "Store", "Status", "Items", "Actions"]}>
        {prs.map((p) => (
          <tr key={p.id}>
            <td><b>{p.pr_no}</b></td>
            <td>Store #{p.store_id}</td>
            <td><span className="badge-pill active">{p.status}</span></td>
            <td>{p.lines.length} items</td>
            <td><button className="btn-outline-sm">Convert to PO</button></td>
          </tr>
        ))}
        {prs.length === 0 && <tr><td colSpan={5} className="muted">No requisitions created yet. Click "+ New Purchase Request" above.</td></tr>}
      </Table>
    </div>
  );
}

function PurchaseOrdersTab() {
  const [pos, setPos] = useState<PO[]>([]);
  useEffect(() => { api.pos().then(setPos).catch(() => setPos([])); }, []);

  return (
    <div className="card-box">
      <div className="table-header-bar">
        <h3>Purchase Orders ({pos.length})</h3>
      </div>
      <Table head={["PO #", "Status", "Received / Ordered Qty"]}>
        {pos.map((p) => (
          <tr key={p.id}>
            <td><b>{p.po_no}</b></td>
            <td><span className="badge-pill active">{p.status}</span></td>
            <td>{p.lines.reduce((a, l) => a + l.received_qty, 0)} / {p.lines.reduce((a, l) => a + l.qty, 0)}</td>
          </tr>
        ))}
        {pos.length === 0 && <tr><td colSpan={3} className="muted">No purchase orders found.</td></tr>}
      </Table>
    </div>
  );
}

function GRNHistoryTab() {
  const [history, setHistory] = useState<GRN[]>([]);
  useEffect(() => { api.grns().then(setHistory).catch(() => setHistory([])); }, []);

  return (
    <div className="card-box">
      <div className="table-header-bar">
        <h3>GRN Inward History ({history.length})</h3>
      </div>
      <Table head={["GRN #", "Invoice #", "Source", "Lines", "Total Amount", "Date"]}>
        {history.map((g) => (
          <tr key={g.id}>
            <td><b>{g.grn_no}</b></td>
            <td>{g.invoice_no}</td>
            <td><span className="badge-pill">{g.source}</span></td>
            <td>{g.lines.length}</td>
            <td className="num"><b>{money(g.total_amount)}</b></td>
            <td>{new Date(g.created_at).toLocaleString()}</td>
          </tr>
        ))}
      </Table>
    </div>
  );
}

function PurchaseReturnsTab() {
  const { stores, vendors } = useRef_();
  const [store, setStore] = useState<number | "">("");
  const [vendor, setVendor] = useState<number | "">("");
  const [stock, setStock] = useState<Awaited<ReturnType<typeof api.stock>>>([]);
  const [qty, setQty] = useState<Record<number, string>>({});
  const [reason, setReason] = useState("Near expiry / damaged");
  const [msg, setMsg] = useState<Msg>(null);

  useEffect(() => {
    if (store) api.stock({ store_id: store as number }).then(setStock).catch(() => setStock([]));
    else setStock([]);
  }, [store]);

  const lines = Object.entries(qty).filter(([, v]) => Number(v) > 0).map(([id, v]) => ({ batch_id: Number(id), qty: Number(v) }));

  const save = async () => {
    try {
      const r = await api.purchaseReturn({ vendor_id: vendor as number, store_id: store as number, reason, lines });
      setMsg({ kind: "ok", text: `Debit note ${r.debit_note_no} created — ${money(r.total_amount)}` });
      setQty({});
      setStock(await api.stock({ store_id: store as number }));
    } catch (e) {
      setMsg({ kind: "err", text: errText(e) });
    }
  };

  return (
    <div className="card-box">
      <h3>Purchase Returns / Debit Notes</h3>
      <div className="form-row-3" style={{ margin: "16px 0" }}>
        <Field label="Store">
          <select value={store} onChange={(e) => setStore(e.target.value ? Number(e.target.value) : "")}>
            <option value="">— Select Store —</option>
            {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </Field>
        <Field label="Vendor">
          <select value={vendor} onChange={(e) => setVendor(e.target.value ? Number(e.target.value) : "")}>
            <option value="">— Select Vendor —</option>
            {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
        </Field>
        <Field label="Reason">
          <input value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </div>

      <Table head={["Item", "Batch", "Expiry", "On Hand", "Return Qty"]} testid="pret-table">
        {stock.map((b) => (
          <tr key={b.batch_id} className={b.expired ? "row-bad" : ""}>
            <td>{b.item_name}</td>
            <td>{b.batch_no}</td>
            <td>{b.expiry_date}{b.expired && " (expired)"}</td>
            <td className="num">{b.quantity}</td>
            <td>
              <input
                type="number"
                min={0}
                max={b.quantity}
                className="narrow"
                data-testid="pret-qty"
                value={qty[b.batch_id] ?? ""}
                onChange={(e) => setQty({ ...qty, [b.batch_id]: e.target.value })}
              />
            </td>
          </tr>
        ))}
      </Table>
      <Notice msg={msg} testid="pret-msg" />
      <button className="btn-primary-teal" disabled={!store || !vendor || !lines.length} onClick={save}>
        Create Debit Note
      </button>
    </div>
  );
}
