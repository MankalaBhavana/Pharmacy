import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import type { ExtractedLine, GRN, PO, PR } from "../api/types";
import { Card, errText, Field, ItemSearch, money, Notice, Table, Tabs, today, type Msg } from "../components/ui";
import { useRef_ } from "../store";

interface Row {
  key: number; item_id: number | null; name: string; batch_no: string; mfg_date: string; expiry_date: string; qty: string; free_qty: string;
  rate: string; mrp: string; gst_rate: string; discount_pct: string; warnings: string[];
}
let rowKey = 0;
const emptyRow = (): Row => ({ key: ++rowKey, item_id: null, name: "", batch_no: "", mfg_date: "", expiry_date: "", qty: "", free_qty: "0", rate: "", mrp: "", gst_rate: "12", discount_pct: "0", warnings: [] });
const fromExtracted = (l: ExtractedLine, itemName: string): Row => ({
  key: ++rowKey, item_id: l.item_id, name: l.item_id ? itemName : l.item_name ?? "", batch_no: l.batch_no ?? "", mfg_date: l.mfg_date ?? "",
  expiry_date: l.expiry_date ?? "", qty: l.qty?.toString() ?? "", free_qty: String(l.free_qty ?? 0), rate: l.rate?.toString() ?? "",
  mrp: l.mrp?.toString() ?? "", gst_rate: (l.gst_rate ?? 12).toString(), discount_pct: String(l.discount_pct ?? 0), warnings: l.warnings,
});

export default function GoodsReceipt() {
  const [tab, setTab] = useState<"grn" | "po" | "pret">("grn");
  return (
    <>
      <Tabs prefix="grn" value={tab} onChange={setTab} tabs={[["grn", "Goods receipt (GRN)"], ["po", "Requisitions & purchase orders"], ["pret", "Purchase return / debit note"]]} />
      {tab === "grn" && <Grn />}
      {tab === "po" && <PrPo />}
      {tab === "pret" && <PurchaseReturnForm />}
    </>
  );
}

