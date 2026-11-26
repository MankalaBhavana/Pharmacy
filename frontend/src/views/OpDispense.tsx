import { useEffect, useMemo, useState } from "react";
import { api, ApiError } from "../api/client";
import type { PayMode, Patient, Rx, Sale, Warning } from "../api/types";
import { Cart, lineGross, PatientPicker, type CartLine } from "../components/Cart";
import { Card, errText, Field, money, Notice, type Msg } from "../components/ui";
import { useRef_ } from "../store";

interface PayRow { mode: PayMode; amount: string }

export default function OpDispense() {
  const { stores, storeOfType, itemById } = useRef_();
  const [storeId, setStoreId] = useState<number | undefined>();
  const [patient, setPatient] = useState<Patient | null>(null);
  const [customer, setCustomer] = useState("");
  const [doctor, setDoctor] = useState("");
  const [rxs, setRxs] = useState<Rx[]>([]);
  const [rxId, setRxId] = useState<number | null>(null);
  const [lines, setLines] = useState<CartLine[]>([]);
  const [billPct, setBillPct] = useState(0);
  const [pays, setPays] = useState<PayRow[]>([{ mode: "CASH", amount: "" }]);
  const [warnings, setWarnings] = useState<Warning[]>([]);
  const [msg, setMsg] = useState<Msg>(null);
  const [invoice, setInvoice] = useState<Sale | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (storeId === undefined) setStoreId((storeOfType("OP_COUNTER") ?? stores[0])?.id);
  }, [stores, storeId, storeOfType]);

  useEffect(() => {
    setRxs([]); setRxId(null);
    if (patient) api.prescriptions(patient.id).then(setRxs).catch(() => setRxs([]));
  }, [patient]);

  const totals = useMemo(() => {
    const gross = lines.reduce((a, l) => a + lineGross(l), 0);
    const total = gross * (1 - billPct / 100);
    const net = Math.round(total);
    return { gross, total, net, roundOff: net - total };
  }, [lines, billPct]);
  const paid = pays.reduce((a, p) => a + (Number(p.amount) || 0), 0);
  const scheduled = lines.some((l) => l.item.schedule !== "OTC");

  const loadRx = async () => {
    const rx = rxs.find((r) => r.id === rxId);
    if (!rx) return;
    try {
      const loaded: CartLine[] = [];
      for (const rl of rx.lines) {
        const code = itemById(rl.item_id)?.code;
        const hit = (await api.lookup(code ?? "", storeId)).find((i) => i.id === rl.item_id);
        if (hit) loaded.push({ item: hit, qty: rl.qty, discount: 0 });
      }
      setLines(loaded);
      setDoctor(rx.doctor_name);
      setMsg({ kind: "ok", text: `Loaded prescription ${rx.rx_no} (${loaded.length} items)` });
    } catch (e) { setMsg({ kind: "err", text: errText(e) }); }
  };

  const dispense = async (ack: boolean) => {
    if (!storeId) return;
    setBusy(true); setMsg(null);
    const payments = pays.filter((p) => p.amount !== "" || pays.length === 1)
      .map((p) => ({ mode: p.mode, amount: p.amount === "" ? totals.net : Number(p.amount) }));
    try {
      const r = await api.opDispense({
        store_id: storeId, sale_type: patient || rxId ? "OP" : "OTC", patient_id: patient?.id ?? null, prescription_id: rxId,
        customer_name: customer || null, doctor_name: doctor || null, bill_discount_pct: billPct, bill_discount_amount: 0,
        acknowledge_warnings: ack, payments,
        lines: lines.map((l) => ({ item_id: l.item.id, qty: l.qty, discount_pct: l.discount })),
      });
      setInvoice(r.sale); setWarnings([]);
      setMsg({ kind: "ok", text: `Invoice ${r.sale.invoice_no} created — net ${money(r.sale.net_amount)}` });
      setLines([]); setPays([{ mode: "CASH", amount: "" }]); setBillPct(0); setRxId(null);
    } catch (e) {
      if (e instanceof ApiError && e.code === "compliance" && e.warnings.length) {
        setWarnings(e.warnings);
        setMsg({ kind: "warn", text: "Clinical warnings — review and acknowledge to continue" });
      } else setMsg({ kind: "err", text: errText(e) });
    } finally { setBusy(false); }
  };

  return (
    <div className="grid-main">
      <div>
        <Card title="Patient / prescription">
          <div className="row">
            <Field label="Store">
              <select data-testid="op-store" value={storeId ?? ""} onChange={(e) => setStoreId(Number(e.target.value))}>
                {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
            <Field label="Patient (optional for OTC)"><PatientPicker value={patient} onChange={setPatient} testid="op-patient" /></Field>
            {!patient && <Field label="Walk-in customer"><input data-testid="op-customer" value={customer} onChange={(e) => setCustomer(e.target.value)} /></Field>}
            <Field label={scheduled ? "Prescriber (required)" : "Prescriber"}><input data-testid="op-doctor" value={doctor} onChange={(e) => setDoctor(e.target.value)} /></Field>
          </div>
          {rxs.length > 0 && (
            <div className="row">
              <Field label="Open prescriptions">
                <select data-testid="op-rx" value={rxId ?? ""} onChange={(e) => setRxId(e.target.value ? Number(e.target.value) : null)}>
                  <option value="">— select —</option>
                  {rxs.map((r) => <option key={r.id} value={r.id}>{r.rx_no} · Dr {r.doctor_name} · {r.lines.length} items</option>)}
                </select>
              </Field>
              <button data-testid="op-rx-load" disabled={!rxId} onClick={loadRx}>Load prescription</button>
            </div>
          )}
        </Card>
        <Card title="Items"><Cart lines={lines} setLines={setLines} storeId={storeId} testid="op-cart" /></Card>
      </div>
      <div>
        <Card title="Bill">
          <dl className="totals" data-testid="op-totals">
            <dt>Gross (MRP, incl. GST)</dt><dd>{money(totals.gross)}</dd>
            <dt>Bill discount %</dt>
            <dd><input type="number" min={0} max={100} className="narrow" data-testid="op-bill-disc" value={billPct} onChange={(e) => setBillPct(Math.min(100, Math.max(0, Number(e.target.value) || 0)))} /></dd>
            <dt>Round-off</dt><dd>{totals.roundOff >= 0 ? "+" : ""}{totals.roundOff.toFixed(2)}</dd>
            <dt><b>Net payable</b></dt><dd data-testid="op-net"><b>{money(totals.net)}</b></dd>
          </dl>
          <h4>Payment (split allowed)</h4>
          {pays.map((p, i) => (
            <div className="row tight" key={i}>
              <select data-testid="op-pay-mode" value={p.mode} onChange={(e) => setPays(pays.map((x, k) => (k === i ? { ...x, mode: e.target.value as PayMode } : x)))}>
                <option value="CASH">Cash</option><option value="CARD">Card</option><option value="UPI">UPI</option><option value="CREDIT">Credit / Insurance</option>
              </select>
              <input type="number" min={0} data-testid="op-pay-amount" placeholder={pays.length === 1 ? String(totals.net) : "amount"} value={p.amount} onChange={(e) => setPays(pays.map((x, k) => (k === i ? { ...x, amount: e.target.value } : x)))} />
              <button type="button" className="link" onClick={() => setPays(pays.map((x, k) => (k === i ? { ...x, amount: String(Math.max(0, totals.net - (paid - (Number(x.amount) || 0)))) } : x)))}>fill</button>
              {pays.length > 1 && <button type="button" className="link danger" onClick={() => setPays(pays.filter((_, k) => k !== i))}>✕</button>}
            </div>
          ))}
          <button type="button" className="link" data-testid="op-pay-add" onClick={() => setPays([...pays, { mode: "CARD", amount: "" }])}>+ split payment</button>
          {pays.length > 1 && <p className={Math.abs(paid - totals.net) < 0.005 ? "ok" : "bad"}>Paid {money(paid)} of {money(totals.net)}</p>}

          {warnings.length > 0 && (
            <div className="notice warn" data-testid="op-warnings">
              <b>⚠ Clinical warnings</b>
              <ul>{warnings.map((w, i) => <li key={i}>{w.message}</li>)}</ul>
              <button data-testid="op-ack" disabled={busy} onClick={() => dispense(true)}>Acknowledge &amp; dispense</button>
            </div>
          )}
          <Notice msg={msg} testid="op-msg" />
          <button className="primary wide" data-testid="op-dispense" disabled={busy || lines.length === 0 || !storeId} onClick={() => dispense(false)}>
            {busy ? "Dispensing…" : "Dispense & generate invoice"}
          </button>
        </Card>
        {invoice && <Invoice sale={invoice} />}
      </div>
    </div>
  );
}

