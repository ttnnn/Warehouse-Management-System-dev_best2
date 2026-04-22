// ─── Master tables ────────────────────────────────────────

export interface LocationType {
  id: string;
  location_type_code: string;
  location_type_desc: string | null;
  remark: string | null;
  created_date: string;
  updated_date: string;
  created_by: string | null;
}

export interface LocationZone {
  id: string;
  location_zone_code: string;
  location_zone_desc: string | null;
  remark: string | null;
  created_date: string;
  updated_date: string;
  created_by: string | null;
}

export interface CartonPackaging {
  id: string;
  carton_size_code: string;
  carton_size_type: string | null;
  carton_per_layer: number;
  created_date: string;
  updated_date: string;
  created_by: string | null;
}

export interface ProductPackaging {
  id: string;
  material_code: string;
  carton_size_code: string | null;
}

export interface Location {
  id: string;
  location_code: string;
  location_type_code: string | null;
  location_zone_code: string | null;
  plant: string | null;
  sloc: string | null;
  row: string | null;
  column: string | null;
  bin: string | null;
  stack_layer: number;
  material_code_policy: string | null;
  status: "ACTIVE" | "INACTIVE" | "BLOCKED";
  created_date: string;
  updated_date: string;
  created_by: string | null;
}

export interface LocationDetail extends Location {
  location_type_desc: string | null;
  location_zone_desc: string | null;
  total_qty_carton: number;
  material_count: number;
}

export interface Role {
  role_code: string;
  role_name: string;
  description: string | null;
  can_putaway: boolean;
  can_pick: boolean;
  can_transfer: boolean;
  can_admin: boolean;
  can_manage_users: boolean;
}

export interface WarehouseUser {
  id: string;
  user_id: string;
  user_name: string | null;
  email: string | null;
  is_active: boolean;
  role_code: string;
  created_date: string;
  // joined from roles view
  role_name?: string;
  can_putaway?: boolean;
  can_pick?: boolean;
  can_transfer?: boolean;
  can_admin?: boolean;
  can_manage_users?: boolean;
}

export interface LocationRLS {
  id: string;
  user_id: string;
  plant: string | null;
  sloc: string | null;
  location_zone_code: string | null;
  can_putaway: boolean;
  can_pick: boolean;
  can_transfer: boolean;
  created_date: string;
  updated_date: string;
  created_by: string | null;
}

// ─── SAP / Receiving ─────────────────────────────────────

export interface GoodsReceipt {
  id: string;
  material_doc: string | null;
  year: string | null;
  year_material_doc: string | null;
  posting_date: string | null;
  posting_time: string | null;
  do_no: string | null;
  po_no: string | null;
  invoice_no: string | null;
  supplier_name: string | null;
  material_code: string | null;
  material_desc: string | null;
  batch_no: string | null;
  shelf_life: string | null;
  qty_unit: number | null;
  base_unit: string | null;
  plant: string | null;
  sloc: string | null;
  temperature: number | null;
  created_by: string | null;
  cleaned: boolean | null;
  received_time: string | null;
}

export interface GoodsReceiptInput {
  id: string;
  material_doc: string | null;
  posting_date: string | null;
  year: string | null;
  cleaned: boolean | null;
  received_time: string | null;
  partial: boolean | null;
  partial_unit: string | null;
  created_date: string;
  updated_date: string;
  created_by: string | null;
}

export interface CreateGoodsReceiptInputPayload {
  material_doc: string;
  posting_date: string;
  cleaned: boolean;
  received_time: string;
  partial?: boolean;
  partial_unit?: string;
  created_by?: string;
}

export interface InventoryPO {
  id: string;
  po_date: string | null;
  po_no: string | null;
  po_group: string | null;
  supplier_name: string | null;
  item_no: string | null;
  material_code: string | null;
  material_desc: string | null;
  brand: string | null;
  packsize: string | null;
  fda_category_code: string | null;
  fda_category_desc: string | null;
  qty_unit: number | null;
  qty_carton: number | null; // CEIL(MENGE * UOM.denominator / UOM.numerator)
  base_unit: string | null;
  batch_no: string | null;
  material_doc: string | null;
  gr_date: string | null;
  invoice_no: string | null;
  inv_date: string | null;
  delivery_date: string | null;
}

// ─── Inventory ────────────────────────────────────────────