function Grn() {
  const { stores, vendors, itemById, storeOfType } = useRef_();
  const [vendorId, setVendorId] = useState<number | "">("");
  const [storeId, setStoreId] = useState<number | "">("");
  const [invoiceNo, setInvoiceNo] = useState("");
  const [invDate, setInvDate] = useState(today());
  const [freight, setFreight] = useState("");
  const [rows, setRows] = useState<Row[]>([emptyRow()]);
  const [source, setSource] = useState("MANUAL");
  const [msg, setMsg] = useState<Msg>(null);
  const [extractMsg, setExtractMsg] = useState<Msg>(null);
  const [history, setHistory] = useState<GRN[]>([]);
  const [busy, setBusy] = useState(false);

  const loadHistory = useCallback(() => { api.grns().then(setHistory).catch(() => setHistory([])); }, []);
  useEffect(loadHistory, [loadHistory]);
  useEffect(() => { if (storeId === "") { const m = storeOfType("MAIN"); if (m) setStoreId(m.id); } }, [stores, storeId, storeOfType]);

  const patch = (key: number, p: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...p } : r)));

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setExtractMsg({ kind: "ok", text: `Reading ${file.name}…` });
    try {
      const res = await api.extractInvoice(file);
      setRows(res.lines.map((l) => fromExtracted(l, itemById(l.item_id ?? -1)?.brand_name ?? "")));
      setSource(res.source);
      const flagged = res.lines.filter((l) => l.warnings.length).length;
      setExtractMsg({ kind: flagged ? "warn" : "ok", text: `Extracted ${res.lines.length} lines from ${res.filename} (${res.source})${flagged ? ` — ${flagged} need review` : ""}` });
    } catch (e) { setExtractMsg({ kind: "err", text: errText(e) }); }
  };

  const save = async () => {
    setMsg(null);
    const bad = rows.find((r) => !r.item_id || !r.batch_no || !r.expiry_date || !(Number(r.qty) >= 0) || r.rate === "" || r.mrp === "");
    if (bad || !vendorId || !storeId) return setMsg({ kind: "err", text: "Complete vendor, store and every line (item, batch, expiry, qty, rate, MRP)" });
    setBusy(true);
    try {
      const g = await api.createGRN({
        vendor_id: vendorId, store_id: storeId, invoice_no: invoiceNo.trim(), invoice_date: invDate || null, freight: Number(freight) || 0, source,
        lines: rows.map((r) => ({
          item_id: r.item_id!, batch_no: r.batch_no.trim(), mfg_date: r.mfg_date || null, expiry_date: r.expiry_date, qty: Number(r.qty) || 0,
          free_qty: Number(r.free_qty) || 0, rate: Number(r.rate), mrp: Number(r.mrp), gst_rate: Number(r.gst_rate), discount_pct: Number(r.discount_pct) || 0,
        })),
      });
      setMsg({ kind: "ok", text: `GRN ${g.grn_no} posted — ${g.lines.length} batches, total ${money(g.total_amount)}` });
      setRows([emptyRow()]); setInvoiceNo(""); setSource("MANUAL"); setExtractMsg(null); loadHistory();
    } catch (e) { setMsg({ kind: "err", text: errText(e) }); } finally { setBusy(false); }
  };

  return (
    <>
      <Card title="Invoice import (CSV / PDF / scanned image — columns auto-detected, no setup)">
        <input type="file" data-testid="grn-file" accept=".csv,.tsv,.txt,.pdf,.png,.jpg,.jpeg,.tif,.tiff,.bmp,.webp" onChange={(e) => onFile(e.target.files?.[0])} />
        <Notice msg={extractMsg} testid="grn-extract-msg" />
        <p className="muted">Review the extracted lines below; unmatched items must be picked from the Drug Master before posting.</p>
      </Card>
      <Card title="Goods receipt note">
        <div className="form-grid">
          <Field label="Vendor"><select data-testid="grn-vendor" value={vendorId} onChange={(e) => setVendorId(e.target.value ? Number(e.target.value) : "")}><option value="">— select —</option>{vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></Field>
          <Field label="Receiving store"><select data-testid="grn-store" value={storeId} onChange={(e) => setStoreId(e.target.value ? Number(e.target.value) : "")}><option value="">— select —</option>{stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
          <Field label="Invoice no."><input data-testid="grn-invoice" value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} /></Field>
          <Field label="Invoice date"><input type="date" data-testid="grn-date" value={invDate} onChange={(e) => setInvDate(e.target.value)} /></Field>
          <Field label="Freight / other charges"><input type="number" min={0} data-testid="grn-freight" value={freight} onChange={(e) => setFreight(e.target.value)} /></Field>
        </div>
        <div className="table-wrap">
          <table data-testid="grn-lines">
            <thead><tr><th>Item</th><th>Batch</th><th>Mfg</th><th>Expiry</th><th>Qty</th><th>Free</th><th>Rate</th><th>MRP</th><th>GST%</th><th>Disc%</th><th /></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key} data-testid="grn-row" className={r.warnings.length ? "row-warn" : ""}>
                  <td className="wide-cell">
                    {r.item_id ? <span><b>{itemById(r.item_id)?.brand_name ?? r.name}</b> <button type="button" className="link" onClick={() => patch(r.key, { item_id: null })}>change</button></span> : (
                      <>
                        {r.name && <small className="bad">“{r.name}” — pick item:</small>}
                        <ItemSearch testid="grn-item" onPick={(i) => patch(r.key, { item_id: i.id, name: i.brand_name, mrp: r.mrp || String(i.default_mrp), gst_rate: String(i.gst_rate) })} />
                      </>
                    )}
                    {r.warnings.map((w, i) => <div key={i} className="muted warn-text">⚠ {w}</div>)}
                  </td>
                  <td><input data-testid="grn-batch" value={r.batch_no} onChange={(e) => patch(r.key, { batch_no: e.target.value })} /></td>
                  <td><input type="date" value={r.mfg_date} onChange={(e) => patch(r.key, { mfg_date: e.target.value })} /></td>
                  <td><input type="date" data-testid="grn-expiry" value={r.expiry_date} onChange={(e) => patch(r.key, { expiry_date: e.target.value })} /></td>
                  <td><input type="number" min={0} className="narrow" data-testid="grn-qty" value={r.qty} onChange={(e) => patch(r.key, { qty: e.target.value })} /></td>
                  <td><input type="number" min={0} className="narrow" data-testid="grn-free" value={r.free_qty} onChange={(e) => patch(r.key, { free_qty: e.target.value })} /></td>
                  <td><input type="number" min={0} step="0.01" className="narrow" data-testid="grn-rate" value={r.rate} onChange={(e) => patch(r.key, { rate: e.target.value })} /></td>
                  <td><input type="number" min={0} step="0.01" className="narrow" data-testid="grn-mrp" value={r.mrp} onChange={(e) => patch(r.key, { mrp: e.target.value })} /></td>
                  <td><input type="number" min={0} className="narrow" value={r.gst_rate} onChange={(e) => patch(r.key, { gst_rate: e.target.value })} /></td>
                  <td><input type="number" min={0} className="narrow no-spin" value={r.discount_pct} onWheel={(e) => e.currentTarget.blur()} onChange={(e) => patch(r.key, { discount_pct: e.target.value })} /></td>
                  <td><button type="button" className="link danger" onClick={() => setRows((rs) => (rs.length > 1 ? rs.filter((x) => x.key !== r.key) : rs))}>✕</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button type="button" data-testid="grn-add-line" onClick={() => setRows((rs) => [...rs, emptyRow()])}>+ Add line</button>
        <Notice msg={msg} testid="grn-msg" />
        <button className="primary" data-testid="grn-save" disabled={busy || !invoiceNo.trim()} onClick={save}>Post GRN &amp; add to stock</button>
      </Card>
      <Card title="Recent receipts">
        <Table head={["GRN", "Invoice", "Source", "Lines", "Total", "Date"]} testid="grn-history">
          {history.map((g) => <tr key={g.id}><td>{g.grn_no}</td><td>{g.invoice_no}</td><td>{g.source}</td><td className="num">{g.lines.length}</td><td className="num">{money(g.total_amount)}</td><td>{new Date(g.created_at).toLocaleString()}</td></tr>)}
        </Table>
      </Card>
    </>
  );
}

