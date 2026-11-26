import { useEffect, useState } from "react";
import { api } from "../api/client";
import type { Report } from "../api/types";
import { Card, errText, Field, Notice, Table, today, type Msg } from "../components/ui";

const REPORTS: Array<{ id: string; label: string; params: Array<"range" | "days"> }> = [
  { id: "daily-collection", label: "Daily collection (by payment mode)", params: ["range"] },
  { id: "gst-summary", label: "GST summary", params: ["range"] },
  { id: "stock-valuation", label: "Stock valuation", params: [] },
  { id: "schedule-register", label: "Schedule H1 / X / Narcotic register", params: ["range"] },
  { id: "expiry", label: "Expiry report", params: ["days"] },
  { id: "non-moving", label: "Non-moving stock", params: ["days"] },
  { id: "low-stock", label: "Low stock", params: [] },
];

export default function Reports() {
  const [id, setId] = useState(REPORTS[0]!.id);
  const [from, setFrom] = useState(today());
  const [to, setTo] = useState(today());
  const [days, setDays] = useState(90);
  const [rep, setRep] = useState<Report | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const def = REPORTS.find((r) => r.id === id)!;
  const params = (): Record<string, string | number | undefined> => ({
    from_date: def.params.includes("range") ? from : undefined, to_date: def.params.includes("range") ? to : undefined,
    days: def.params.includes("days") ? days : undefined,
  });

  const run = () => { setMsg(null); api.report(id, params()).then(setRep).catch((e) => { setRep(null); setMsg({ kind: "err", text: errText(e) }); }); };
  useEffect(run, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  const dl = (f: "csv" | "pdf") => api.downloadReport(id, f, params()).then(() => setMsg({ kind: "ok", text: `${def.label} exported as ${f.toUpperCase()}` })).catch((e) => setMsg({ kind: "err", text: errText(e) }));

  return (
    <Card title="Compliance & financial reports">
      <div className="row">
        <Field label="Report"><select data-testid="rep-select" value={id} onChange={(e) => setId(e.target.value)}>{REPORTS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select></Field>
        {def.params.includes("range") && (<>
          <Field label="From"><input type="date" data-testid="rep-from" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
          <Field label="To"><input type="date" data-testid="rep-to" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
        </>)}
        {def.params.includes("days") && <Field label="Days"><input type="number" min={1} data-testid="rep-days" value={days} onChange={(e) => setDays(Number(e.target.value) || 1)} /></Field>}
        <button data-testid="rep-run" onClick={run}>Run</button>
        <button data-testid="rep-csv" onClick={() => dl("csv")}>Export CSV</button>
        <button data-testid="rep-pdf" onClick={() => dl("pdf")}>Export PDF</button>
        <button data-testid="rep-print" onClick={() => window.print()}>Print</button>
      </div>
      <Notice msg={msg} testid="rep-msg" />
      {rep && (
        <div data-testid="rep-result">
          <h4>{rep.title}</h4>
          <Table head={rep.columns.map((c) => c.label)} testid="rep-table">
            {rep.rows.map((r, i) => <tr key={i} data-testid="rep-row">{rep.columns.map((c) => <td key={c.key}>{String(r[c.key] ?? "")}</td>)}</tr>)}
            {rep.rows.length === 0 && <tr><td colSpan={rep.columns.length} className="muted">No data for this selection</td></tr>}
          </Table>
        </div>
      )}
    </Card>
  );
}