export type MovementType = "Received" | "Transfer";
export type ValidationStatus = "PASS" | "WARN" | "BLOCK" | "PENDING";

export interface InventoryMovement {
  id: string;
  po_no: string | null; // เพิ่มเพื่อ link กับ Inventory_PO (Function-12 Receiving Check)
  material_code: string | null;
  batch_no: string | null;
  location_from: string | null;
  location_to: string | null;
  qty_carton: number | null;
  base_unit: string | null;
  partial: boolean | null;
  qty_partial: number | null;
  partial_unit: string | null;
  movement_type: string | null;
  status: boolean | null;
  created_date: string;
  updated_date: string;
  created_by: string | null;
}

export interface InventoryBalance {
  id: string;
  location_code: string | null;
  material_code: string | null;
  batch_no: string | null;
  qty_carton: number | null;
  base_unit: string | null;
  partial: boolean | null;
  qty_partial: number | null;
  partial_unit: string | null;
  created_date: string;
  updated_date: string;
  created_by: string | null;
}

export interface InventoryBalanceDetail extends InventoryBalance {
  location_zone_code: string | null;
  plant: string | null;
  sloc: string | null;
  carton_size_code: string | null;
  carton_size_type: string | null;
  carton_per_layer: number | null;
  qty_total_units: number | null;
  material_desc?: string | null;
  fda_category_desc?: string | null;
}

// ─── Validation Rule Engine ───────────────────────────────

export interface ValidationRule {
  id: string;
  rule_code: string;
  rule_name: string;
  description: string | null;
  params_schema: Record<string, unknown> | null;
  is_active: boolean;
  created_date: string;
  updated_date: string;
  created_by: string | null;
}

export interface LocationRule {
  id: string;
  location_code: string;
  rule_code: string;
  severity: "BLOCK" | "WARN";
  params: Record<string, unknown> | null;
  priority: number;
  apply_on: "PUT" | "PICK" | "ALL";
  is_active: boolean;
  created_date: string;
  updated_date: string;
  created_by: string | null;
}

export interface LocationRuleWithDef extends LocationRule {
  rule_name: string;
  description: string | null;
  params_schema: Record<string, unknown> | null;
}

export interface MoveValidationLog {
  id: string;
  movement_id: string | null;
  rule_code: string;
  location_code: string;
  result: "PASS" | "FAIL";
  severity: "BLOCK" | "WARN";
  fail_reason: string | null;
  params_used: Record<string, unknown> | null;
  checked_at: string;
  checked_by: string | null;
}

// ─── Validation Engine types ──────────────────────────────

export interface ValidationContext {
  material_code: string;
  batch_no?: string | null;
  qty_carton: number;
  qty_partial?: number;
  location_to: string;
  movement_type: "PUT" | "PICK";
  /** drug type of the material — loaded externally */
  drug_type?: string;
  /** shelf life date string YYYY-MM-DD */
  shelf_life?: string | null;
  /** auto-enriched by validateMove() */
  fda_category_code?: string | null;
  /** auto-enriched by validateMove() */
  location_zone_code?: string | null;
  /** auto-enriched by validateMove() - location fields */
  location_type_code?: string | null;
  plant?: string | null;
  sloc?: string | null;
  row_no?: string | null;
  column_no?: string | null;
  bin_no?: string | null;
  stack_layer?: number | null;
  material_code_policy?: string | null;
  status?: string | null;
  /** auto-enriched by validateMove() - product fields from Master_Product */
  material_desc?: string | null;
  fda_category_desc?: string | null;
  brand?: string | null;
  brand_code?: string | null;
  material_group?: string | null;
  material_group_desc?: string | null;
  material_gather_pack?: string | null;
  base_unit?: string | null;
  sales_unit?: string | null;
  combine_brand?: string | null;
}

export interface RuleCheckResult {
  rule_code: string;
  result: "PASS" | "FAIL";
  severity: "BLOCK" | "WARN";
  fail_reason: string | null;
  params_used: Record<string, unknown>;
}

export interface ValidateMoveResult {
  overall: ValidationStatus;
  results: RuleCheckResult[];
  blocked: boolean;
}

// ─── Custom Condition Rules ───────────────────────────────

export type ConditionField =
  | "material_code"
  | "fda_category_code"
  | "brand"            | "brand_code"
  | "material_group"   | "material_group_desc"
  | "material_gather_pack"
  | "combine_brand"
  ;
