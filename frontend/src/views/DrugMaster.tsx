import { useEffect, useState } from "react";
import { api } from "../api/client";
import type { ItemIn, Schedule, StoreType } from "../api/types";
import { Card, errText, Field, Notice, Table, Tabs, type Msg } from "../components/ui";
import { useRef_ } from "../store";

const blank: ItemIn = {
  generic_name: "", brand_name: "", dosage_form: "Tablet", strength: "", pack_size: 10, hsn: "3004", gst_rate: 12,
  reorder_level: 10, schedule: "OTC", default_mrp: 0, is_active: true, therapeutic_class: "", allergy_class: "",
};
const SCHEDULES: Schedule[] = ["OTC", "H", "H1", "X", "NARCOTIC"];
const FORMS = ["Tablet", "Capsule", "Syrup", "Injection", "Ointment", "Drops", "Inhaler", "Infusion", "Powder"];
const GST = [0, 5, 12, 18, 28];

export default function DrugMaster() {
  const [tab, setTab] = useState<"items" | "vendors" | "stores">("items");
  return (
    <>
      <Tabs prefix="dm" value={tab} onChange={setTab} tabs={[["items", "Drug / Item master"], ["vendors", "Vendors"], ["stores", "Stores & locations"]]} />
      {tab === "items" && <Items />}
      {tab === "vendors" && <Vendors />}
      {tab === "stores" && <Stores />}
    </>
  );
}

