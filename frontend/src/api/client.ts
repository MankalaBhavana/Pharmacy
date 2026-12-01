import type {
  Admission, BatchStock, Dashboard, ExtractResult, GRN, GRNIn, Indent, Item, ItemIn, ItemLookup, OPSaleIn, Patient, PaymentIn,
  PO, PR, PurchaseReturn, Report, Rx, Sale, SaleLineIn, SaleResult, SaleReturnRes, Store, Vendor, PayMode, StoreType,
} from "./types";

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public body: Record<string, unknown>) {
    super(message);
  }
  get warnings(): Array<{ type: string; item_id: number; message: string }> {
    return (this.body.warnings as Array<{ type: string; item_id: number; message: string }>) ?? [];
  }
}

const BASE = "/api";

async function parseError(res: Response): Promise<ApiError> {
  let body: Record<string, unknown> = {};
  try {
    body = (await res.json()) as Record<string, unknown>;
  } catch { /* non-JSON error */ }
  let msg = typeof body.detail === "string" ? body.detail : "";
  if (Array.isArray(body.detail)) {
    msg = (body.detail as Array<{ loc?: unknown[]; msg: string }>).map((d) => `${(d.loc ?? []).slice(1).join(".")}: ${d.msg}`).join("; ");
  }
  return new ApiError(res.status, String(body.code ?? "error"), msg || `Request failed (${res.status})`, body);
}

async function request<T>(method: string, path: string, body?: unknown, form?: FormData): Promise<T> {
  const init: RequestInit = { method };
  if (form) init.body = form;
  else if (body !== undefined) {
    init.headers = { "Content-Type": "application/json" };
    init.body = JSON.stringify(body);
  }
  const res = await fetch(BASE + path, init);
  if (!res.ok) throw await parseError(res);
  return (await res.json()) as T;
}

const qs = (p: Record<string, string | number | boolean | null | undefined>): string => {
  const e = Object.entries(p).filter(([, v]) => v !== undefined && v !== null && v !== "");
  return e.length ? "?" + new URLSearchParams(e.map(([k, v]) => [k, String(v)])).toString() : "";
};

export const api = {
  dashboard: () => request<Dashboard>("GET", "/dashboard"),

  items: (q = "") => request<Item[]>("GET", "/items" + qs({ q })),
  createItem: (b: ItemIn) => request<Item>("POST", "/items", b),
  updateItem: (id: number, b: ItemIn) => request<Item>("PUT", `/items/${id}`, b),
  deleteItem: (id: number) => request<void>("DELETE", `/items/${id}`),
  lookup: (q: string, store_id?: number) => request<ItemLookup[]>("GET", "/items/lookup" + qs({ q, store_id })),
  alternates: (id: number, store_id?: number) => request<ItemLookup[]>("GET", `/items/${id}/alternates` + qs({ store_id })),

  vendors: () => request<Vendor[]>("GET", "/vendors"),
  createVendor: (b: { name: string; gstin?: string; phone?: string; address?: string }) => request<Vendor>("POST", "/vendors", b),
  updateVendor: (id: number, b: Partial<Vendor>) => request<Vendor>("PUT", `/vendors/${id}`, b),
  stores: () => request<Store[]>("GET", "/stores"),
  createStore: (b: { name: string; store_type: StoreType; location?: string }) => request<Store>("POST", "/stores", b),
  updateStore: (id: number, b: { name: string; store_type: StoreType; location?: string }) => request<Store>("PUT", `/stores/${id}`, b),
  deleteStore: (id: number) => request<void>("DELETE", `/stores/${id}`),

  patients: (q = "") => request<Patient[]>("GET", "/patients" + qs({ q })),
  createPatient: (b: { name: string; phone?: string; allergies: string[] }) => request<Patient>("POST", "/patients", b),
  admissions: () => request<Admission[]>("GET", "/admissions"),
  admit: (b: { patient_id: number; ward: string; bed?: string }) => request<Admission>("POST", "/admissions", b),
  prescriptions: (patient_id: number) => request<Rx[]>("GET", "/prescriptions" + qs({ patient_id })),

  stock: (p: { store_id?: number; q?: string; include_zero?: boolean }) => request<BatchStock[]>("GET", "/stock" + qs(p)),
  transfer: (b: { from_store_id: number; to_store_id: number; lines: Array<{ item_id: number; qty: number }> }) =>
    request<{ transfer_no: string }>("POST", "/transfers", b),
  adjust: (b: { batch_id: number; store_id: number; physical_qty: number; reason: string }) =>
    request<{ adjustment_no: string; delta: number }>("POST", "/adjustments", b),

  extractInvoice: (file: File) => {
    const f = new FormData();
    f.append("file", file);
    return request<ExtractResult>("POST", "/grn/extract", undefined, f);
  },
  createGRN: (b: GRNIn) => request<GRN>("POST", "/grn", b),
  grns: () => request<GRN[]>("GET", "/grn"),
  createPR: (b: { store_id: number; requested_by?: string | null; notes?: string | null; lines: Array<{ item_id: number; qty: number }> }) => request<PR>("POST", "/requisitions", b),
  prs: () => request<PR[]>("GET", "/requisitions"),
  createPO: (b: { vendor_id: number; store_id: number; pr_id?: number | null; lines: Array<{ item_id: number; qty: number; rate: number }> }) =>
    request<PO>("POST", "/purchase-orders", b),
  pos: () => request<PO[]>("GET", "/purchase-orders"),
  purchaseReturn: (b: { vendor_id: number; store_id: number; reason?: string; lines: Array<{ batch_id: number; qty: number }> }) =>
    request<PurchaseReturn>("POST", "/purchase-returns", b),

  opDispense: (b: OPSaleIn) => request<SaleResult>("POST", "/op/dispense", b),
  ipDispense: (b: { admission_id: number; store_id: number; charge_to: "IPD" | "PAID"; acknowledge_warnings: boolean; lines: SaleLineIn[]; payments: PaymentIn[] }) =>
    request<SaleResult>("POST", "/ip/dispense", b),
  indents: (status?: string) => request<Indent[]>("GET", "/indents" + qs({ status })),
  createIndent: (b: { admission_id: number; lines: Array<{ item_id: number; qty: number }> }) => request<Indent>("POST", "/indents", b),
  fulfil: (id: number, b: { store_id: number; charge_to: "IPD" | "PAID"; payments: PaymentIn[]; acknowledge_warnings: boolean }) =>
    request<{ sale: Sale; indent: Indent; warnings: Array<{ message: string }> }>("POST", `/indents/${id}/fulfil`, b),
  sales: (p: { invoice_no?: string; sale_type?: string; admission_id?: number }) => request<Sale[]>("GET", "/sales" + qs(p)),
  saleReturn: (kind: "op" | "ip", b: { sale_id: number; refund_mode: PayMode; reason?: string; lines: Array<{ sale_line_id: number; qty: number }> }) =>
    request<SaleReturnRes>("POST", `/${kind}/returns`, b),

  report: (name: string, p: Record<string, string | number | undefined>) => request<Report>("GET", `/reports/${name}` + qs(p)),
  profitAnalysis: (range_type = "mtd") => request<import("./types").ProfitAnalysis>("GET", "/profit-analysis" + qs({ range_type })),
  async downloadReport(name: string, format: "csv" | "pdf", p: Record<string, string | number | undefined>): Promise<void> {
    const res = await fetch(`${BASE}/reports/${name}` + qs({ ...p, format }));
    if (!res.ok) throw await parseError(res);
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = `${name}.${format}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  },
};
