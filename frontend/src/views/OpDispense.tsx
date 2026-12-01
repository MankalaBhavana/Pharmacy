import { useEffect, useMemo, useState } from "react";
import { api, ApiError } from "../api/client";
import type { PayMode, Patient, Rx, Sale, Warning } from "../api/types";
import { Cart, lineGross, PatientPicker, type CartLine } from "../components/Cart";
import { Card, errText, money, Notice, type Msg } from "../components/ui";
import { useRef_ } from "../store";

interface PayRow { mode: PayMode; amount: string }

export default function OpDispense({ embedded = false }: { embedded?: boolean }) {
  const { stores, storeOfType, itemById } = useRef_();
  const [storeId, setStoreId] = useState<number | undefined>();
  const [patient, setPatient] = useState<Patient | null>(null);
  const [customer, setCustomer] = useState("");
  const [doctor, setDoctor] = useState("");
  const [rxs, setRxs] = useState<Rx[]>([]);
  const [rxId, setRxId] = useState<number | null>(null);
  const [lines, setLines] = useState<CartLine[]>([]);
  const [billPct, setBillPct] = useState("");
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

  const billPctNum = Number(billPct) || 0;
  const totals = useMemo(() => {
    const gross = lines.reduce((a, l) => a + lineGross(l), 0);
    const discountAmount = gross * (billPctNum / 100);
    const total = gross - discountAmount;
    const net = Math.round(total);
    return { gross, discountAmount, total, net, roundOff: net - total };
  }, [lines, billPctNum]);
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
        customer_name: customer || null, doctor_name: doctor || null, bill_discount_pct: billPctNum, bill_discount_amount: 0,
        acknowledge_warnings: ack, payments,
        lines: lines.map((l) => ({ item_id: l.item.id, qty: l.qty, discount_pct: l.discount })),
      });
      setInvoice(r.sale); setWarnings([]);
      setMsg({ kind: "ok", text: `Invoice ${r.sale.invoice_no} created — net ${money(r.sale.net_amount)}` });
      setLines([]); setPays([{ mode: "CASH", amount: "" }]); setBillPct(""); setRxId(null);
    } catch (e) {
      if (e instanceof ApiError && e.code === "compliance" && e.warnings.length) {
        setWarnings(e.warnings);
        setMsg({ kind: "warn", text: "Clinical warnings — review and acknowledge to continue" });
      } else setMsg({ kind: "err", text: errText(e) });
    } finally { setBusy(false); }
  };

  return (
    <div className={embedded ? "" : "view-container"}>
      {!embedded && (
        <div className="header-actions-bar">
          <div className="breadcrumbs">
            <span>HospAI</span> / <span>Pharmacy</span> / <span className="current">Dispense</span>
          </div>
          <div className="action-buttons">
            <span className="dashboard-live-pill">● OP Counter Active</span>
          </div>
        </div>
      )}

      <div className="op-layout-grid">
        <div className="op-left-column">
          <div className="dispense-card" style={{ marginBottom: 18 }}>
            <div className="dispense-card-head">
              <div className="dispense-card-title-group">
                <span className="material-symbols-outlined dispense-card-ico" aria-hidden="true">person_search</span>
                <h3>Patient &amp; Prescription</h3>
              </div>
              <span className="dashboard-live-pill">OP Counter</span>
            </div>

            <div className="form-row-2 dispense-form-grid">
              <div className="form-col">
                <label>Dispense Store / Rack *</label>
                <select data-testid="op-store" value={storeId ?? ""} onChange={(e) => setStoreId(Number(e.target.value))}>
                  {stores.map((s) => <option key={s.id} value={s.id}>{s.name}{s.location ? ` (${s.location})` : ""}</option>)}
                </select>
              </div>
              <div className="form-col">
                <label>{scheduled ? "Prescribing Doctor (required) *" : "Prescribing Doctor (optional)"}</label>
                <input
                  data-testid="op-doctor"
                  placeholder="e.g. Dr. A. Sharma"
                  value={doctor}
                  onChange={(e) => setDoctor(e.target.value)}
                />
              </div>
            </div>

            <div className="form-row-2 dispense-form-grid" style={{ marginTop: 14 }}>
              <div className="form-col">
                <label>Registered Patient (optional for OTC)</label>
                <PatientPicker value={patient} onChange={setPatient} testid="op-patient" />
              </div>
              {!patient && (
                <div className="form-col">
                  <label>Walk-in Customer Name</label>
                  <input
                    data-testid="op-customer"
                    placeholder="e.g. Walk-in Customer / Cash Sale"
                    value={customer}
                    onChange={(e) => setCustomer(e.target.value)}
                  />
                </div>
              )}
            </div>

            {rxs.length > 0 && (
              <div className="form-row-2" style={{ marginTop: 16, paddingTop: 14, borderTop: "1px dashed var(--line)" }}>
                <div className="form-col">
                  <label>Open Prescriptions ({rxs.length})</label>
                  <select data-testid="op-rx" value={rxId ?? ""} onChange={(e) => setRxId(e.target.value ? Number(e.target.value) : null)}>
                    <option value="">— select prescription to load —</option>
                    {rxs.map((r) => <option key={r.id} value={r.id}>{r.rx_no} · Dr {r.doctor_name} · {r.lines.length} items</option>)}
                  </select>
                </div>
                <div className="form-col" style={{ display: "flex", alignItems: "flex-end" }}>
                  <button type="button" className="btn-secondary" data-testid="op-rx-load" disabled={!rxId} onClick={loadRx} style={{ width: "100%" }}>
                    📋 Load Prescription Items
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="dispense-card">
            <div className="dispense-card-head">
              <div className="dispense-card-title-group">
                <span className="material-symbols-outlined dispense-card-ico" aria-hidden="true">prescriptions</span>
                <h3>Dispense Items ({lines.length})</h3>
              </div>
              <span className="fefo-badge">
                <span className="material-symbols-outlined" style={{ fontSize: 16 }} aria-hidden="true">verified</span>
                <span>FEFO batch allocation enabled</span>
              </span>
            </div>
            <Cart lines={lines} setLines={setLines} storeId={storeId} testid="op-cart" />
          </div>
        </div>

        <div className="op-right-column">
          <div className="dispense-card op-bill-card">
            <div className="dispense-card-head">
              <div className="dispense-card-title-group">
                <span className="material-symbols-outlined dispense-card-ico" aria-hidden="true">receipt_long</span>
                <h3>Bill &amp; Settlement</h3>
              </div>
              <span className="badge-pill">INR ₹</span>
            </div>

            <div className="bill-summary-list" data-testid="op-totals">
              <div className="bill-line">
                <span>Gross (MRP, incl. GST)</span>
                <b>{money(totals.gross)}</b>
              </div>
              <div className="bill-line">
                <span>Bill Discount %</span>
                <div className="bill-disc-wrap">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    className="input-sm no-spin"
                    style={{ width: 65, textAlign: "right" }}
                    data-testid="op-bill-disc"
                    placeholder="0"
                    value={billPct}
                    onWheel={(e) => e.currentTarget.blur()}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (raw === "") {
                        setBillPct("");
                      } else {
                        setBillPct(String(Math.min(100, Math.max(0, Number(raw) || 0))));
                      }
                    }}
                  />
                  <span>%</span>
                </div>
              </div>
              <div className="bill-line">
                <span>Discount Amount</span>
                <span style={{ color: "#15803D", fontWeight: 600 }}>-{money(totals.discountAmount)}</span>
              </div>
              <div className="bill-line">
                <span>Round-off</span>
                <span>{totals.roundOff >= 0 ? "+" : ""}{totals.roundOff.toFixed(2)}</span>
              </div>
              <div className="bill-line bill-total-line">
                <span>Net Payable</span>
                <span className="bill-net-price" data-testid="op-net">{money(totals.net)}</span>
              </div>
            </div>

            <div className="payment-section-box">
              <div className="payment-section-header">
                <h4>Payment Method</h4>
                <button
                  type="button"
                  className="dash-btn-pastel-secondary dispense-mini-btn"
                  data-testid="op-pay-add"
                  onClick={() => setPays([...pays, { mode: "CARD", amount: "" }])}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 14 }} aria-hidden="true">call_split</span>
                  <span>Split</span>
                </button>
              </div>

              {pays.map((p, i) => (
                <div className="pay-row" key={i}>
                  <select
                    className="input-sm"
                    data-testid="op-pay-mode"
                    value={p.mode}
                    onChange={(e) => setPays(pays.map((x, k) => (k === i ? { ...x, mode: e.target.value as PayMode } : x)))}
                    style={{ width: 112 }}
                  >
                    <option value="CASH">Cash</option>
                    <option value="CARD">Card</option>
                    <option value="UPI">UPI</option>
                    <option value="CREDIT">Credit / Insurance</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    className="input-sm"
                    style={{ flex: 1, textAlign: "right" }}
                    data-testid="op-pay-amount"
                    placeholder={pays.length === 1 ? String(totals.net) : "amount"}
                    value={p.amount}
                    onChange={(e) => setPays(pays.map((x, k) => (k === i ? { ...x, amount: e.target.value } : x)))}
                  />
                  <button
                    type="button"
                    className="dash-btn-pastel-secondary dispense-mini-btn"
                    title="Fill remaining net amount"
                    onClick={() => setPays(pays.map((x, k) => (k === i ? { ...x, amount: String(Math.max(0, totals.net - (paid - (Number(x.amount) || 0)))) } : x)))}
                  >
                    Fill
                  </button>
                  {pays.length > 1 && (
                    <button
                      type="button"
                      className="btn-del"
                      title="Remove split payment row"
                      onClick={() => setPays(pays.filter((_, k) => k !== i))}
                    >
                      ✕
                    </button>
                  )}
                </div>
              ))}

              {pays.length > 1 && (
                <div style={{ marginTop: 6, fontSize: 12 }}>
                  <span className={Math.abs(paid - totals.net) < 0.005 ? "text-bold-green" : "text-danger"}>
                    Paid {money(paid)} of {money(totals.net)}
                  </span>
                </div>
              )}
            </div>

            {warnings.length > 0 && (
              <div className="notice warn" data-testid="op-warnings" style={{ marginTop: 14 }}>
                <b>⚠ Clinical Safety Alerts:</b>
                <ul style={{ margin: "6px 0 8px 18px", padding: 0 }}>
                  {warnings.map((w, i) => <li key={i}>{w.message}</li>)}
                </ul>
                <button
                  type="button"
                  className="btn-primary-teal"
                  style={{ width: "100%", background: "#d97706" }}
                  data-testid="op-ack"
                  disabled={busy}
                  onClick={() => dispense(true)}
                >
                  Acknowledge Alerts &amp; Dispense
                </button>
              </div>
            )}

            <div style={{ marginTop: 12 }}>
              <Notice msg={msg} testid="op-msg" />
            </div>

            <button
              className="dash-action-btn dash-btn-pastel-primary dispense-cta-btn"
              data-testid="op-dispense"
              disabled={busy || lines.length === 0 || !storeId}
              onClick={() => dispense(false)}
            >
              <span className="material-symbols-outlined" style={{ fontSize: 20 }} aria-hidden="true">receipt_long</span>
              <span>{busy ? "Dispensing Medication…" : "Dispense & Generate Invoice"}</span>
            </button>
          </div>

          {invoice && <Invoice sale={invoice} />}
        </div>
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