function Items() {
  const { items, reload } = useRef_();
  const [f, setF] = useState<ItemIn>(blank);
  const [msg, setMsg] = useState<Msg>(null);
  const [q, setQ] = useState("");
  const set = <K extends keyof ItemIn>(k: K, v: ItemIn[K]) => setF((x) => ({ ...x, [k]: v }));
  const valid = f.generic_name.trim() && f.brand_name.trim();

  const save = async () => {
    try {
      const it = await api.createItem({ ...f, therapeutic_class: f.therapeutic_class || null, allergy_class: f.allergy_class || null });
      setMsg({ kind: "ok", text: `Item ${it.code} — ${it.brand_name} created` });
      setF(blank);
      await reload();
    } catch (e) { setMsg({ kind: "err", text: errText(e) }); }
  };
  const shown = items.filter((i) => !q || `${i.brand_name} ${i.generic_name} ${i.code}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <>
      <Card title="New drug / item">
        <div className="form-grid">
          <Field label="Generic name *"><input data-testid="item-generic" value={f.generic_name} onChange={(e) => set("generic_name", e.target.value)} /></Field>
          <Field label="Brand name *"><input data-testid="item-brand" value={f.brand_name} onChange={(e) => set("brand_name", e.target.value)} /></Field>
          <Field label="Dosage form"><select data-testid="item-form" value={f.dosage_form} onChange={(e) => set("dosage_form", e.target.value)}>{FORMS.map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label="Strength"><input data-testid="item-strength" value={f.strength} onChange={(e) => set("strength", e.target.value)} placeholder="500mg" /></Field>
          <Field label="Pack size"><input type="number" min={1} data-testid="item-pack" value={f.pack_size} onChange={(e) => set("pack_size", Number(e.target.value) || 1)} /></Field>
          <Field label="HSN"><input data-testid="item-hsn" value={f.hsn} onChange={(e) => set("hsn", e.target.value)} /></Field>
          <Field label="GST slab %"><select data-testid="item-gst" value={f.gst_rate} onChange={(e) => set("gst_rate", Number(e.target.value))}>{GST.map((g) => <option key={g} value={g}>{g}%</option>)}</select></Field>
          <Field label="Default MRP"><input type="number" min={0} step="0.01" data-testid="item-mrp" value={f.default_mrp} onChange={(e) => set("default_mrp", Number(e.target.value) || 0)} /></Field>
          <Field label="Reorder level"><input type="number" min={0} data-testid="item-reorder" value={f.reorder_level} onChange={(e) => set("reorder_level", Number(e.target.value) || 0)} /></Field>
          <Field label="Drug schedule"><select data-testid="item-schedule" value={f.schedule} onChange={(e) => set("schedule", e.target.value as Schedule)}>{SCHEDULES.map((s) => <option key={s}>{s}</option>)}</select></Field>
          <Field label="Therapeutic class"><input data-testid="item-class" value={f.therapeutic_class ?? ""} onChange={(e) => set("therapeutic_class", e.target.value)} /></Field>
          <Field label="Allergy class"><input data-testid="item-allergy" value={f.allergy_class ?? ""} onChange={(e) => set("allergy_class", e.target.value)} placeholder="e.g. penicillin" /></Field>
        </div>
        <Notice msg={msg} testid="item-msg" />
        <button className="primary" data-testid="item-save" disabled={!valid} onClick={save}>Save item</button>
      </Card>
      <Card title={`Catalogue (${shown.length})`} actions={<input data-testid="item-filter" placeholder="Filter…" value={q} onChange={(e) => setQ(e.target.value)} />}>
        <Table head={["Code", "Brand", "Generic", "Form", "Strength", "Pack", "HSN", "GST", "Reorder", "Schedule", "MRP"]} testid="item-table">
          {shown.map((i) => (
            <tr key={i.id} data-testid="item-row"><td>{i.code}</td><td>{i.brand_name}</td><td>{i.generic_name}</td><td>{i.dosage_form}</td><td>{i.strength}</td>
              <td className="num">{i.pack_size}</td><td>{i.hsn}</td><td className="num">{i.gst_rate}%</td><td className="num">{i.reorder_level}</td>
              <td><span className={i.schedule === "OTC" ? "pill" : "pill bad"}>{i.schedule}</span></td><td className="num">{i.default_mrp.toFixed(2)}</td></tr>
          ))}
        </Table>
      </Card>
    </>
  );
}

function Vendors() {
  const { vendors, reload } = useRef_();
  const [name, setName] = useState(""); const [gstin, setGstin] = useState(""); const [msg, setMsg] = useState<Msg>(null);
  const save = async () => {
    try { await api.createVendor({ name: name.trim(), gstin: gstin || undefined }); setName(""); setGstin(""); setMsg({ kind: "ok", text: "Vendor saved" }); await reload(); }
    catch (e) { setMsg({ kind: "err", text: errText(e) }); }
  };
  return (
    <Card title="Vendors / suppliers">
      <div className="row">
        <Field label="Name"><input data-testid="vendor-name" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="GSTIN"><input data-testid="vendor-gstin" value={gstin} onChange={(e) => setGstin(e.target.value)} /></Field>
        <button className="primary" data-testid="vendor-save" disabled={!name.trim()} onClick={save}>Add vendor</button>
      </div>
      <Notice msg={msg} testid="vendor-msg" />
      <Table head={["Name", "GSTIN"]} testid="vendor-table">{vendors.map((v) => <tr key={v.id}><td>{v.name}</td><td>{v.gstin}</td></tr>)}</Table>
    </Card>
  );
}

function Stores() {
  const { stores, reload } = useRef_();
  const [name, setName] = useState(""); const [type, setType] = useState<StoreType>("WARD"); const [loc, setLoc] = useState(""); const [msg, setMsg] = useState<Msg>(null);
  useEffect(() => setMsg(null), [type]);
  const save = async () => {
    try { await api.createStore({ name: name.trim(), store_type: type, location: loc || undefined }); setName(""); setLoc(""); setMsg({ kind: "ok", text: "Store saved" }); await reload(); }
    catch (e) { setMsg({ kind: "err", text: errText(e) }); }
  };
  return (
    <Card title="Stores & locations">
      <div className="row">
        <Field label="Name"><input data-testid="store-name" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Type"><select data-testid="store-type" value={type} onChange={(e) => setType(e.target.value as StoreType)}>
          <option value="MAIN">Main Store</option><option value="OP_COUNTER">OP Counter</option><option value="IP_PHARMACY">IP Pharmacy</option><option value="WARD">Ward / ICU sub-store</option></select></Field>
        <Field label="Rack / shelf / location"><input data-testid="store-location" value={loc} onChange={(e) => setLoc(e.target.value)} /></Field>
        <button className="primary" data-testid="store-save" disabled={!name.trim()} onClick={save}>Add store</button>
      </div>
      <Notice msg={msg} testid="store-msg" />
      <Table head={["Name", "Type", "Location"]} testid="store-table">{stores.map((s) => <tr key={s.id}><td>{s.name}</td><td>{s.store_type}</td><td>{s.location}</td></tr>)}</Table>
    </Card>
  );
}
