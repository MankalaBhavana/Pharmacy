import { useEffect, useRef, useState, type ReactNode } from "react";
import { api, ApiError } from "../api/client";
import type { ItemLookup } from "../api/types";

export const money = (n: number | null | undefined): string => "₹" + (n ?? 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const errText = (e: unknown): string => (e instanceof ApiError ? e.message : e instanceof Error ? e.message : String(e));

export type Msg = { kind: "ok" | "err" | "warn"; text: string } | null;

export function Notice({ msg, testid = "notice" }: { msg: Msg; testid?: string }) {
  if (!msg) return null;
  return (
    <div className={`notice ${msg.kind}`} role={msg.kind === "err" ? "alert" : "status"} data-testid={testid}>
      {msg.text}
    </div>
  );
}

export function Card({ title, children, actions }: { title?: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="card">
      {(title || actions) && (
        <header className="card-h">
          <h3>{title}</h3>
          <div>{actions}</div>
        </header>
      )}
      {children}
    </section>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange, prefix }: { tabs: Array<[T, string]>; value: T; onChange: (t: T) => void; prefix: string }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map(([k, label]) => (
        <button key={k} role="tab" aria-selected={value === k} className={value === k ? "tab active" : "tab"} data-testid={`${prefix}-tab-${k}`} onClick={() => onChange(k)}>
          {label}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}

/** Debounced drug search (brand / generic / code) with stock + MRP shown for the chosen store. */
export function ItemSearch({ storeId, onPick, testid }: { storeId?: number; onPick: (i: ItemLookup) => void; testid: string }) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState<ItemLookup[]>([]);
  const seq = useRef(0);

  useEffect(() => {
    if (q.trim().length < 2) {
      setRes([]);
      return;
    }
    const mine = ++seq.current;
    const t = setTimeout(() => {
      api.lookup(q.trim(), storeId).then((r) => { if (mine === seq.current) setRes(r); }).catch(() => setRes([]));
    }, 200);
    return () => clearTimeout(t);
  }, [q, storeId]);

  return (
    <div className="search">
      <input data-testid={`${testid}-input`} placeholder="Search drug by brand / generic / code…" value={q} onChange={(e) => setQ(e.target.value)} />
      {res.length > 0 && (
        <ul className="results" data-testid={`${testid}-results`}>
          {res.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                data-testid={`${testid}-result`}
                data-item-id={r.id}
                onClick={() => { onPick(r); setQ(""); setRes([]); }}
              >
                <b>{r.brand_name}</b> {r.strength} <small>({r.generic_name}) · {r.schedule}</small>
                <span className={r.available > 0 ? "pill ok" : "pill bad"}>{r.available > 0 ? `${r.available} in stock` : "no stock"}</span>
                <span className="mrp">{money(r.next_mrp)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function Table({ head, children, testid }: { head: Array<string | { label: string; num?: boolean }>; children: ReactNode; testid?: string }) {
  return (
    <div className="table-wrap">
      <table data-testid={testid}>
        <thead>
          <tr>
            {head.map((h) => {
              const label = typeof h === "string" ? h : h.label;
              const isNum = typeof h === "object" && h.num;
              return <th key={label} className={isNum ? "num" : undefined}>{label}</th>;
            })}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export const today = (): string => new Date().toISOString().slice(0, 10);
export { PhoneInput } from "./PhoneInput";
