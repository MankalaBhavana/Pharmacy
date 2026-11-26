import { useState } from "react";
import { api } from "../api/client";
import type { PayMode, Sale } from "../api/types";
import { Card, errText, Field, money, Notice, Table, type Msg } from "../components/ui";
import { useRef_ } from "../store";

export default function Returns() {
  const { itemById } = useRef_();
  const [inv, setInv] = useState("");
  const [sales, setSales] = useState<Sale[]>([]);
  const [sale, setSale] = useState<Sale | null>(null);
  const [qty, setQty] = useState<Record<number, string>>({});
  const [mode, setMode] = useState<PayMode>("CASH");
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<Msg>(null);

  const find = async () => {
    setMsg(null); setSale(null);
    try {
      const r = await api.sales({ invoice_no: inv.trim() });
      setSales(r);
      if (r.length === 1) { setSale(r[0]!); setQty({}); }
      if (r.length === 0) setMsg({ kind: "warn", text: "No invoice found" });
    } catch (e) { setMsg({ kind: "err", text: errText(e) }); }
  };
  const lines = sale ? sale.lines.map((l) => ({ sale_line_id: l.id, qty: Number(qty[l.id]) || 0 })).filter((l) => l.qty > 0) : [];
  const submit = async () => {
    if (!sale) return;
    try {
      const r = await api.saleReturn(sale.sale_type === "IP" ? "ip" : "op", { sale_id: sale.id, refund_mode: mode, reason: reason || undefined, lines });
      setMsg({ kind: "ok", text: `Return ${r.return_no} — refund ${money(r.total_refund)}${r.refund_mode === "IPD" ? " (credited to IPD account)" : ` via ${r.refund_mode}`}` });
      const fresh = await api.sales({ invoice_no: sale.invoice_no });
      setSale(fresh[0] ?? null); setQty({});
    } catch (e) { setMsg({ kind: "err", text: errText(e) }); }
  };

  return (
    <>
      <Card title="Sales return — OP / OTC invoices and unused IP medicines">
        <div className="row">
          <Field label="Invoice no."><input data-testid="ret-invoice" value={inv} onChange={(e) => setInv(e.target.value)} onKeyDown={(e) => e.key === "Enter" && find()} placeholder="INV-2026-000001" /></Field>
          <button data-testid="ret-find" onClick={find}>Find</button>
        </div>
        {sales.length > 1 && (
          <ul className="plain">{sales.map((s) => <li key={s.id}><button className="link" onClick={() => { setSale(s); setQty({}); }}>{s.invoice_no} · {s.sale_type} · {money(s.net_amount)}</button></li>)}</ul>
        )}
        <Notice msg={msg} testid="ret-msg" />
        {sale && (
          <div data-testid="ret-sale">
            <p><b>{sale.invoice_no}</b> · {sale.sale_type} · {sale.customer_name ?? "—"} · net {money(sale.net_amount)} · <span className="pill">{sale.status}</span></p>
            <Table head={["Item", "Sold", "Returned", "Net", "Return qty"]} testid="ret-lines">
              {sale.lines.map((l) => (
                <tr key={l.id} data-testid="ret-line">
                  <td>{itemById(l.item_id)?.brand_name ?? l.item_id}</td><td className="num">{l.qty}</td><td className="num">{l.returned_qty}</td><td className="num">{money(l.net_amount)}</td>
                  <td><input type="number" min={0} max={l.qty - l.returned_qty} className="narrow" data-testid="ret-qty" value={qty[l.id] ?? ""} onChange={(e) => setQty({ ...qty, [l.id]: e.target.value })} /></td>
                </tr>
              ))}
            </Table>
            <div className="row">
              {sale.charge_to !== "IPD" && (
                <Field label="Refund mode"><select data-testid="ret-mode" value={mode} onChange={(e) => setMode(e.target.value as PayMode)}><option value="CASH">Cash</option><option value="CARD">Card</option><option value="UPI">UPI</option><option value="CREDIT">Credit note</option></select></Field>
              )}
              <Field label="Reason"><input data-testid="ret-reason" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
              <button className="primary" data-testid="ret-submit" disabled={!lines.length} onClick={submit}>Process return</button>
            </div>
          </div>
        )}
      </Card>
      <p className="muted">Returned units go back to the same batch and store they were issued from. Vendor returns are under Goods Receipt → Purchase return.</p>
    </>
  );
}
