import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "../api/client";
import type { Admission, Indent, Patient, Sale, Warning } from "../api/types";
import { Cart, PatientPicker, type CartLine } from "../components/Cart";
import { Card, errText, Field, ItemSearch, money, Notice, Table, Tabs, type Msg } from "../components/ui";
import { useRef_ } from "../store";
import { Invoice } from "./OpDispense";

type Tab = "indents" | "direct" | "new" | "admit";

export default function IpDispense() {
  const { stores, storeOfType, itemById } = useRef_();
  const [tab, setTab] = useState<Tab>("indents");
  const [adms, setAdms] = useState<Admission[]>([]);
  const [indents, setIndents] = useState<Indent[]>([]);
  const [storeId, setStoreId] = useState<number | undefined>();
  const [chargeTo, setChargeTo] = useState<"IPD" | "PAID">("IPD");
  const [msg, setMsg] = useState<Msg>(null);
  const [warnings, setWarnings] = useState<Warning[]>([]);
  const [invoice, setInvoice] = useState<Sale | null>(null);

  const reload = useCallback(() => {
    api.admissions().then(setAdms).catch((e) => setMsg({ kind: "err", text: errText(e) }));
    api.indents("OPEN").then(setIndents).catch(() => setIndents([]));
  }, []);
  useEffect(reload, [reload]);
  useEffect(() => { if (storeId === undefined) setStoreId((storeOfType("IP_PHARMACY") ?? stores[0])?.id); }, [stores, storeId, storeOfType]);

  const admName = (id: number) => { const a = adms.find((x) => x.id === id); return a ? `${a.patient_name} (${a.ward}${a.bed ? "/" + a.bed : ""})` : `Admission ${id}`; };
  const payFor = (net: number) => [{ mode: "CASH" as const, amount: net }];

  const fulfil = async (ind: Indent, ack = false) => {
    if (!storeId) return;
    setMsg(null);
    try {
      // Indents always post to the IPD billing account; cash issues go through "Direct issue".
      const r = await api.fulfil(ind.id, { store_id: storeId, charge_to: "IPD", payments: [], acknowledge_warnings: ack });
      setInvoice(r.sale); setWarnings([]);
      setMsg({ kind: "ok", text: `Indent ${r.indent.indent_no} ${r.indent.status} — invoice ${r.sale.invoice_no}, ${money(r.sale.net_amount)} posted to ${r.sale.charge_to === "IPD" ? "IPD account" : "cash"}` });
      reload();
    } catch (e) {
      if (e instanceof ApiError && e.code === "compliance") { setWarnings(e.warnings); setMsg({ kind: "warn", text: `Indent ${ind.indent_no}: warnings need acknowledgement` }); }
      else setMsg({ kind: "err", text: errText(e) });
    }
  };

  return (
    <>
      <Tabs prefix="ip" value={tab} onChange={setTab} tabs={[["indents", "Ward indents"], ["direct", "Direct issue"], ["new", "New indent"], ["admit", "Admit patient"]]} />
      <Notice msg={msg} testid="ip-msg" />
      {warnings.length > 0 && (
        <div className="notice warn" data-testid="ip-warnings"><b>⚠ Clinical warnings</b><ul>{warnings.map((w, i) => <li key={i}>{w.message}</li>)}</ul></div>
      )}
      {tab === "indents" && (
        <Card title={`Pending indents (${indents.length})`} actions={<button onClick={reload}>Refresh</button>}>
          <div className="row">
            <Field label="Issue from Store / Rack">
              <select data-testid="ip-store" value={storeId ?? ""} onChange={(e) => setStoreId(Number(e.target.value))}>{stores.map((s) => <option key={s.id} value={s.id}>{s.name}{s.location ? ` (${s.location})` : ""}</option>)}</select>
            </Field>
          </div>
          <Table head={["Indent", "Patient / ward", "Items (issued / requested)", "Status", ""]} testid="indent-table">
            {indents.map((i) => (
              <tr key={i.id} data-testid="indent-row" data-indent-no={i.indent_no}>
                <td>{i.indent_no}</td><td>{admName(i.admission_id)}</td>
                <td>{i.lines.map((l) => <div key={l.id}>{itemById(l.item_id)?.brand_name ?? l.item_id}: {l.qty_issued}/{l.qty_requested}</div>)}</td>
                <td><span className="pill">{i.status}</span></td>
                <td><button data-testid="indent-fulfil" onClick={() => fulfil(i)}>Fulfil</button>{warnings.length > 0 && <button data-testid="indent-fulfil-ack" onClick={() => fulfil(i, true)}>Ack &amp; fulfil</button>}</td>
              </tr>
            ))}
            {indents.length === 0 && <tr><td colSpan={5} className="muted">No pending indents</td></tr>}
          </Table>
        </Card>
      )}
      {tab === "direct" && <Direct adms={adms} storeId={storeId} setStoreId={setStoreId} chargeTo={chargeTo} setChargeTo={setChargeTo}
        payFor={payFor} onDone={(s, m) => { setInvoice(s); setMsg(m); setWarnings([]); reload(); }} onWarn={(w) => { setWarnings(w); setMsg({ kind: "warn", text: "Warnings need acknowledgement" }); }} onErr={(t) => setMsg({ kind: "err", text: t })} />}
      {tab === "new" && <NewIndent adms={adms} onDone={(m) => { setMsg(m); reload(); }} />}
      {tab === "admit" && <Admit onDone={(m) => { setMsg(m); reload(); }} />}
      {invoice && <Invoice sale={invoice} />}
    </>
  );
}