export type ConditionOp    = "in" | "not_in" | "eq" | "not_eq";

export const CONDITION_FIELDS: { value: ConditionField; label: string }[] = [
  // ─── รหัสสินค้า ───────────────────────────────────────────
  // { value: "material_code",        label: "รหัสสินค้า (material_code)" },
  // ─── FDA ──────────────────────────────────────────────────
  { value: "fda_category_code",    label: "FDA Category" },
  // ─── แบรนด์ ───────────────────────────────────────────────
  { value: "brand_code",           label: "รหัสแบรนด์" },
  { value: "brand",                label: "แบรนด์" },
  { value: "combine_brand",        label: "แบรนด์รวม" },
  // ─── กลุ่มสินค้า ──────────────────────────────────────────
  { value: "material_group",       label: "กลุ่มสินค้า" },
  { value: "material_group_desc",  label: "คำอธิบายกลุ่มสินค้า" },
  { value: "material_gather_pack", label: "ประเภทการรวมแพ็ค" },
];

export const CONDITION_OPS: { value: ConditionOp; label: string }[] = [
  { value: "in",     label: "อยู่ใน" },
  { value: "not_in", label: "ไม่อยู่ใน" },
  // { value: "eq",     label: "เท่ากับ (equals)" },
  // { value: "not_eq", label: "ไม่เท่ากับ (not equals)" },
];

export const FDA_CATEGORY_OPTIONS = [
  { value: "GENERAL",    label: "GENERAL — ยาทั่วไป" },
  { value: "DANGER",     label: "DANGER — ยาอันตราย" },
  { value: "CONTROLLED", label: "CONTROLLED — ยาควบคุม" },
  { value: "PSYCHO",     label: "PSYCHO — วัตถุออกฤทธิ์" },
];

export interface ConditionDef {
  field:  ConditionField;
  op:     ConditionOp;
  values: string[];
  label?: string;
  logic?: "AND" | "OR"; // legacy per-row connector
}

// ─── Nested condition tree ────────────────────────────────

export interface ConditionItem {
  type:      "condition";
  field:     ConditionField;
  op:        ConditionOp;
  values:    string[];
  connector?: "AND" | "OR"; // connector before this node in parent group (undefined = use group default)
}

export interface ConditionGroup {
  type:      "group";
  logic:     "AND" | "OR"; // default connector between children
  items:     ConditionNode[];
  connector?: "AND" | "OR"; // connector before this group in parent group
}

export type ConditionNode = ConditionItem | ConditionGroup;

export interface RuleConditions {
  logic:      "AND" | "OR";
  conditions: ConditionDef[];
}

export interface CreateCustomRulePayload {
  rule_name:    string;
  description?: string;
  root: ConditionGroup; // new nested format
}

// ─── API payloads ─────────────────────────────────────────

export interface CreateLocationPayload {
  location_code: string;
  location_type_code?: string;
  location_zone_code?: string;
  plant?: string;
  sloc?: string;
  row?: string;
  column?: string;
  bin?: string;
  stack_layer?: number;
  material_code_policy?: string;
}

export interface CreateMovementPayload {
  material_code: string;
  batch_no?: string;
  location_from?: string;
  location_to: string;
  qty_carton: number;
  partial?: boolean;
  qty_partial?: number;
  partial_unit?: string;
  movement_type: MovementType;
  created_by?: string;
  material_doc?: string;
  po_no?: string;
  base_unit_code?: string;
  year?: string;
}

export interface CreateGoodsReceiptPayload {
  material_doc?: string;
  year?: string;
  year_material_doc?: string;
  posting_date?: string;
  posting_time?: string;
  do_no?: string;
  po_no?: string;
  invoice_no?: string;
  supplier_name?: string;
  material_code?: string;
  material_desc?: string;
  batch_no?: string;
  shelf_life?: string;
  qty_unit?: number;
  base_unit?: string;
  plant?: string;
  sloc?: string;
  temperature?: number;
  created_by?: string;
  cleaned?: boolean;
  received_time?: string;
}

export interface AssignRulePayload {
  location_code: string;
  rule_code: string;
  severity: "BLOCK" | "WARN";
  params?: Record<string, unknown>;
  priority?: number;
  apply_on?: "PUT" | "PICK" | "ALL";
}

export interface ApiResponse<T> {
  data: T | null;
  error: string | null;
}
