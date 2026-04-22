import { getSupabase } from "./supabase";
import type {
  ApiResponse,
  LocationDetail,
  InventoryBalanceDetail,
  InventoryMovement,
  GoodsReceipt,
  InventoryPO,
  ValidationRule,
  LocationRule,
  LocationRuleWithDef,
  MoveValidationLog,
  CreateLocationPayload,
  CreateMovementPayload,
  CreateGoodsReceiptPayload,
  AssignRulePayload,
  CreateCustomRulePayload,
} from "@/types";
import { validateMove, saveValidationLog } from "@/validators/moveValidator";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sl = () => (getSupabase() as any).schema("storage_location");

// ─── Location helpers ─────────────────────────────────────

/** Fetch type + zone lookup maps (reused in multiple fns) */
async function fetchTypesAndZones() {
  const [{ data: types }, { data: zones }] = await Promise.all([
    sl().from("Master_Location_Type").select("id, location_type_code, location_type_desc"),
    sl().from("Master_Location_Zone").select("id, location_zone_code, location_zone_desc"),
  ]);
  const typeById  = new Map((types  ?? []).map((t: { id: string; location_type_code: string; location_type_desc: string }) => [t.id, t]));
  const zoneById  = new Map((zones  ?? []).map((z: { id: string; location_zone_code: string; location_zone_desc: string }) => [z.id, z]));
  const typeByCode = new Map((types ?? []).map((t: { id: string; location_type_code: string }) => [t.location_type_code, t.id]));
  const zoneByCode = new Map((zones ?? []).map((z: { id: string; location_zone_code: string }) => [z.location_zone_code, z.id]));
  return { typeById, zoneById, typeByCode, zoneByCode };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapLocRow(l: Record<string, any>, type: any, zone: any, bal?: { qty: number; mats: Set<string> }): LocationDetail {
  return {
    id:                   l.id,
    location_code:        l.location_code,
    location_type_code:   type?.location_type_code  ?? null,
    location_zone_code:   zone?.location_zone_code  ?? null,
    plant:                l.plant,
    sloc:                 l.sloc,
    row:                  l.row_no    ?? null,
    column:               l.column_no ?? null,
    bin:                  l.bin_no    ?? null,
    stack_layer:          l.stack_layer,
    material_code_policy: l.material_code_policy,
    status:               l.status,
    created_date:         l.created_date,
    updated_date:         l.updated_date,
    created_by:           l.created_by,
    location_type_desc:   type?.location_type_desc  ?? null,
    location_zone_desc:   zone?.location_zone_desc  ?? null,
    total_qty_carton:     bal?.qty       ?? 0,
    material_count:       bal?.mats.size ?? 0,
  } as LocationDetail;
}

// ─── Locations ────────────────────────────────────────────

export async function getLocations(): Promise<LocationDetail[]> {
  const [{ data: locs, error }, { typeById, zoneById }, { data: balances }] = await Promise.all([
    sl().from("Master_Location").select("*").order("location_code"),
    fetchTypesAndZones(),
    sl().from("Inventory_Balance").select("location_code, qty_carton, material_code"),
  ]);
  if (error) throw new Error(error.message);

  // Aggregate balance per location
  const balByLoc = new Map<string, { qty: number; mats: Set<string> }>();
  for (const b of balances ?? []) {
    const loc = b.location_code ?? "";
    if (!balByLoc.has(loc)) balByLoc.set(loc, { qty: 0, mats: new Set() });
    const e = balByLoc.get(loc)!;
    e.qty += b.qty_carton ?? 0;
    if (b.material_code) e.mats.add(b.material_code);
  }

  return (locs ?? []).map((l: Record<string, unknown>) =>
    mapLocRow(l, typeById.get(l.location_type_id as string), zoneById.get(l.location_zone_id as string), balByLoc.get(l.location_code as string))
  );
}

export async function getLocation(code: string): Promise<LocationDetail | null> {
  const [{ data: loc }, { typeById, zoneById }, { data: balances }] = await Promise.all([
    sl().from("Master_Location").select("*").eq("location_code", code).maybeSingle(),
    fetchTypesAndZones(),
    sl().from("Inventory_Balance").select("qty_carton, material_code").eq("location_code", code),
  ]);
  if (!loc) return null;

  const bal = {
    qty:  (balances ?? []).reduce((s: number, b: { qty_carton: number | null }) => s + (b.qty_carton ?? 0), 0),
    mats: new Set<string>((balances ?? []).map((b: { material_code: string | null }) => b.material_code ?? "")),
  };
  return mapLocRow(loc, typeById.get(loc.location_type_id), zoneById.get(loc.location_zone_id), bal);
}

export async function createLocation(
  payload: CreateLocationPayload
): Promise<ApiResponse<LocationDetail>> {
  const { typeByCode, zoneByCode } = await fetchTypesAndZones();
  const { data, error } = await sl()
    .from("Master_Location")
    .insert({
      location_code:        payload.location_code,
      location_type_id:     typeByCode.get(payload.location_type_code) ?? null,
      location_zone_id:     zoneByCode.get(payload.location_zone_code) ?? null,
      plant:                payload.plant,
      sloc:                 payload.sloc,
      row_no:               payload.row,
      column_no:            payload.column,
      bin_no:               payload.bin,
      stack_layer:          payload.stack_layer,
      status:               "Active",
    })
    .select()
    .single();
  if (error) return { data: null, error: error.message };
  const detail = await getLocation((data as { location_code: string }).location_code);
  return { data: detail, error: null };
}

export async function updateLocation(
  code: string,
  payload: Partial<CreateLocationPayload & { status: string }>
): Promise<ApiResponse<LocationDetail>> {
  const { typeByCode, zoneByCode } = await fetchTypesAndZones();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const dbPayload: Record<string, any> = {};
  if (payload.location_type_code !== undefined) dbPayload.location_type_id = typeByCode.get(payload.location_type_code) ?? null;
  if (payload.location_zone_code !== undefined) dbPayload.location_zone_id = zoneByCode.get(payload.location_zone_code) ?? null;
  if (payload.plant  !== undefined) dbPayload.plant       = payload.plant;
  if (payload.sloc   !== undefined) dbPayload.sloc        = payload.sloc;
  if (payload.row    !== undefined) dbPayload.row_no      = payload.row;
  if (payload.column !== undefined) dbPayload.column_no   = payload.column;
  if (payload.bin    !== undefined) dbPayload.bin_no      = payload.bin;
  if (payload.stack_layer !== undefined) dbPayload.stack_layer = payload.stack_layer;
  if (payload.status !== undefined) dbPayload.status      = payload.status;

  const { error } = await sl()
    .from("Master_Location")
    .update(dbPayload)
    .eq("location_code", code);
  if (error) return { data: null, error: error.message };
  const detail = await getLocation(code);
  return { data: detail, error: null };
}

// ─── Location Types & Zones ───────────────────────────────

export async function getLocationTypes() {
  const { data } = await sl().from("Master_Location_Type").select("*").order("location_type_code");
  return data ?? [];
}

export async function getLocationZones() {
  const { data } = await sl().from("Master_Location_Zone").select("*").order("location_zone_code");
  return data ?? [];
}

// ─── Inventory Balance ────────────────────────────────────

export async function getBalanceByLocation(
  locationCode: string
): Promise<InventoryBalanceDetail[]> {
  const { data, error } = await sl()
    .from("v_inventory_balance_detail")
    .select("*")
    .eq("location_code", locationCode)
    .gt("qty_carton", 0)
    .order("material_code");
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function getAllBalance(): Promise<InventoryBalanceDetail[]> {
  const sb = sl();
  const { data, error } = await sb
    .from("v_inventory_balance_detail")
    .select("*")
    .order("location_code");
  if (error) throw new Error(error.message);
  const rows: InventoryBalanceDetail[] = data ?? [];

  // enrich material_desc จาก Master_Product (public schema)
  const codes = Array.from(new Set(rows.map(r => r.material_code).filter(Boolean))) as string[];
  if (codes.length === 0) return rows;

  const { data: products } = await getSupabase()
    .from("Master_Product")
    .select("material_code, material_desc, fda_category_desc")
    .in("material_code", codes);

  const descMap = new Map<string, { material_desc: string | null; fda_category_desc: string | null }>();
  for (const p of (products ?? []) as Array<{ material_code: string; material_desc: string | null; fda_category_desc: string | null }>) {
    descMap.set(p.material_code, { material_desc: p.material_desc, fda_category_desc: p.fda_category_desc });
  }

  return rows.map(r => ({
    ...r,
    material_desc:     r.material_code ? (descMap.get(r.material_code)?.material_desc ?? null) : null,
    fda_category_desc: r.material_code ? (descMap.get(r.material_code)?.fda_category_desc ?? null) : null,
  }));
}

// ─── Inventory Movement + Validation ─────────────────────

export async function createMovement(
  payload: CreateMovementPayload
): Promise<ApiResponse<InventoryMovement & { validation_logs?: import("@/types").RuleCheckResult[] }>> {
  // 1. Run validation
  const ctx = {
    material_code: payload.material_code,
    batch_no:      payload.batch_no,
    qty_carton:    payload.qty_carton,
    qty_partial:   payload.qty_partial,
    location_to:   payload.location_to,
    movement_type: payload.movement_type === "Received" ? "PUT" : "PICK",
  } as import("@/types").ValidationContext;

  const valResult = await validateMove(ctx);

  if (valResult.blocked) {
    const blockReasons = valResult.results
      .filter(r => r.result === "FAIL" && r.severity === "BLOCK")
      .map(r => r.fail_reason)
      .join("; ");
    return { data: null, error: `BLOCKED: ${blockReasons}` };
  }

  // 2. Insert movement
  const { data, error } = await sl()
    .from("Inventory_Movement")
    .insert({
      ...payload,
      status: !valResult.blocked,
    })
    .select()
    .single();

  if (error) return { data: null, error: error.message };

  // 3. Save validation log
  if (data && valResult.results.length > 0) {
    await saveValidationLog(data.id, payload.location_to, valResult.results, payload.created_by);
  }

  // 4. Upsert inventory_balance
  if (data) {
    await upsertBalance(
      payload.location_to,
      payload.material_code,
      payload.batch_no ?? null,
      payload.qty_carton,
      payload.qty_partial ?? 0,
      payload.partial_unit  ?? null,
      payload.base_unit_code ?? null,
    );
    // For Transfer: decrease balance at source location
    if (payload.movement_type === "Transfer" && payload.location_from) {
      await decreaseBalance(
        payload.location_from,
        payload.material_code,
        payload.batch_no ?? null,
        payload.qty_carton,
        payload.qty_partial ?? 0
      );
    }
  }

  return {
    data: { ...(data as InventoryMovement), validation_logs: valResult.results },
    error: null,
  };
}

async function decreaseBalance(
  locationCode: string,
  materialCode: string,
  batchNo: string | null,
  qtyCarton: number,
  qtyPartial: number
) {
  let q = sl()
    .from("Inventory_Balance")
    .select("id, qty_carton, qty_partial")
    .eq("location_code", locationCode)
    .eq("material_code", materialCode);
  if (batchNo) q = q.eq("batch_no", batchNo);
  else q = q.is("batch_no", null);

  const { data: existing } = await q.maybeSingle();
  if (!existing) return;

  const newQty     = Math.max(0, existing.qty_carton - qtyCarton);
  const newPartial = Math.max(0, (existing.qty_partial ?? 0) - qtyPartial);

  if (newQty === 0 && newPartial === 0) {
    await sl().from("Inventory_Balance").delete().eq("id", existing.id);
  } else {
    await sl()
      .from("Inventory_Balance")
      .update({ qty_carton: newQty, qty_partial: newPartial, partial: newPartial > 0, updated_date: new Date().toISOString() })
      .eq("id", existing.id);
  }
}

async function upsertBalance(
  locationCode: string,
  materialCode: string,
  batchNo: string | null,
  qtyCarton: number,
  qtyPartial: number,
  partialUnit: string | null = null,
  baseUnitCode: string | null = null,
) {
  // Try to find existing
  let query = sl()
    .from("Inventory_Balance")
    .select("id, qty_carton, qty_partial")
    .eq("location_code", locationCode)
    .eq("material_code", materialCode);

  if (batchNo) query = query.eq("batch_no", batchNo);
  else query = query.is("batch_no", null);

  const { data: existing } = await query.maybeSingle();

  if (existing) {
    await sl()
      .from("Inventory_Balance")
      .update({
        qty_carton:     existing.qty_carton + qtyCarton,
        qty_partial:    (existing.qty_partial ?? 0) + qtyPartial,
        partial:        (existing.qty_partial ?? 0) + qtyPartial > 0,
        ...(partialUnit  && { partial_unit:   partialUnit }),
        ...(baseUnitCode && { base_unit: baseUnitCode }),
        updated_date:   new Date().toISOString(),
      })
      .eq("id", existing.id);
  } else {
    await sl().from("Inventory_Balance").insert({
      location_code:  locationCode,
      material_code:  materialCode,
      batch_no:       batchNo,
      qty_carton:     qtyCarton,
      qty_partial:    qtyPartial,
      partial:        qtyPartial > 0,
      partial_unit:   partialUnit,
      base_unit:      baseUnitCode,
    });
  }
}

export async function getMovement(id: string): Promise<InventoryMovement | null> {
  const { data, error } = await sl()
    .from("Inventory_Movement")
    .select("*")
    .eq("id", id)
    .single();
  if (error) return null;
  return data as InventoryMovement;
}

export async function getValidationLogsByMovement(movementId: string): Promise<MoveValidationLog[]> {
  const { data, error } = await sl()
    .from("move_validation_log")
    .select("*")
    .eq("movement_id", movementId)
    .order("checked_at");
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function getMovementsByMaterial(
  materialCode: string,
  batchNo?: string | null
): Promise<InventoryMovement[]> {
  let q = sl()
    .from("Inventory_Movement")
    .select("*")
    .eq("material_code", materialCode)
    .order("created_date", { ascending: false });
  if (batchNo) q = q.eq("batch_no", batchNo);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function getMovements(limit = 100): Promise<InventoryMovement[]> {
  const { data, error } = await sl()
    .from("Inventory_Movement")
    .select("*")
    .order("created_date", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function getMovementsByLocation(locationCode: string): Promise<InventoryMovement[]> {
  const { data, error } = await sl()
    .from("Inventory_Movement")
    .select("*")
    .or(`location_from.eq.${locationCode},location_to.eq.${locationCode}`)
    .order("created_date", { ascending: false });
  if (error) throw new Error(error.message);
  return data ?? [];
}

// ─── Goods Receipt / Receiving ────────────────────────────

export async function getGoodsReceiptById(id: string): Promise<GoodsReceipt | null> {
  const { data, error } = await sl()
    .from("Goods_Receipt")
    .select("*")
    .eq("id", id)
    .single();
  if (error) return null;
  return data as GoodsReceipt;
}

export async function getGoodsReceiptsByMaterial(
  materialCode: string,
  batchNo?: string | null
): Promise<GoodsReceipt[]> {
  let q = sl()
    .from("Goods_Receipt")
    .select("*")
    .eq("material_code", materialCode)
    .order("posting_date", { ascending: false });
  if (batchNo) q = q.eq("batch_no", batchNo);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function getGoodsReceipts(limit = 50): Promise<GoodsReceipt[]> {
  const { data, error } = await sl()
    .from("Goods_Receipt")
    .select("*")
    .order("posting_date", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return data ?? [];
}

/** โปรแกรม Putaway ตรงแบบ Transaction - ไม่เทียบ GR */
export async function getPutawayTransactions(limit = 100): Promise<InventoryMovement[]> {
  const { data, error } = await sl()
    .from("Inventory_Movement")
    .select("*")
    .eq("movement_type", "Received")
    .order("created_date", { ascending: false })
    .limit(limit);

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function createGoodsReceipt(payload: CreateGoodsReceiptPayload): Promise<ApiResponse<GoodsReceipt>> {
  const { data, error } = await sl()
    .from("Goods_Receipt")
    .insert(payload)
    .select()
    .single();
  return { data, error: error?.message ?? null };
}

// ─── Inventory PO ─────────────────────────────────────────

export async function getPOsByPoNo(poNo: string): Promise<InventoryPO[]> {
  const { data, error } = await sl()
    .from("Inventory_PO")
    .select("*")
    .eq("po_no", poNo)
    .not("po_group", "in", "(404,405)")
    .order("material_code");
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function getPOsByMaterial(
  materialCode: string,
  batchNo?: string | null
): Promise<InventoryPO[]> {
  let q = sl()
    .from("Inventory_PO")
    .select("*")
    .eq("material_code", materialCode)
    .not("po_group", "in", "(404,405)")
    .order("po_date", { ascending: false });
  if (batchNo) q = q.eq("batch_no", batchNo);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function getInventoryPOs(limit = 100): Promise<InventoryPO[]> {
  const { data, error } = await sl()
    .from("Inventory_PO")
    .select("*")
    .not("po_group", "in", "(404,405)")
    .order("po_date", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return data ?? [];
}

// ─── Receiving Check (Function-12) ────────────────────────

export type ReceivingStatus = "Not Received" | "Incomplete" | "Complete" | "Over Received";

export interface ReceivingCheckRow {
  material_code: string;
  material_desc: string | null;
  qty_carton: number;       // จาก Inventory_PO
  received_carton: number;  // SUM จาก Inventory_Movement WHERE movement_type = 'Received'
  carton_diff: number;      // qty_carton - received_carton
  receiving_status: ReceivingStatus;
}

export async function getReceivingCheck(poNo: string): Promise<ReceivingCheckRow[]> {
  const [{ data: poLines, error: poErr }, { data: movements, error: movErr }] = await Promise.all([
    sl()
      .from("Inventory_PO")
      .select("material_code, material_desc, qty_carton")
      .eq("po_no", poNo),
    sl()
      .from("Inventory_Movement")
      .select("material_code, qty_carton")
      .eq("po_no", poNo)
      .eq("movement_type", "Received"),
  ]);
  if (poErr) throw new Error(poErr.message);
  if (movErr) throw new Error(movErr.message);

  // Aggregate received per material
  const receivedMap = new Map<string, number>();
  for (const m of movements ?? []) {
    const code = m.material_code ?? "";
    receivedMap.set(code, (receivedMap.get(code) ?? 0) + (m.qty_carton ?? 0));
  }

  // Deduplicate PO lines by material_code (take first desc, sum qty_carton)
  const poMap = new Map<string, { material_desc: string | null; qty_carton: number }>();
  for (const p of poLines ?? []) {
    const code = p.material_code ?? "";
    const existing = poMap.get(code);
    if (existing) {
      existing.qty_carton += p.qty_carton ?? 0;
    } else {
      poMap.set(code, { material_desc: p.material_desc ?? null, qty_carton: p.qty_carton ?? 0 });
    }
  }

  return Array.from(poMap.entries()).map(([material_code, po]) => {
    const received_carton = receivedMap.get(material_code) ?? 0;
    const carton_diff = po.qty_carton - received_carton;
    let receiving_status: ReceivingStatus;
    if (received_carton === 0)   receiving_status = "Not Received";
    else if (carton_diff < 0)    receiving_status = "Over Received";
    else if (carton_diff === 0)  receiving_status = "Complete";
    else                         receiving_status = "Incomplete";
    return { material_code, material_desc: po.material_desc, qty_carton: po.qty_carton, received_carton, carton_diff, receiving_status };
  }).sort((a, b) => a.material_code.localeCompare(b.material_code));
}

/** ตรวจสอบว่า qty ที่จะรับเข้าเกิน PO ไหม (map by po_no + material_code + batch_no) */
export async function checkOverReceive(
  poNo: string,
  materialCode: string,
  batchNo: string,
  qtyToAdd: number
): Promise<{ qty_po: number; received: number; remaining: number; isOver: boolean } | null> {
  const [{ data: poLines }, { data: movements }] = await Promise.all([
    sl().from("Inventory_PO").select("qty_carton").eq("po_no", poNo).eq("material_code", materialCode).eq("batch_no", batchNo),
    sl().from("Inventory_Movement").select("qty_carton").eq("po_no", poNo).eq("material_code", materialCode).eq("batch_no", batchNo).eq("movement_type", "Received"),
  ]);
  if (!poLines || poLines.length === 0) return null;
  const qty_po    = (poLines as { qty_carton: number }[]).reduce((s, r) => s + (r.qty_carton ?? 0), 0);
  const received  = (movements as { qty_carton: number }[] ?? []).reduce((s, r) => s + (r.qty_carton ?? 0), 0);
  const remaining = qty_po - received;
  return { qty_po, received, remaining, isOver: qtyToAdd > remaining };
}

// ─── Validation Rules ─────────────────────────────────────

export async function getValidationRules(): Promise<ValidationRule[]> {
  const { data, error } = await sl()
    .from("Master_Validation_Rule")
    .select("*")
    .eq("is_active", true)
    .order("rule_code");
  if (error) throw new Error(error.message);
  return data ?? [];
}

/** Returns ALL rules (active + inactive) — for admin view */
export async function getAllValidationRules(): Promise<ValidationRule[]> {
  const { data, error } = await sl()
    .from("Master_Validation_Rule")
    .select("*")
    .order("rule_code");
  if (error) throw new Error(error.message);
  return data ?? [];
}

/** Build params_schema object from conditions array */

/** Create a custom condition rule (rule_code = COND_{timestamp}) */
export async function createCustomRule(
  payload: CreateCustomRulePayload
): Promise<ApiResponse<ValidationRule>> {
  const ruleCode = `COND_${Date.now()}`;
  const { data, error } = await sl()
    .from("Master_Validation_Rule")
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .insert({
      rule_code:     ruleCode,
      rule_name:     payload.rule_name,
      description:   payload.description ?? null,
      params_schema: payload.root,
      is_active:     true,
    } as any)
    .select()
    .single();
  return { data: data as ValidationRule, error: error?.message ?? null };
}

/** Create a COND_* rule AND immediately assign it to a specific location */
export async function createAndAssignConditionRule(
  locationCode: string,
  payload: CreateCustomRulePayload & {
    severity?: "BLOCK" | "WARN";
    apply_on?: "PUT" | "PICK" | "ALL";
    priority?: number;
  }
): Promise<ApiResponse<LocationRule>> {
  const ruleCode = `COND_${Date.now()}`;
  const paramsSchema = payload.root;

  // 1. Create the rule definition
  const { error: ruleError } = await sl()
    .from("Master_Validation_Rule")
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .insert({
      rule_code:     ruleCode,
      rule_name:     payload.rule_name,
      description:   payload.description ?? null,
      params_schema: paramsSchema,
      is_active:     true,
    } as any);
  if (ruleError) return { data: null, error: ruleError.message };

  // 2. Assign it to the location
  const { data, error } = await sl()
    .from("Master_Location_Rule")
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .insert({
      location_code: locationCode,
      rule_code:     ruleCode,
      severity:      payload.severity ?? "BLOCK",
      apply_on:      payload.apply_on ?? "ALL",
      priority:      payload.priority ?? 10,
      params:        paramsSchema,
      is_active:     true,
    } as any)
    .select()
    .single();
  return { data: data as LocationRule, error: error?.message ?? null };
}

/** Update name / description / conditions of a custom rule */
export async function updateCustomRule(
  ruleCode: string,
  payload: { rule_name: string; description?: string; root: import("@/types").ConditionGroup }
): Promise<ApiResponse<null>> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await sl()
    .from("Master_Validation_Rule")
    .update({
      rule_name:     payload.rule_name,
      description:   payload.description ?? null,
      params_schema: payload.root,
    } as any)
    .eq("rule_code", ruleCode);
  return { data: null, error: error?.message ?? null };
}

/** Delete a custom COND_* rule and its location assignments */
export async function deleteCustomRule(
  ruleCode: string
): Promise<ApiResponse<null>> {
  // Remove location assignments first
  await sl().from("Master_Location_Rule").delete().eq("rule_code", ruleCode);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await sl()
    .from("Master_Validation_Rule")
    .delete()
    .eq("rule_code", ruleCode);
  return { data: null, error: error?.message ?? null };
}

export async function toggleValidationRule(
  ruleCode: string,
  isActive: boolean
): Promise<ApiResponse<null>> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await sl()
    .from("Master_Validation_Rule")
    .update({ is_active: isActive } as any)
    .eq("rule_code", ruleCode);
  return { data: null, error: error?.message ?? null };
}

export async function getLocationRules(
  locationCode: string
): Promise<LocationRuleWithDef[]> {
  const { data, error } = await sl()
    .from("Master_Location_Rule")
    .select(`
      *,
      Master_Validation_Rule(rule_name, description, params_schema)
    `)
    .eq("location_code", locationCode)
    .order("priority");
  if (error) throw new Error(error.message);
  return (data ?? []).map((r: Record<string, unknown>) => ({
    ...(r as unknown as LocationRule),
    rule_name:    (r.Master_Validation_Rule as Record<string, unknown>)?.rule_name ?? r.rule_code,
    description:  (r.Master_Validation_Rule as Record<string, unknown>)?.description ?? null,
    params_schema:(r.Master_Validation_Rule as Record<string, unknown>)?.params_schema ?? null,
  }));
}

export async function assignRule(
  payload: AssignRulePayload
): Promise<ApiResponse<LocationRule>> {
  const { data, error } = await sl()
    .from("Master_Location_Rule")
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .upsert({
      location_code: payload.location_code,
      rule_code:     payload.rule_code,
      severity:      payload.severity,
      params:        payload.params ?? null,
      priority:      payload.priority ?? 1,
      apply_on:      payload.apply_on ?? "ALL",
      is_active:     true,
    } as any, { onConflict: "location_code,rule_code" })
    .select()
    .single();
  return { data, error: error?.message ?? null };
}

export async function removeRule(
  locationCode: string,
  ruleCode: string
): Promise<ApiResponse<null>> {
  const { error } = await sl()
    .from("Master_Location_Rule")
    .update({ is_active: false })
    .eq("location_code", locationCode)
    .eq("rule_code", ruleCode);
  return { data: null, error: error?.message ?? null };
}

// ─── Plant / Storage Location ─────────────────────────────

export interface PlantSloc {
  plant: string;
  sloc: string;
  sloc_desc: string | null;
}

/** ดึง PLANT ที่ไม่ซ้ำจาก Master_Location + Inventory_Snapshot */
export async function getDistinctPlants(): Promise<Array<{ plant_code: string; plant: string }>> {
  const sb = getSupabase();
  const { data, error } = await (sb as any)
    .from("Master_Storage_Location")
    .select("plant_code, plant")
    .in("company_code", ["3000", "4000"])
    .not("plant_code", "is", null);

  if (error) throw new Error(error.message);

  const seen = new Set<string>();
  const result: Array<{ plant_code: string; plant: string }> = [];
  for (const d of (data ?? []) as Array<{ plant_code: string; plant: string | null }>) {
    if (d.plant_code && !seen.has(d.plant_code)) {
      seen.add(d.plant_code);
      result.push({ plant_code: d.plant_code, plant: d.plant ?? d.plant_code });
    }
  }
  return result.sort((a, b) => a.plant_code.localeCompare(b.plant_code));
}

/** ดึง distinct plant จาก storage_location.Master_Location */
export async function getPlantsFromMasterLocation(): Promise<Array<{ plant: string; plant_label: string }>> {
  const [{ data: mlData, error: mlErr }, { data: mslData }] = await Promise.all([
    sl().from("Master_Location").select("plant").eq("status", "Active"),
    getSupabase().from("Master_Storage_Location").select("plant_code, plant"),
  ]);
  if (mlErr) throw new Error(mlErr.message);

  const plantNameMap = new Map<string, string>(
    ((mslData ?? []) as Array<{ plant_code: string; plant: string }>).map(r => [r.plant_code, r.plant])
  );

  const vals = (mlData ?? []).map((d: { plant: string | null }) => d.plant).filter((v: string | null): v is string => !!v);
  const unique = (Array.from(new Set(vals)) as string[]).sort();
  return unique.map(plant => ({
    plant,
    plant_label: plantNameMap.has(plant) ? `${plant} : ${plantNameMap.get(plant)}` : plant,
  }));
}

/** ดึง SLOC ที่ไม่ซ้ำจาก Master_Location + label จาก Master_Storage_Location */
export async function getDistinctSlocByPlant(plant: string): Promise<Array<{ sloc: string; sloc_label: string }>> {
  const [{ data: mlData, error: mlErr }, { data: mslData }] = await Promise.all([
    sl().from("Master_Location").select("sloc").eq("plant", plant).eq("status", "Active").not("sloc", "is", null),
    getSupabase().from("Master_Storage_Location").select("sloc_code, sloc").eq("plant_code", plant),
  ]);
  if (mlErr) throw new Error(mlErr.message);

  const slocNameMap = new Map<string, string>(
    ((mslData ?? []) as Array<{ sloc_code: string; sloc: string }>).map(r => [r.sloc_code, r.sloc])
  );

  const uniqueSlocs = Array.from(new Set((mlData ?? []).map((d: { sloc: string | null }) => d.sloc)))
    .filter((s): s is string => s !== null)
    .sort();

  return uniqueSlocs.map(sloc => ({
    sloc,
    sloc_label: slocNameMap.has(sloc) ? `${sloc} : ${slocNameMap.get(sloc)}` : sloc,
  }));
}

// Legacy function (deprecated - use getDistinctPlants/getDistinctSlocByPlant instead)
export async function getPlantSloc(): Promise<PlantSloc[]> {
  const { data, error } = await sl()
    .from("plant_sloc")
    .select("*")
    .order("plant")
    .order("sloc");
  if (error) throw new Error(error.message);
  return data ?? [];
}

// ─── Putaway helpers ──────────────────────────────────────

export async function getGoodsReceiptByDoc(materialDoc: string): Promise<GoodsReceipt | null> {
  const { data } = await sl()
    .from("Goods_Receipt")
    .select("*")
    .eq("material_doc", materialDoc)
    .maybeSingle();
  return data as GoodsReceipt | null;
}

export async function getGoodsReceiptsByMaterialForPutaway(materialCode: string): Promise<GoodsReceipt[]> {
  const { data: movements } = await sl()
    .from("Inventory_Movement")
    .select("location_from")
    .eq("movement_type", "Received")
    .not("location_from", "is", null);

  const putawayDocs = new Set((movements ?? []).map((m: { location_from: string }) => m.location_from));

  const { data, error } = await sl()
    .from("Goods_Receipt")
    .select("*")
    .eq("material_code", materialCode)
    .order("posting_date", { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []).filter((m: GoodsReceipt) => !putawayDocs.has(m.material_doc));
}

export async function searchGoodsReceiptsByDesc(query: string): Promise<GoodsReceipt[]> {
  // Sanitize: trim, max length, escape LIKE wildcards
  const safe = query.trim().slice(0, 100).replace(/%/g, "\\%").replace(/_/g, "\\_");
  if (!safe) return [];
  const { data, error } = await sl()
    .from("Goods_Receipt")
    .select("*")
    .ilike("material_desc", `%${safe}%`)
    .order("posting_date", { ascending: false })
    .limit(30);
  if (error) throw new Error(error.message);
  return data ?? [];
}

// ─── Master Location data for condition rules ─────────────

export async function getLocationTypeCodes(): Promise<Array<{ location_type_code: string; location_type_desc: string | null }>> {
  const { data, error } = await sl()
    .from("Master_Location_Type")
    .select("location_type_code, location_type_desc")
    .order("location_type_code");
  if (error) throw new Error(error.message);
  return data ?? [];
}


export async function getLocationsByMaterial(
  materialCode: string
): Promise<Array<{ location_code: string; qty_carton: number }>> {
  const { data } = await sl()
    .from("Inventory_Balance")
    .select("location_code, qty_carton")
    .eq("material_code", materialCode)
    .gt("qty_carton", 0)
    .order("qty_carton", { ascending: false });
  return data ?? [];
}

// ─── Warehouse User ───────────────────────────────────────

export async function getWarehouseUserByEmail(email: string): Promise<import('@/types').WarehouseUser | null> {
  const { data } = await sl()
    .from('warehouse_user_with_role')   // use view that joins role permissions
    .select('*')
    .eq('email', email)
    .maybeSingle()
  return data as import('@/types').WarehouseUser | null
}

export async function getRoles(): Promise<import('@/types').Role[]> {
  const { data } = await sl()
    .from('roles')
    .select('*')
    .order('role_code')
  return (data ?? []) as import('@/types').Role[]
}

export async function updateUserRole(userId: string, roleCode: string): Promise<import('@/types').ApiResponse<null>> {
  const { error } = await sl()
    .from('warehouse_user')
    .update({ role_code: roleCode })
    .eq('id', userId)
  return { data: null, error: error?.message ?? null }
}

export async function writeAuditLog(entry: {
  action: string;
  resource?: string;
  resource_id?: string;
  payload?: Record<string, unknown>;
}): Promise<void> {
  const { data: { user } } = await sl().auth.getUser();
  if (!user) return;
  await sl().from('audit_logs').insert({
    user_id:    user.id,
    user_email: user.email,
    action:     entry.action,
    resource:   entry.resource,
    resource_id: entry.resource_id,
    payload:    entry.payload,
  });
}

export async function updateWarehouseUserName(
  id: string,
  userName: string
): Promise<import('@/types').ApiResponse<import('@/types').WarehouseUser>> {
  const { data, error } = await sl()
    .from('warehouse_user')
    .update({ user_name: userName })
    .eq('id', id)
    .select()
    .single()
  return { data: data as import('@/types').WarehouseUser, error: error?.message ?? null }
}

// ─── Mobile Dashboard ─────────────────────────────────────

export interface MobileDashboardData {
  putaway_count: number;
  picking_count: number;
}

export async function getMobileDashboard(): Promise<MobileDashboardData> {
  const today = new Date().toISOString().slice(0, 10);

  const [{ data: putawayMovements }, { count: picking_count }, { count: total_migos }] =
    await Promise.all([
      sl()
        .from("Inventory_Movement")
        .select("location_from")
        .eq("movement_type", "Received")
        .not("location_from", "is", null),
      sl()
        .from("Inventory_Movement")
        .select("id", { count: "exact", head: true })
        .eq("movement_type", "Transfer")
        .gte("created_date", today),
      sl()
        .from("Goods_Receipt")
        .select("id", { count: "exact", head: true }),
    ]);

  const putawayDoneCount = new Set((putawayMovements ?? []).map((m: { location_from: string }) => m.location_from)).size;
  const putaway_count = Math.max(0, (total_migos ?? 0) - putawayDoneCount);

  return {
    putaway_count,
    picking_count: picking_count ?? 0,
  };
}

export async function getValidationLogs(
  locationCode?: string,
  limit = 100
): Promise<MoveValidationLog[]> {
  let q = sl()
    .from("move_validation_log")
    .select("*")
    .order("checked_at", { ascending: false })
    .limit(limit);
  if (locationCode) q = q.eq("location_code", locationCode);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data ?? [];
}

export interface MasterProduct {
  material_code: string;
  material_desc: string | null;
  brand: string | null;
  base_unit: string | null;
  fda_category_desc: string | null;
}

/** ค้นหาสินค้าจาก Master_Product (public schema) ด้วย code หรือชื่อยา */
export async function searchMasterProduct(query: string): Promise<MasterProduct[]> {
  const safe = query.trim().slice(0, 100).replace(/%/g, "\\%").replace(/_/g, "\\_");
  if (!safe) return [];
  const { data, error } = await getSupabase()
    .from("Master_Product")
    .select("material_code, material_desc, brand, base_unit, fda_category_desc")
    .or(`material_code.ilike.%${safe}%,material_desc.ilike.%${safe}%`)
    .limit(12);
  if (error) return [];
  return (data ?? []).filter((d): d is MasterProduct => !!d.material_code);
}

/** ดึงสินค้าจาก Master_Product ตาม material_code แน่นอน */
export async function getMasterProductByCode(code: string): Promise<MasterProduct | null> {
  if (!code.trim()) return null;
  const { data } = await getSupabase()
    .from("Master_Product")
    .select("material_code, material_desc, brand, base_unit, fda_category_desc")
    .eq("material_code", code.trim().toUpperCase())
    .maybeSingle();
  return data ?? null;
}

// ─── Goods Receipt Input ──────────────────────────────────

export async function createGoodsReceiptInput(
  payload: import("@/types").CreateGoodsReceiptInputPayload
): Promise<import("@/types").ApiResponse<import("@/types").GoodsReceiptInput>> {
  const year = payload.posting_date.slice(0, 4);
  const { data, error } = await sl()
    .from("Goods_Receipt_Input")
    .insert({
      material_doc:  payload.material_doc,
      posting_date:  payload.posting_date,
      year,
      cleaned:       payload.cleaned,
      received_time: payload.received_time
        ? `${payload.posting_date}T${payload.received_time}:00+07:00`
        : null,
      created_by:    payload.created_by ?? null,
    })
    .select()
    .single();
  return { data: data as import("@/types").GoodsReceiptInput, error: error?.message ?? null };
}

// ─── Material FDA ──────────────────────────────────────────

export interface MaterialFda {
  material_code:     string;
  fda_category_code: string | null;
  fda_category_desc: string | null;
}

/** ดึง distinct base_unit ของ material_code นั้นๆ จาก Master_Unit_Conversion */
export async function getBaseUnitsByMaterial(material_code: string): Promise<string[]> {
  const { data, error } = await getSupabase()
    .from("Master_Unit_Conversion")
    .select("base_unit")
    .eq("material_code", material_code)
    .order("base_unit");
  if (error) console.error("[getBaseUnitsByMaterial]", error);
  if (!data) return [];
  return Array.from(new Set((data as { base_unit: string }[]).map(r => r.base_unit).filter(Boolean)));
}

/** ดึง fda_category ของ material จาก Master_Product (public) */
export async function getMaterialFda(material_code: string): Promise<MaterialFda | null> {
  const { data } = await getSupabase()
    .from("Master_Product")
    .select("material_code, fda_category_code, fda_category_desc")
    .eq("material_code", material_code)
    .maybeSingle();
  return (data as MaterialFda | null) ?? null;
}

// ─── Drug Zone Policy ─────────────────────────────────────

export interface DrugZonePolicy {
  id:                string;
  fda_category_code: string;
  fda_category_desc: string | null;
  allowed_zone_code: string;
  severity:          "BLOCK" | "WARN";
  is_active:         boolean;
}

/** ดึง zone policy ทั้งหมด (active) */
export async function getDrugZonePolicies(): Promise<DrugZonePolicy[]> {
  const { data } = await sl()
    .from("Master_Drug_Zone")
    .select("*")
    .eq("is_active", true)
    .order("fda_category_code");
  return (data ?? []) as DrugZonePolicy[];
}

/** ดึง allowed zones สำหรับ fda_category_code เดียว */
export async function getDrugZonesByFda(fda_category_code: string): Promise<DrugZonePolicy[]> {
  const { data } = await sl()
    .from("Master_Drug_Zone")
    .select("*")
    .eq("fda_category_code", fda_category_code)
    .eq("is_active", true);
  return (data ?? []) as DrugZonePolicy[];
}

/** ดึง fda_category ที่ไม่ซ้ำจาก Master_Product */
export async function getFdaCategoryList(): Promise<Array<{ fda_category_code: string; fda_category_desc: string | null }>> {
  const { data } = await getSupabase()
    .from("Master_Product")
    .select("fda_category_code, fda_category_desc")
    .not("fda_category_code", "is", null);
  const seen = new Set<string>();
  return (data ?? []).filter((d: { fda_category_code: string }) => {
    if (!d.fda_category_code || seen.has(d.fda_category_code)) return false;
    seen.add(d.fda_category_code);
    return true;
  }) as Array<{ fda_category_code: string; fda_category_desc: string | null }>;
}

/** ดึง material_code ที่ไม่ซ้ำจาก Master_Product */
export async function getMaterialCodeList(): Promise<Array<{ material_code: string; material_desc: string | null; fda_category_desc: string | null }>> {
  const { data } = await getSupabase()
    .from("Master_Product")
    .select("material_code, material_desc, fda_category_desc")
    .order("material_code");
  const seen = new Set<string>();
  return (data ?? []).filter((d: { material_code?: string }) => {
    if (!d.material_code || seen.has(d.material_code)) return false;
    seen.add(d.material_code);
    return true;
  }) as Array<{ material_code: string; material_desc: string | null; fda_category_desc: string | null }>;
}

/** ดึง brand ที่ไม่ซ้ำจาก Master_Product */
export async function getDistinctBrands(): Promise<Array<{ brand: string }>> {
  const { data } = await getSupabase()
    .from("Master_Product")
    .select("brand")
    .not("brand", "is", null)
    .order("brand");
  const seen = new Set<string>();
  return (data ?? []).filter((d: { brand?: string | null }) => {
    if (!d.brand || seen.has(d.brand)) return false;
    seen.add(d.brand);
    return true;
  }) as Array<{ brand: string }>;
}

/** helper: ดึง distinct values ของ field ใดก็ได้จาก Master_Product */
async function getDistinctProductField<K extends string>(field: K): Promise<Array<Record<K, string>>> {
  const { data } = await getSupabase()
    .from("Master_Product")
    .select(field)
    .not(field, "is", null)
    .order(field);
  const seen = new Set<string>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return ((data ?? []) as any[]).filter((d) => {
    const v = d[field] as string | null;
    if (!v || seen.has(v)) return false;
    seen.add(v);
    return true;
  }) as Array<Record<K, string>>;
}

export const getDistinctBrandCodes       = () => getDistinctProductField("brand_code");
export const getDistinctMaterialGroups   = () => getDistinctProductField("material_group");
export const getDistinctMaterialGroupDescs = () => getDistinctProductField("material_group_desc");
export const getDistinctMaterialGatherPacks = () => getDistinctProductField("material_gather_pack");
export const getDistinctBaseUnits        = () => getDistinctProductField("base_unit");
export const getDistinctSalesUnits       = () => getDistinctProductField("sales_unit");
export const getDistinctCombineBrands    = () => getDistinctProductField("combine_brand");
export const getDistinctDrugTypes        = () => getDistinctProductField("drug_type");

/** ปิด zone policy (soft delete) */
export async function removeDrugZonePolicy(id: string): Promise<ApiResponse<null>> {
  const { error } = await sl()
    .from("Master_Drug_Zone")
    .update({ is_active: false })
    .eq("id", id);
  return { data: null, error: error?.message ?? null };
}

/** เพิ่ม/แก้ไข zone policy */
export async function upsertDrugZonePolicy(
  payload: Omit<DrugZonePolicy, "id" | "is_active">,
): Promise<ApiResponse<DrugZonePolicy>> {
  const { data, error } = await sl()
    .from("Master_Drug_Zone")
    .insert({ ...payload, is_active: true })
    .select()
    .single();
  if (error) return { data: null, error: error.message };
  return { data: data as DrugZonePolicy, error: null };
}

export async function getGoodsReceiptInputs(limit = 50): Promise<import("@/types").GoodsReceiptInput[]> {
  const { data, error } = await sl()
    .from("Goods_Receipt_Input")
    .select("*")
    .order("created_date", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return (data ?? []) as import("@/types").GoodsReceiptInput[];
}

/** ดึง carton_per_layer หลาย material พร้อมกัน → Map<material_code, carton_per_layer> */
export async function getCartonPerLayerBulk(materialCodes: string[]): Promise<Map<string, number>> {
  if (materialCodes.length === 0) return new Map();
  const { data: pps } = await sl()
    .from("Master_Product_Package")
    .select("material_code, carton_size_code")
    .in("material_code", materialCodes);
  if (!pps?.length) return new Map();

  const sizeCodesUniq = Array.from(new Set((pps as { material_code: string; carton_size_code: string }[]).map(p => p.carton_size_code)));
  const { data: cps } = await sl()
    .from("Master_Carton_Package")
    .select("carton_size_code, carton_per_layer")
    .in("carton_size_code", sizeCodesUniq);

  const sizeMap = new Map<string, number>(
    (cps as { carton_size_code: string; carton_per_layer: number }[] ?? []).map(c => [c.carton_size_code, c.carton_per_layer])
  );

  const result = new Map<string, number>();
  for (const pp of pps as { material_code: string; carton_size_code: string }[]) {
    result.set(pp.material_code, sizeMap.get(pp.carton_size_code) ?? 1);
  }
  return result;
}

/** ดึง carton_per_layer ของ material นั้น (ผ่าน storage_location.Storage_Master_Product_Package → Master_Carton_Package) */
export async function getCartonPerLayer(materialCode: string): Promise<number> {
  const { data: pp } = await sl()
    .from("Master_Product_Package")
    .select("carton_size_code")
    .eq("material_code", materialCode)
    .maybeSingle();
  if (!pp?.carton_size_code) return 1;
  const { data: cp } = await sl()
    .from("Master_Carton_Package")
    .select("carton_per_layer")
    .eq("carton_size_code", (pp as { carton_size_code: string }).carton_size_code)
    .maybeSingle();
  return (cp as { carton_per_layer?: number } | null)?.carton_per_layer ?? 1;
}



export interface SnapshotItem {
  id: string;
  material_code: string | null;
  plant_code: string | null;
  sloc_code: string | null;
  sloc: string | null;
  batch_no: string | null;
  qty_unit: number | null;
  base_unit_code: string | null;
  material_desc?: string | null;
}

/** ดึงข้อมูลจาก public.Inventory_Snapshot ตาม plant_code (และ sloc_code ถ้ามี) */
export async function getInventorySnapshotByPlant(plant_code: string, sloc_code?: string): Promise<SnapshotItem[]> {
  const sb = getSupabase();
  let q = (sb as any)
    .from("Inventory_Snapshot")
    .select("id, material_code, plant_code, sloc_code, sloc, batch_no, qty_unit, base_unit_code")
    .eq("plant_code", plant_code);
  if (sloc_code) q = q.eq("sloc_code", sloc_code);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  const rows: SnapshotItem[] = data ?? [];

  const codes = Array.from(new Set(rows.map((r: SnapshotItem) => r.material_code).filter(Boolean))) as string[];
  if (codes.length === 0) return rows;
  const { data: products } = await sb.from("Master_Product").select("material_code, material_desc").in("material_code", codes);
  const descMap = new Map<string, string | null>();
  for (const p of (products ?? []) as Array<{ material_code: string; material_desc: string | null }>) {
    descMap.set(p.material_code, p.material_desc);
  }
  return rows.map((r: SnapshotItem) => ({ ...r, material_desc: r.material_code ? (descMap.get(r.material_code) ?? null) : null }));
}



