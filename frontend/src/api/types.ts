export type Schedule = "OTC" | "H" | "H1" | "X" | "NARCOTIC";
export type StoreType = "MAIN" | "OP_COUNTER" | "IP_PHARMACY" | "WARD";
export type PayMode = "CASH" | "CARD" | "UPI" | "CREDIT";

export interface ItemIn {
  code?: string | null;
  generic_name: string;
  brand_name: string;
  dosage_form: string;
  strength: string;
  pack_size: number;
  hsn: string;
  gst_rate: number;
  reorder_level: number;
  schedule: Schedule;
  therapeutic_class?: string | null;
  allergy_class?: string | null;
  default_mrp: number;
  is_active: boolean;
}
export interface Item extends ItemIn {
  id: number;
  code: string;
}
export interface ItemLookup extends Item {
  available: number;
  next_mrp: number | null;
}
export interface Vendor { id: number; name: string; gstin: string | null; phone: string | null; address: string | null; is_active: boolean }
export interface Store { id: number; name: string; store_type: StoreType; location: string | null; is_active: boolean }
export interface Patient { id: number; uhid: string; name: string; phone: string | null; gender: string | null; allergies: string[] }
export interface Admission { id: number; admission_no: string; patient_id: number; ward: string; bed: string | null; status: string; patient_name: string | null }

export interface BatchStock {
  batch_id: number; item_id: number; item_name: string; generic_name: string; batch_no: string; expiry_date: string;
  expired: boolean; days_to_expiry: number; store_id: number; store_name: string; quantity: number; mrp: number;
  landed_cost: number; rack: string | null;
}

export interface GRNLineIn {
  item_id: number; batch_no: string; mfg_date?: string | null; expiry_date: string; qty: number; free_qty: number;
  rate: number; mrp: number; discount_pct: number; gst_rate?: number | null;
}
export interface GRNIn {
  vendor_id: number; store_id: number; invoice_no: string; invoice_date?: string | null; freight: number;
  source: string; po_id?: number | null; lines: GRNLineIn[];
}
export interface GRN { id: number; grn_no: string; vendor_id: number; store_id: number; invoice_no: string; total_amount: number; source: string; created_at: string; lines: Array<GRNLineIn & { id: number; landed_cost: number; batch_id: number }> }
export interface ExtractedLine {
  item_name: string | null; item_id: number | null; match_score: number; batch_no: string | null; mfg_date: string | null;
  expiry_date: string | null; qty: number | null; free_qty: number; rate: number | null; mrp: number | null;
  gst_rate: number | null; discount_pct: number; warnings: string[];
}
export interface ExtractResult { source: string; filename: string; lines: ExtractedLine[] }
export interface PR { id: number; pr_no: string; status: string; store_id: number; lines: Array<{ item_id: number; qty: number }> }
export interface PO { id: number; po_no: string; status: string; vendor_id: number; store_id: number; lines: Array<{ item_id: number; qty: number; received_qty: number; rate: number }> }
export interface PurchaseReturn { id: number; debit_note_no: string; total_amount: number; vendor_id: number }

export interface SaleLine { id: number; item_id: number; batch_id: number; qty: number; returned_qty: number; mrp: number; discount_amount: number; net_amount: number; tax_amount: number; gst_rate: number }
export interface Sale {
  id: number; invoice_no: string; sale_type: string; store_id: number; customer_name: string | null; doctor_name: string | null;
  charge_to: string; subtotal: number; discount_total: number; taxable_amount: number; tax_total: number; round_off: number;
  net_amount: number; status: string; created_at: string; lines: SaleLine[]; payments: Array<{ mode: PayMode; amount: number }>;
}
export interface Warning { type: string; item_id: number; message: string }
export interface SaleResult { sale: Sale; warnings: Warning[] }
export interface SaleLineIn { item_id: number; qty: number; discount_pct: number; batch_id?: number | null }
export interface PaymentIn { mode: PayMode; amount: number; reference?: string | null }
export interface OPSaleIn {
  store_id: number; sale_type: "OP" | "OTC"; patient_id?: number | null; prescription_id?: number | null;
  customer_name?: string | null; doctor_name?: string | null; bill_discount_pct: number; bill_discount_amount: number;
  acknowledge_warnings: boolean; lines: SaleLineIn[]; payments: PaymentIn[];
}
export interface Rx { id: number; rx_no: string; patient_id: number; doctor_name: string; status: string; lines: Array<{ id: number; item_id: number; qty: number; dosage: string | null }> }
export interface Indent { id: number; indent_no: string; admission_id: number; status: string; requested_by: string | null; created_at: string; lines: Array<{ id: number; item_id: number; qty_requested: number; qty_issued: number }> }
export interface SaleReturnRes { id: number; return_no: string; total_refund: number; refund_mode: string }

export interface Dashboard {
  date: string;
  op: { bills: number; amount: number };
  ip: { bills: number; amount: number };
  pending_indents: number;
  payment_modes: Array<{ mode: PayMode; collected: number; refunded: number; net: number }>;
  low_stock: Array<{ code: string; brand: string; generic: string; reorder_level: number; on_hand: number }>;
  low_stock_count: number;
  near_expiry: Array<{ bucket: string; batches: number; quantity: number; value: number }>;
}
export interface Report { title: string; columns: Array<{ key: string; label: string }>; rows: Array<Record<string, string | number | null>> }

export interface ProfitItem {
  id: number;
  medicine_name: string;
  generic_name: string;
  dosage_form: string;
  batch_no: string;
  in_stock: number;
  cost_price: number;
  sale_price: number;
  margin_per_unit: number;
  margin_pct: number;
  units_sold: number;
  units_returned: number;
  profit: number;
  revenue: number;
}

export interface ProfitAnalysis {
  range_type: string;
  total_profit: number;
  total_revenue: number;
  profit_margin_pct: number;
  today_profit: number;
  avg_supplier_margin: number;
  medicine_count: number;
  top_performing: {
    name: string;
    profit: number;
    units_sold: number;
  };
  near_expiry_loss: number;
  items: ProfitItem[];
  trends: ProfitItem[];
}

export interface InsuranceClaim {
  id: number;
  claim_no: string;
  patient_id?: number | null;
  patient_name: string;
  admission_id?: number | null;
  payer_name: string;
  policy_no: string;
  approval_no?: string | null;
  bill_amount: number;
  claimed_amount: number;
  approved_amount: number;
  status: "Pre-Auth Approved" | "Submitted" | "Settled" | "Query Raised" | "Rejected";
  created_at: string;
}