export function Invoice({ sale }: { sale: Sale }) {
  const { itemById } = useRef_();
  return (
    <Card title={`Invoice ${sale.invoice_no}`} actions={<button onClick={() => window.print()}>Print</button>}>
      <div className="invoice" data-testid="invoice">
        <p><b>{sale.sale_type}</b> · {new Date(sale.created_at).toLocaleString()} · {sale.customer_name ?? "Walk-in"}{sale.doctor_name ? ` · Dr ${sale.doctor_name}` : ""}</p>
        <table>
          <thead><tr><th>Item</th><th>Qty</th><th>MRP</th><th>Amount</th></tr></thead>
          <tbody>{sale.lines.map((l) => <tr key={l.id}><td>{itemById(l.item_id)?.brand_name ?? l.item_id}</td><td className="num">{l.qty}</td><td className="num">{money(l.mrp)}</td><td className="num">{money(l.net_amount)}</td></tr>)}</tbody>
        </table>
        <dl className="totals">
          <dt>Discount</dt><dd>{money(sale.discount_total)}</dd><dt>Taxable</dt><dd>{money(sale.taxable_amount)}</dd>
          <dt>GST</dt><dd>{money(sale.tax_total)}</dd><dt>Round-off</dt><dd>{sale.round_off.toFixed(2)}</dd>
          <dt><b>Net</b></dt><dd data-testid="invoice-net"><b>{money(sale.net_amount)}</b></dd>
        </dl>
        <p>{sale.charge_to === "IPD" ? "Posted to IPD billing account" : sale.payments.map((p) => `${p.mode} ${money(p.amount)}`).join(" + ")}</p>
      </div>
    </Card>
  );
}