function Direct(p: {
  adms: Admission[]; storeId: number | undefined; setStoreId: (n: number) => void; chargeTo: "IPD" | "PAID"; setChargeTo: (c: "IPD" | "PAID") => void;
  payFor: (n: number) => Array<{ mode: "CASH"; amount: number }>; onDone: (s: Sale, m: Msg) => void; onWarn: (w: Warning[]) => void; onErr: (t: string) => void;
}) {
  const { stores } = useRef_();
  const [adm, setAdm] = useState<number | "">("");
  const [lines, setLines] = useState<CartLine[]>([]);
  const send = async (ack: boolean) => {
    if (!adm || !p.storeId) return;
    const body = { admission_id: adm, store_id: p.storeId, charge_to: p.chargeTo, acknowledge_warnings: ack, payments: [] as Array<{ mode: "CASH"; amount: number }>,
      lines: lines.map((l) => ({ item_id: l.item.id, qty: l.qty, discount_pct: 0 })) };
    try {
      if (p.chargeTo === "PAID") body.payments = p.payFor(Math.round(lines.reduce((a, l) => a + l.qty * (l.item.next_mrp ?? 0), 0)));
      const r = await api.ipDispense(body);
      p.onDone(r.sale, { kind: "ok", text: `Invoice ${r.sale.invoice_no} — ${money(r.sale.net_amount)} ${r.sale.charge_to === "IPD" ? "posted to IPD account" : "collected"}` });
      setLines([]);
    } catch (e) {
      if (e instanceof ApiError && e.code === "compliance") p.onWarn(e.warnings);
      else p.onErr(errText(e));
    }
  };
  return (
    <Card title="Direct IP issue">
      <div className="row">
        <Field label="Admitted patient">
          <select data-testid="ipd-admission" value={adm} onChange={(e) => setAdm(e.target.value ? Number(e.target.value) : "")}>
            <option value="">— select —</option>{p.adms.map((a) => <option key={a.id} value={a.id}>{a.patient_name} · {a.ward}{a.bed ? "/" + a.bed : ""} · {a.admission_no}</option>)}
          </select>
        </Field>
        <Field label="Issue from Store / Rack"><select data-testid="ipd-store" value={p.storeId ?? ""} onChange={(e) => p.setStoreId(Number(e.target.value))}>{stores.map((s) => <option key={s.id} value={s.id}>{s.name}{s.location ? ` (${s.location})` : ""}</option>)}</select></Field>
        <Field label="Charge to">
          <select data-testid="ipd-charge" value={p.chargeTo} onChange={(e) => p.setChargeTo(e.target.value as "IPD" | "PAID")}><option value="IPD">IPD billing account</option><option value="PAID">Cash (patient pays now)</option></select>
        </Field>
      </div>
      <Cart lines={lines} setLines={setLines} storeId={p.storeId} testid="ipd-cart" showDiscount={false} />
      <button className="primary" data-testid="ipd-issue" disabled={!adm || lines.length === 0} onClick={() => send(false)}>Issue medicines</button>
      <button data-testid="ipd-issue-ack" disabled={!adm || lines.length === 0} onClick={() => send(true)}>Acknowledge warnings &amp; issue</button>
    </Card>
  );
}

