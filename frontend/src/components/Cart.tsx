import { useState } from "react";
import { api } from "../api/client";
import type { ItemLookup, Patient } from "../api/types";
import { errText, ItemSearch, money, PhoneInput, Table } from "./ui";

export interface CartLine {
  item: ItemLookup;
  qty: number;
  discount: number;
}

export const lineGross = (l: CartLine): number => l.qty * (l.item.next_mrp ?? 0) * (1 - l.discount / 100);

export function Cart({ lines, setLines, storeId, testid, showDiscount = true }: {
  lines: CartLine[]; setLines: (l: CartLine[]) => void; storeId?: number; testid: string; showDiscount?: boolean;
}) {
  const [alts, setAlts] = useState<{ idx: number; list: ItemLookup[] } | null>(null);
  const [err, setErr] = useState("");

  const add = (item: ItemLookup) => {
    const i = lines.findIndex((l) => l.item.id === item.id);
    if (i >= 0) setLines(lines.map((l, k) => (k === i ? { ...l, qty: l.qty + 1 } : l)));
    else setLines([...lines, { item, qty: 1, discount: 0 }]);
  };
  const patch = (i: number, p: Partial<CartLine>) => setLines(lines.map((l, k) => (k === i ? { ...l, ...p } : l)));

  const showAlts = async (i: number) => {
    const l = lines[i];
    if (!l) return;
    try {
      setErr("");
      setAlts({ idx: i, list: await api.alternates(l.item.id, storeId) });
    } catch (e) {
      setErr(errText(e));
    }
  };

  return (
    <div data-testid={testid}>
      <ItemSearch storeId={storeId} onPick={add} testid={`${testid}-search`} />
      {err && <div className="notice err">{err}</div>}
      <Table head={["Drug", "Sched", "Avail", "MRP", "Qty", ...(showDiscount ? ["Disc %"] : []), "Amount", ""]} testid={`${testid}-table`}>
        {lines.map((l, i) => (
          <tr key={l.item.id} data-testid={`${testid}-row`}>
            <td><b>{l.item.brand_name}</b> {l.item.strength}<br /><small className="muted">{l.item.generic_name}</small></td>
            <td>{l.item.schedule}</td>
            <td className={l.item.available < l.qty ? "num bad" : "num"}>{l.item.available}</td>
            <td className="num">{money(l.item.next_mrp)}</td>
            <td><input type="number" min={1} className="narrow" data-testid={`${testid}-qty`} value={l.qty} onChange={(e) => patch(i, { qty: Math.max(1, Number(e.target.value) || 1) })} /></td>
            {showDiscount && <td><input type="number" min={0} max={100} className="narrow no-spin" data-testid={`${testid}-disc`} placeholder="0" value={l.discount === 0 ? "" : l.discount} onWheel={(e) => e.currentTarget.blur()} onChange={(e) => patch(i, { discount: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })} /></td>}
            <td className="num">{money(lineGross(l))}</td>
            <td className="nowrap">
              <button type="button" className="link" onClick={() => showAlts(i)} data-testid={`${testid}-alt`}>Alternates</button>
              <button type="button" className="link danger" onClick={() => setLines(lines.filter((_, k) => k !== i))} aria-label="Remove">✕</button>
            </td>
          </tr>
        ))}
        {lines.length === 0 && <tr><td colSpan={8} className="muted">Search and add drugs…</td></tr>}
      </Table>
      {alts && (
        <div className="notice warn" data-testid={`${testid}-alt-list`}>
          <b>Alternate brands (same generic, strength, form):</b>
          {alts.list.length === 0 && " none found"}
          <ul className="plain">
            {alts.list.map((a) => (
              <li key={a.id}>
                <button type="button" className="link" onClick={() => { patch(alts.idx, { item: a }); setAlts(null); }}>
                  {a.brand_name} {a.strength} — {a.available} in stock @ {money(a.next_mrp)}
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="link" onClick={() => setAlts(null)}>close</button>
        </div>
      )}
    </div>
  );
}

export function PatientPicker({ value, onChange, testid }: { value: Patient | null; onChange: (p: Patient | null) => void; testid: string }) {
  const [q, setQ] = useState("");
  const [list, setList] = useState<Patient[]>([]);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [allergies, setAllergies] = useState("");
  const [err, setErr] = useState("");

  const search = async (text: string) => {
    setQ(text);
    if (text.trim().length < 2) return setList([]);
    try { setList(await api.patients(text.trim())); } catch { setList([]); }
  };
  const create = async () => {
    try {
      const p = await api.createPatient({
        name: name.trim(),
        phone: phone.trim() || undefined,
        allergies: allergies.split(",").map((a) => a.trim()).filter(Boolean)
      });
      onChange(p); setCreating(false); setName(""); setPhone(""); setAllergies(""); setErr("");
    } catch (e) { setErr(errText(e)); }
  };

  if (value) {
    return (
      <div className="chip" data-testid={`${testid}-selected`}>
        <b>{value.name}</b> · {value.uhid}{value.phone ? ` · ${value.phone}` : ""}{value.allergies.length > 0 && <span className="pill bad">Allergy: {value.allergies.join(", ")}</span>}
        <button type="button" className="link" onClick={() => onChange(null)}>change</button>
      </div>
    );
  }
  return (
    <div className="search" data-testid={testid}>
      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
        <input
          data-testid={`${testid}-search`}
          placeholder="Find patient by name / UHID / phone…"
          value={q}
          onChange={(e) => search(e.target.value)}
          style={{ flex: 1 }}
        />
        <button
          type="button"
          className="btn-outline-sm"
          data-testid={`${testid}-new`}
          onClick={() => setCreating(true)}
          style={{ whiteSpace: "nowrap" }}
        >
          + New Patient
        </button>
      </div>
      {list.length > 0 && (
        <ul className="results">
          {list.map((p) => (
            <li key={p.id}>
              <button type="button" data-testid={`${testid}-result`} onClick={() => { onChange(p); setList([]); setQ(""); }}>
                {p.name} <small>{p.uhid}{p.phone ? ` · ${p.phone}` : ""}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
      {creating && (
        <div className="modal-backdrop">
          <div className="modal-dialog" style={{ maxWidth: 520 }}>
            <div className="modal-header">
              <div>
                <h3>Register New Patient</h3>
                <p className="modal-subtitle">Add outpatient record with mobile number and allergy tracking.</p>
              </div>
              <button type="button" className="modal-close-btn" onClick={() => setCreating(false)}>✕</button>
            </div>
            <div className="modal-body">
              <div className="form-col" style={{ marginBottom: 14 }}>
                <label>Patient Full Name *</label>
                <input
                  data-testid={`${testid}-new-name`}
                  placeholder="e.g. Ramesh Kumar"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="form-col" style={{ marginBottom: 14 }}>
                <label>Mobile / Phone Number</label>
                <PhoneInput
                  value={phone}
                  onChange={(formatted) => setPhone(formatted)}
                  placeholder="Enter mobile number"
                  testid={`${testid}-new-phone`}
                />
              </div>
              <div className="form-col">
                <label>Known Allergies (optional, comma-separated)</label>
                <input
                  data-testid={`${testid}-new-allergies`}
                  placeholder="e.g. Penicillin, Sulfa drugs, Aspirin"
                  value={allergies}
                  onChange={(e) => setAllergies(e.target.value)}
                />
              </div>
              {err && <div className="notice err" style={{ marginTop: 12 }}>{err}</div>}
            </div>
            <div className="modal-footer">
              <button type="button" className="btn-outline" onClick={() => setCreating(false)}>Cancel</button>
              <button
                type="button"
                className="btn-primary-teal"
                data-testid={`${testid}-new-save`}
                disabled={!name.trim()}
                onClick={create}
              >
                Save & Select Patient
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
