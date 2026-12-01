import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import type { BatchStock } from "../api/types";
import { Card, errText, Field, ItemSearch, money, Notice, Table, Tabs, type Msg } from "../components/ui";
import { useRef_ } from "../store";

export default function Inventory() {
  const { stores } = useRef_();
  const [tab, setTab] = useState<"batches" | "transfer" | "expiry">("batches");
  const [storeId, setStoreId] = useState<number | "">("");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<BatchStock[]>([]);
  const [msg, setMsg] = useState<Msg>(null);
  const [counts, setCounts] = useState<Record<string, string>>({});

  const load = useCallback(() => {
    api.stock({ store_id: storeId === "" ? undefined : storeId, q: q || undefined }).then(setRows).catch((e) => setMsg({ kind: "err", text: errText(e) }));
  }, [storeId, q]);
  useEffect(load, [load]);

  const key = (b: BatchStock) => `${b.batch_id}:${b.store_id}`;
  const audit = async (b: BatchStock) => {
    const v = counts[key(b)];
    if (v === undefined || v === "") return;
    try {
      const r = await api.adjust({ batch_id: b.batch_id, store_id: b.store_id, physical_qty: Number(v), reason: "AUDIT" });
      setMsg({ kind: "ok", text: `Adjustment ${r.adjustment_no}: ${r.delta >= 0 ? "+" : ""}${r.delta}` });
      setCounts((c) => ({ ...c, [key(b)]: "" }));
      load();
    } catch (e) { setMsg({ kind: "err", text: errText(e) }); }
  };

  return (
    <>
      <Tabs prefix="inv" value={tab} onChange={setTab} tabs={[["batches", "Batch-wise stock (FEFO)"], ["expiry", "Expiry / non-moving"], ["transfer", "Inter-store transfer"]]} />
      <Notice msg={msg} testid="inv-msg" />
      {tab === "batches" && (
        <Card title="Stock by batch — earliest expiry is dispensed first">
          <div className="row">
            <Field label="Store / Rack"><select data-testid="inv-store" value={storeId} onChange={(e) => setStoreId(e.target.value ? Number(e.target.value) : "")}><option value="">All stores / racks</option>{stores.map((s) => <option key={s.id} value={s.id}>{s.name}{s.location ? ` (${s.location})` : ""}</option>)}</select></Field>
            <Field label="Search"><input data-testid="inv-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="drug / batch" /></Field>
            <button onClick={load}>Refresh</button>
          </div>
          <Table head={["Drug", "Batch", "Expiry", { label: "Days", num: true }, "Store", "Rack", { label: "Qty", num: true }, { label: "MRP", num: true }, { label: "Cost", num: true }, "Audit count", ""]} testid="inv-table">
            {rows.map((b) => (
              <tr key={key(b)} data-testid="inv-row" className={b.expired ? "row-bad" : b.days_to_expiry <= 30 ? "row-warn" : ""}>
                <td>{b.item_name}<br /><small className="muted">{b.generic_name}</small></td><td data-testid="inv-batch">{b.batch_no}</td>
                <td>{b.expiry_date}{b.expired && <span className="pill bad">BLOCKED</span>}</td><td className="num">{b.days_to_expiry}</td><td>{b.store_name}</td><td>{b.rack}</td>
                <td className="num" data-testid="inv-qty"><b>{b.quantity}</b></td><td className="num">{money(b.mrp)}</td><td className="num">{money(b.landed_cost)}</td>
                <td><input type="number" min={0} className="narrow" data-testid="inv-count" value={counts[key(b)] ?? ""} onChange={(e) => setCounts({ ...counts, [key(b)]: e.target.value })} /></td>
                <td><button className="link" onClick={() => audit(b)}>Adjust</button></td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={11} className="muted">No stock</td></tr>}
          </Table>
        </Card>
      )}
      {tab === "expiry" && <ExpiryTab />}
      {tab === "transfer" && <Transfer onDone={(m) => { setMsg(m); load(); }} />}
    </>
  );
}

function ExpiryTab() {
  const [days, setDays] = useState(90);
  const [name, setName] = useState<"expiry" | "non-moving">("expiry");
  const [rep, setRep] = useState<Awaited<ReturnType<typeof api.report>> | null>(null);
  useEffect(() => { api.report(name, { days }).then(setRep).catch(() => setRep(null)); }, [name, days]);
  return (
    <Card title="Expiry & non-moving stock">
      <div className="row">
        <Field label="Report"><select value={name} onChange={(e) => setName(e.target.value as "expiry" | "non-moving")}><option value="expiry">Expiring / expired</option><option value="non-moving">Non-moving</option></select></Field>
        <Field label="Days"><select data-testid="inv-days" value={days} onChange={(e) => setDays(Number(e.target.value))}>{[30, 60, 90, 180].map((d) => <option key={d}>{d}</option>)}</select></Field>
      </div>
      {rep && <Table head={rep.columns.map((c) => c.label)} testid="inv-expiry-table">{rep.rows.map((r, i) => <tr key={i}>{rep.columns.map((c) => <td key={c.key}>{String(r[c.key] ?? "")}</td>)}</tr>)}</Table>}
    </Card>
  );
}

function Transfer({ onDone }: { onDone: (m: Msg) => void }) {
  const { stores, itemById } = useRef_();
  const [from, setFrom] = useState<number | "">(""); const [to, setTo] = useState<number | "">("");
  const [lines, setLines] = useState<Array<{ item_id: number; qty: number }>>([]);
  const save = async () => {
    try { const r = await api.transfer({ from_store_id: from as number, to_store_id: to as number, lines }); setLines([]); onDone({ kind: "ok", text: `Transfer ${r.transfer_no} completed (FEFO batches moved)` }); }
    catch (e) { onDone({ kind: "err", text: errText(e) }); }
  };
  return (
    <Card title="Inter-store transfer">
      <div className="row">
        <Field label="From Store / Rack"><select data-testid="trf-from" value={from} onChange={(e) => setFrom(e.target.value ? Number(e.target.value) : "")}><option value="">—</option>{stores.map((s) => <option key={s.id} value={s.id}>{s.name}{s.location ? ` (${s.location})` : ""}</option>)}</select></Field>
        <Field label="To Store / Rack"><select data-testid="trf-to" value={to} onChange={(e) => setTo(e.target.value ? Number(e.target.value) : "")}><option value="">—</option>{stores.map((s) => <option key={s.id} value={s.id}>{s.name}{s.location ? ` (${s.location})` : ""}</option>)}</select></Field>
      </div>
      <ItemSearch testid="trf-item" storeId={from === "" ? undefined : from} onPick={(i) => setLines((l) => (l.some((x) => x.item_id === i.id) ? l : [...l, { item_id: i.id, qty: 1 }]))} />
      <ul className="plain">{lines.map((l, i) => <li key={l.item_id}>{itemById(l.item_id)?.brand_name} × <input type="number" className="narrow" min={1} data-testid="trf-qty" value={l.qty} onChange={(e) => setLines(lines.map((x, k) => (k === i ? { ...x, qty: Math.max(1, Number(e.target.value) || 1) } : x)))} /></li>)}</ul>
      <button className="primary" data-testid="trf-save" disabled={!from || !to || from === to || !lines.length} onClick={save}>Transfer stock</button>
    </Card>
  );
}