function NewIndent({ adms, onDone }: { adms: Admission[]; onDone: (m: Msg) => void }) {
  const { itemById } = useRef_();
  const [adm, setAdm] = useState<number | "">("");
  const [lines, setLines] = useState<Array<{ item_id: number; qty: number }>>([]);
  const save = async () => {
    if (!adm) return;
    try { const r = await api.createIndent({ admission_id: adm, lines }); setLines([]); onDone({ kind: "ok", text: `Indent ${r.indent_no} raised` }); }
    catch (e) { onDone({ kind: "err", text: errText(e) }); }
  };
  return (
    <Card title="Raise ward indent">
      <Field label="Admitted patient">
        <select data-testid="ind-admission" value={adm} onChange={(e) => setAdm(e.target.value ? Number(e.target.value) : "")}>
          <option value="">— select —</option>{adms.map((a) => <option key={a.id} value={a.id}>{a.patient_name} · {a.ward}</option>)}
        </select>
      </Field>
      <ItemSearch testid="ind-search" onPick={(i) => setLines((l) => (l.some((x) => x.item_id === i.id) ? l : [...l, { item_id: i.id, qty: 1 }]))} />
      <ul className="plain">
        {lines.map((l, i) => (
          <li key={l.item_id}>{itemById(l.item_id)?.brand_name} ×
            <input type="number" min={1} className="narrow" data-testid="ind-qty" value={l.qty} onChange={(e) => setLines(lines.map((x, k) => (k === i ? { ...x, qty: Math.max(1, Number(e.target.value) || 1) } : x)))} />
          </li>
        ))}
      </ul>
      <button className="primary" data-testid="ind-save" disabled={!adm || lines.length === 0} onClick={save}>Raise indent</button>
    </Card>
  );
}

function Admit({ onDone }: { onDone: (m: Msg) => void }) {
  const [patient, setPatient] = useState<Patient | null>(null);
  const [ward, setWard] = useState("ICU");
  const [bed, setBed] = useState("");
  const save = async () => {
    if (!patient) return;
    try { const a = await api.admit({ patient_id: patient.id, ward, bed: bed || undefined }); setPatient(null); onDone({ kind: "ok", text: `Admitted ${a.patient_name} (${a.admission_no})` }); }
    catch (e) { onDone({ kind: "err", text: errText(e) }); }
  };
  return (
    <Card title="Admit patient">
      <div className="row">
        <Field label="Patient"><PatientPicker value={patient} onChange={setPatient} testid="adm-patient" /></Field>
        <Field label="Ward"><input data-testid="adm-ward" value={ward} onChange={(e) => setWard(e.target.value)} /></Field>
        <Field label="Bed"><input data-testid="adm-bed" value={bed} onChange={(e) => setBed(e.target.value)} /></Field>
      </div>
      <button className="primary" data-testid="adm-save" disabled={!patient || !ward} onClick={save}>Admit</button>
    </Card>
  );
}