function PrPo() {
  const { stores, vendors, itemById } = useRef_();
  const [store, setStore] = useState<number | "">(""); const [vendor, setVendor] = useState<number | "">("");
  const [lines, setLines] = useState<Array<{ item_id: number; qty: number; rate: number }>>([]);
  const [prs, setPrs] = useState<PR[]>([]); const [pos, setPos] = useState<PO[]>([]); const [msg, setMsg] = useState<Msg>(null);
  const load = useCallback(() => { api.prs().then(setPrs).catch(() => undefined); api.pos().then(setPos).catch(() => undefined); }, []);
  useEffect(load, [load]);
  const setLine = (id: number, p: Partial<{ qty: number; rate: number }>) => setLines((ls) => ls.map((l) => (l.item_id === id ? { ...l, ...p } : l)));

  const createPR = async () => { try { const r = await api.createPR({ store_id: store as number, lines: lines.map(({ item_id, qty }) => ({ item_id, qty })) }); setMsg({ kind: "ok", text: `Requisition ${r.pr_no} created` }); setLines([]); load(); } catch (e) { setMsg({ kind: "err", text: errText(e) }); } };
  const createPO = async (pr?: PR) => {
    try {
      const body = pr ? { vendor_id: vendor as number, store_id: pr.store_id, pr_id: pr.id, lines: pr.lines.map((l) => ({ item_id: l.item_id, qty: l.qty, rate: itemById(l.item_id)?.default_mrp ? Math.round((itemById(l.item_id)!.default_mrp * 0.7) * 100) / 100 : 0 })) }
        : { vendor_id: vendor as number, store_id: store as number, lines };
      const r = await api.createPO(body); setMsg({ kind: "ok", text: `Purchase order ${r.po_no} created` }); setLines([]); load();
    } catch (e) { setMsg({ kind: "err", text: errText(e) }); }
  };
  return (
    <>
      <Card title="New requisition / purchase order">
        <div className="row">
          <Field label="Store"><select data-testid="po-store" value={store} onChange={(e) => setStore(e.target.value ? Number(e.target.value) : "")}><option value="">—</option>{stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
          <Field label="Vendor (for PO)"><select data-testid="po-vendor" value={vendor} onChange={(e) => setVendor(e.target.value ? Number(e.target.value) : "")}><option value="">—</option>{vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></Field>
        </div>
        <ItemSearch testid="po-item" onPick={(i) => setLines((l) => (l.some((x) => x.item_id === i.id) ? l : [...l, { item_id: i.id, qty: 10, rate: 0 }]))} />
        <ul className="plain">{lines.map((l) => (
          <li key={l.item_id}>{itemById(l.item_id)?.brand_name} qty <input type="number" className="narrow" min={1} value={l.qty} onChange={(e) => setLine(l.item_id, { qty: Number(e.target.value) || 1 })} />
            rate <input type="number" className="narrow" min={0} value={l.rate} onChange={(e) => setLine(l.item_id, { rate: Number(e.target.value) || 0 })} /></li>))}</ul>
        <Notice msg={msg} testid="po-msg" />
        <button data-testid="pr-save" disabled={!store || !lines.length} onClick={createPR}>Create requisition</button>
        <button className="primary" data-testid="po-save" disabled={!store || !vendor || !lines.length} onClick={() => createPO()}>Create purchase order</button>
      </Card>
      <Card title="Requisitions">
        <Table head={["PR", "Status", "Items", ""]}>{prs.map((p) => <tr key={p.id}><td>{p.pr_no}</td><td>{p.status}</td><td>{p.lines.length}</td><td>{p.status !== "CONVERTED" && <button disabled={!vendor} onClick={() => createPO(p)}>Convert to PO (vendor above)</button>}</td></tr>)}</Table>
      </Card>
      <Card title="Purchase orders">
        <Table head={["PO", "Status", "Received / ordered"]}>{pos.map((p) => <tr key={p.id}><td>{p.po_no}</td><td>{p.status}</td><td>{p.lines.reduce((a, l) => a + l.received_qty, 0)} / {p.lines.reduce((a, l) => a + l.qty, 0)}</td></tr>)}</Table>
      </Card>
    </>
  );
}

function PurchaseReturnForm() {
  const { stores, vendors } = useRef_();
  const [store, setStore] = useState<number | "">(""); const [vendor, setVendor] = useState<number | "">("");
  const [stock, setStock] = useState<Awaited<ReturnType<typeof api.stock>>>([]);
  const [qty, setQty] = useState<Record<number, string>>({}); const [reason, setReason] = useState(""); const [msg, setMsg] = useState<Msg>(null);
  useEffect(() => { if (store) api.stock({ store_id: store as number }).then(setStock).catch(() => setStock([])); else setStock([]); }, [store]);
  const lines = Object.entries(qty).filter(([, v]) => Number(v) > 0).map(([id, v]) => ({ batch_id: Number(id), qty: Number(v) }));
  const save = async () => {
    try { const r = await api.purchaseReturn({ vendor_id: vendor as number, store_id: store as number, reason, lines }); setMsg({ kind: "ok", text: `Debit note ${r.debit_note_no} — ${money(r.total_amount)}` }); setQty({}); setStock(await api.stock({ store_id: store as number })); }
    catch (e) { setMsg({ kind: "err", text: errText(e) }); }
  };
  return (
    <Card title="Return goods to vendor (debit note)">
      <div className="row">
        <Field label="Store"><select data-testid="pret-store" value={store} onChange={(e) => setStore(e.target.value ? Number(e.target.value) : "")}><option value="">—</option>{stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
        <Field label="Vendor"><select data-testid="pret-vendor" value={vendor} onChange={(e) => setVendor(e.target.value ? Number(e.target.value) : "")}><option value="">—</option>{vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></Field>
        <Field label="Reason"><input value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      </div>
      <Table head={["Item", "Batch", "Expiry", "On hand", "Return qty"]} testid="pret-table">
        {stock.map((b) => <tr key={b.batch_id} className={b.expired ? "row-bad" : ""}><td>{b.item_name}</td><td>{b.batch_no}</td><td>{b.expiry_date}{b.expired && " (expired)"}</td><td className="num">{b.quantity}</td>
          <td><input type="number" min={0} max={b.quantity} className="narrow" data-testid="pret-qty" value={qty[b.batch_id] ?? ""} onChange={(e) => setQty({ ...qty, [b.batch_id]: e.target.value })} /></td></tr>)}
      </Table>
      <Notice msg={msg} testid="pret-msg" />
      <button className="primary" data-testid="pret-save" disabled={!store || !vendor || !lines.length} onClick={save}>Create debit note</button>
    </Card>
  );
}
