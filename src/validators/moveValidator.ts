/**
 * Validation Rule Engine
 * Each rule_code maps to a validator function.
 * Adding a new rule = add one entry to RULE_REGISTRY.
 */

import { getSupabase } from "@/lib/supabase";
import type {
  ValidationContext,
  RuleCheckResult,
  ValidateMoveResult,
  LocationRule,
} from "@/types";

// ─── Rule implementations ─────────────────────────────────

type RuleValidator = (
  ctx: ValidationContext,
  params: Record<string, unknown>
) => Promise<{ pass: boolean; reason?: string }>;

const RULE_REGISTRY: Record<string, RuleValidator> = {

  // DRUG_TYPE — location รับได้แค่ drug type ที่ระบุใน params.allowed_drug_types
  DRUG_TYPE: async (ctx, params) => {
    const allowed = (params.allowed_drug_types as string[]) ?? [];
    if (allowed.length === 0) return { pass: true };
    const drug = ctx.drug_type ?? "GENERAL";
    const pass = allowed.includes(drug);
    return {
      pass,
      reason: pass ? undefined : `Drug type "${drug}" ไม่อนุญาตใน location นี้ (อนุญาต: ${allowed.join(", ")})`,
    };
  },

  // SINGLE_MATERIAL — location เก็บได้แค่ 1 material code
  SINGLE_MATERIAL: async (ctx, _params) => {
    const db = getSupabase();
    const { data } = await db
      .from("inventory_balance")
      .select("material_code")
      .eq("location_code", ctx.location_to)
      .gt("qty_carton", 0)
      .neq("material_code", ctx.material_code)
      .limit(1);
    const pass = !data || data.length === 0;
    return {
      pass,
      reason: pass ? undefined : `Location นี้มี material อื่นอยู่แล้ว (Single Material Policy)`,
    };
  },

  // CARTON_SIZE_MATCH — ห้ามวาง location เดียวกันถ้า carton_size_code ต่างกัน
  CARTON_SIZE_MATCH: async (ctx, _params) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const slDb = (getSupabase() as any).schema("storage_location");

    // carton_size_code ของ incoming material
    const { data: pp } = await slDb
      .from("Master_Product_Package")
      .select("carton_size_code")
      .eq("material_code", ctx.material_code)
      .maybeSingle();
    const incomingSize: string | null = (pp as { carton_size_code?: string } | null)?.carton_size_code ?? null;
    if (!incomingSize) return { pass: true }; // ไม่มีข้อมูล size → ไม่บล็อก

    // materials ที่อยู่ใน location แล้ว (ต่าง material_code)
    const { data: bals } = await slDb
      .from("Inventory_Balance")
      .select("material_code")
      .eq("location_code", ctx.location_to)
      .neq("material_code", ctx.material_code)
      .gt("qty_carton", 0);

    if (!bals || (bals as unknown[]).length === 0) return { pass: true };

    const existingMats = Array.from(new Set((bals as { material_code: string }[]).map(b => b.material_code)));

    // ดึง carton_size_code ของ material ที่มีอยู่
    const { data: existingPPs } = await slDb
      .from("Master_Product_Package")
      .select("material_code, carton_size_code")
      .in("material_code", existingMats);

    const conflict = (existingPPs as { material_code: string; carton_size_code: string }[] | null)
      ?.find(e => e.carton_size_code !== incomingSize);

    if (!conflict) return { pass: true };
    return {
      pass: false,
      reason: `Location นี้มี carton size "${conflict.carton_size_code}" (${conflict.material_code}) ไม่ตรงกับ "${incomingSize}" ของสินค้าที่จะวาง`,
    };
  },

  // CAPACITY — qty_carton ที่จะเพิ่มต้องไม่เกิน max_carton
  // actual_layer = stack_layer + 1 ถ้า carton_size_code = C003, ไม่งั้น stack_layer
  // max_capacity = carton_per_layer × actual_layer
  // current = sum qty_carton ใน location (same carton size เท่านั้น เพราะ CARTON_SIZE_MATCH บล็อกต่าง size ไปแล้ว)
  CAPACITY: async (ctx, params) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const slDb = (getSupabase() as any).schema("storage_location");
    let maxCarton = params.max_carton as number | undefined;

    if (!maxCarton) {
      const stackLayer = ctx.stack_layer ?? 1;

      const { data: pp } = await slDb
        .from("Master_Product_Package")
        .select("carton_size_code")
        .eq("material_code", ctx.material_code)
        .maybeSingle();

      const cartonSizeCode: string | null = (pp as { carton_size_code?: string } | null)?.carton_size_code ?? null;

      if (cartonSizeCode) {
        const { data: cp } = await slDb
          .from("Master_Carton_Package")
          .select("carton_per_layer")
          .eq("carton_size_code", cartonSizeCode)
          .maybeSingle();
        const cartonPerLayer = (cp as { carton_per_layer?: number } | null)?.carton_per_layer ?? 1;
        // actual_layer: C003 = stack_layer + 1 เพราะวางซ้อนได้อีก 1 ชั้น
        const actualLayer = cartonSizeCode === "C003" ? stackLayer + 1 : stackLayer;
        maxCarton = cartonPerLayer * actualLayer;
      } else {
        maxCarton = stackLayer;
      }
    }

    // นับรวมทุก material ใน location
    const { data: bals } = await slDb
      .from("Inventory_Balance")
      .select("qty_carton")
      .eq("location_code", ctx.location_to)
      .gt("qty_carton", 0);

    const current = ((bals ?? []) as { qty_carton: number }[])
      .reduce((sum, b) => sum + (b.qty_carton ?? 0), 0);

    const incomingQty = Math.ceil(ctx.qty_carton);
    const afterMove = current + incomingQty;
    const pass = afterMove <= maxCarton;
    return {
      pass,
      reason: pass
        ? undefined
        : `เกิน capacity (${afterMove}/${maxCarton} cartons, ปัจจุบัน ${current} + รับเข้า ${incomingQty})`,
    };
  },

  // BATCH_SEPARATE — แต่ละ batch ต้องอยู่คนละ location
  BATCH_SEPARATE: async (ctx, _params) => {
    if (!ctx.batch_no) return { pass: true };
    const db = getSupabase();
    const { data } = await db
      .from("inventory_balance")
      .select("location_code, batch_no")
      .eq("material_code", ctx.material_code)
      .neq("location_code", ctx.location_to)
      .eq("batch_no", ctx.batch_no)
      .gt("qty_carton", 0)
      .limit(1);
    const pass = !data || data.length === 0;
    return {
      pass,
      reason: pass ? undefined : `Batch ${ctx.batch_no} มีอยู่ใน location อื่นแล้ว (Batch Separate Policy)`,
    };
  },

  // ─── F-04: MATERIAL_POLICY ────────────────────────────────
  // location มี material_code_policy → รับได้เฉพาะ material นั้น
  MATERIAL_POLICY: async (ctx, _params) => {
    const db = getSupabase();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const sl = (db as any).schema("storage_location");
    const { data: loc } = await sl
      .from("Master_Location")
      .select("material_code_policy")
      .eq("location_code", ctx.location_to)
      .maybeSingle();

    const policy: string | null = (loc as { material_code_policy?: string | null } | null)?.material_code_policy ?? null;
    if (!policy) return { pass: true };

    const pass = policy === ctx.material_code;
    return {
      pass,
      reason: pass ? undefined : `Location นี้จำกัดเฉพาะ ${policy} เท่านั้น (วัตถุที่ต้องการวาง: ${ctx.material_code})`,
    };
  },

  // ─── F-05: LOCATION_TYPE_MATCH ────────────────────────────
  // fda_category ของยาต้องตรงกับ location_type
  LOCATION_TYPE_MATCH: async (ctx, _params) => {
    const pub = getSupabase();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const sl  = (pub as any).schema("storage_location");

    // ดึงข้อมูล location
    const { data: loc } = await sl
      .from("Master_Location")
      .select("sloc, location_type_id")
      .eq("location_code", ctx.location_to)
      .maybeSingle();
    if (!loc) return { pass: true };

    const locTyped = loc as { sloc?: string | null; location_type_id?: string | null };

    // ดึง location_type_desc
    const { data: lt } = await sl
      .from("Master_Location_Type")
      .select("location_type_desc")
      .eq("id", locTyped.location_type_id ?? "")
      .maybeSingle();
    const locationTypeDesc: string = (lt as { location_type_desc?: string } | null)?.location_type_desc ?? "";

    // ดึง fda_category ของยา
    const { data: product } = await pub
      .from("Master_Product")
      .select("fda_category_code, fda_category_desc")
      .eq("material_code", ctx.material_code)
      .maybeSingle();
    const fdaDesc: string | null = (product as { fda_category_desc?: string | null } | null)?.fda_category_desc ?? null;

    if (!fdaDesc) return { pass: true }; // ไม่มี fda = ไม่มีข้อกำหนด

    const sloc = locTyped.sloc ?? "";

    // กฏพิเศษ: วัตถุออกฤทธิ์จิตประสาท → ต้องอยู่ใน type "วัตถุออกฤทธิ์" เท่านั้น
    if (fdaDesc.includes("วัตถุออกฤทธิ์จิตประสาท")) {
      const pass = locationTypeDesc.includes("วัตถุออกฤทธิ์");
      return {
        pass,
        reason: pass
          ? undefined
          : `วัตถุออกฤทธิ์จิตประสาทต้องอยู่ใน location ประเภท "วัตถุออกฤทธิ์" เท่านั้น (ปัจจุบัน: ${locationTypeDesc || "ไม่ระบุ"})`,
      };
    }

    // sloc = W100: location_type_desc ต้องมีคำจาก fda_category_desc
    if (sloc === "W100") {
      const pass = locationTypeDesc.toLowerCase().includes(fdaDesc.toLowerCase());
      return {
        pass,
        reason: pass
          ? undefined
          : `${fdaDesc} ต้องอยู่ใน location ประเภทที่ตรงกัน (ปัจจุบัน: ${locationTypeDesc || "ไม่ระบุ"})`,
      };
    }

    // sloc != W100: sloc ต้องตรงกับ location_type_desc
    const pass = sloc === locationTypeDesc;
    return {
      pass,
      reason: pass
        ? undefined
        : `Location sloc "${sloc}" ต้องตรงกับ location type "${locationTypeDesc || "ไม่ระบุ"}"`,
    };
  },

  // ─── F-06: ZONE_MATCH ─────────────────────────────────────
  // ตรวจ zone จาก Master_Drug_Zone (fda_category_code → allowed_zone_code[])
  ZONE_MATCH: async (ctx, _params) => {
    const pub = getSupabase();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const sl  = (pub as any).schema("storage_location");

    // ดึง fda_category_code ของยา
    const { data: product } = await pub
      .from("Master_Product")
      .select("fda_category_code")
      .eq("material_code", ctx.material_code)
      .maybeSingle();
    const fdaCode: string | null = (product as { fda_category_code?: string | null } | null)?.fda_category_code ?? null;
    if (!fdaCode) return { pass: true };

    // ดึง allowed zones สำหรับ fda_category นี้ (storage_location schema)
    const { data: drugZones } = await sl
      .from("Master_Drug_Zone")
      .select("allowed_zone_code")
      .eq("fda_category_code", fdaCode)
      .eq("is_active", true);

    if (!drugZones || (drugZones as unknown[]).length === 0) return { pass: true }; // ไม่มีกฏ zone

    const allowedCodes = (drugZones as { allowed_zone_code: string }[]).map(r => r.allowed_zone_code);

    // ดึง zone ของ location
    const { data: loc } = await sl
      .from("Master_Location")
      .select("location_zone_id")
      .eq("location_code", ctx.location_to)
      .maybeSingle();
    if (!loc) return { pass: true };

    const { data: zone } = await sl
      .from("Master_Location_Zone")
      .select("location_zone_code")
      .eq("id", (loc as { location_zone_id?: string }).location_zone_id ?? "")
      .maybeSingle();

    const zoneCode: string | null = (zone as { location_zone_code?: string | null } | null)?.location_zone_code ?? null;
    const pass = !!zoneCode && allowedCodes.includes(zoneCode);

    return {
      pass,
      reason: pass
        ? undefined
        : `fda category "${fdaCode}" ต้องอยู่ใน zone: [${allowedCodes.join(", ")}] (ปัจจุบัน: ${zoneCode ?? "ไม่ระบุ"})`,
    };
  },

  // SHELF_LIFE_MIN — ยาต้องมีอายุเหลืออย่างน้อย N วัน
  SHELF_LIFE_MIN: async (ctx, params) => {
    const minDays = (params.min_days as number) ?? 90;
    if (!ctx.shelf_life) return { pass: true }; // ไม่มีข้อมูล = ผ่าน
    const exp = new Date(ctx.shelf_life);
    const today = new Date();
    const diffDays = Math.floor((exp.getTime() - today.getTime()) / 86_400_000);
    const pass = diffDays >= minDays;
    return {
      pass,
      reason: pass
        ? undefined
        : `อายุสินค้าเหลือ ${diffDays} วัน ต้องการอย่างน้อย ${minDays} วัน`,
    };
  },
};

// ─── Custom CONDITION evaluator (for COND_* rule codes) ───

function resolveField(ctx: ValidationContext, field: string): string | undefined {
  switch (field) {
    case "drug_type":            return ctx.drug_type;
    case "material_code":        return ctx.material_code;
    case "material_desc":        return ctx.material_desc ?? undefined;
    case "fda_category_code":    return ctx.fda_category_code ?? undefined;
    case "fda_category_desc":    return ctx.fda_category_desc ?? undefined;
    case "brand":                return ctx.brand ?? undefined;
    case "brand_code":           return ctx.brand_code ?? undefined;
    case "material_group":       return ctx.material_group ?? undefined;
    case "material_group_desc":  return ctx.material_group_desc ?? undefined;
    case "material_gather_pack": return ctx.material_gather_pack ?? undefined;
    case "base_unit":            return ctx.base_unit ?? undefined;
    case "sales_unit":           return ctx.sales_unit ?? undefined;
    case "combine_brand":        return ctx.combine_brand ?? undefined;
    default:                     return undefined;
  }
}

function evalSingleCondition(
  ctx: ValidationContext,
  cond: { field?: string; op?: string; values?: string[]; label?: string }
): { pass: boolean; reason?: string } {
  const { field, op, values = [], label } = cond;
  if (!field || !op) return { pass: true };

  const actual = resolveField(ctx, field);
  if (actual === undefined || actual === null) {
    // whitelist ops (in/eq): ถ้าไม่มีข้อมูล = ไม่ตรงเงื่อนไข → FAIL
    // blacklist ops (not_in/not_eq): ถ้าไม่มีข้อมูล = ไม่อยู่ใน list → PASS
    const passes = op === "not_in" || op === "not_eq";
    return {
      pass: passes,
      reason: passes ? undefined : `${label ?? field} ไม่มีข้อมูล (ต้องอยู่ใน [${values.join(", ")}])`,
    };
  }

  const opLabel: Record<string, string> = {
    in: "ต้องอยู่ใน", not_in: "ต้องไม่อยู่ใน", eq: "ต้องเท่ากับ", not_eq: "ต้องไม่เท่ากับ",
  };

  let pass: boolean;
  switch (op) {
    case "in":     pass = values.includes(actual); break;
    case "not_in": pass = !values.includes(actual); break;
    case "eq":     pass = actual === values[0]; break;
    case "not_eq": pass = actual !== values[0]; break;
    default:       pass = true;
  }

  return {
    pass,
    reason: pass ? undefined : `${label ?? field} "${actual}" ${opLabel[op] ?? op} [${values.join(", ")}]`,
  };
}

function evalNode(
  ctx: ValidationContext,
  node: { type?: string; field?: string; op?: string; values?: string[]; label?: string; logic?: string; items?: unknown[] }
): { pass: boolean; reason?: string } {
  if (node.type === "condition") {
    return evalSingleCondition(ctx, node);
  }
  if (node.type === "group") {
    const items = (node.items ?? []) as typeof node[];
    if (items.length === 0) return { pass: true };
    // Evaluate left-to-right, using per-item connector when present, fallback to group logic
    let result = evalNode(ctx, items[0]);
    for (let i = 1; i < items.length; i++) {
      const connector = (items[i] as { connector?: string }).connector ?? node.logic ?? "AND";
      const r = evalNode(ctx, items[i]);
      if (connector === "OR") {
        result = { pass: result.pass || r.pass, reason: result.pass || r.pass ? undefined : [result.reason, r.reason].filter(Boolean).join(" หรือ ") };
      } else {
        result = { pass: result.pass && r.pass, reason: result.pass && r.pass ? undefined : [result.reason, r.reason].filter(Boolean).join(" และ ") };
      }
    }
    return result;
  }
  return evalSingleCondition(ctx, node);
}

async function conditionEvaluator(
  ctx: ValidationContext,
  params: Record<string, unknown>
): Promise<{ pass: boolean; reason?: string }> {
  // New nested format: { type: "group", logic, items: [...] }
  if (params.type === "group") {
    return evalNode(ctx, params as Parameters<typeof evalNode>[1]);
  }

  // Legacy flat array format: { conditions: [...], logic }
  if (Array.isArray(params.conditions)) {
    const conditions = params.conditions as Array<{ field?: string; op?: string; values?: string[]; label?: string; logic?: string }>;
    if (conditions.length === 0) return { pass: true };
    const results = conditions.map(c => ({ ...evalSingleCondition(ctx, c), logic: c.logic ?? "AND" }));
    let pass = results[0].pass;
    const failReasons: string[] = results[0].pass ? [] : [results[0].reason ?? ""];
    for (let i = 1; i < results.length; i++) {
      const r = results[i];
      if (r.logic === "OR") { if (!pass && !r.pass) failReasons.push(r.reason ?? ""); pass = pass || r.pass; }
      else { if (!r.pass) failReasons.push(r.reason ?? ""); pass = pass && r.pass; }
    }
    return { pass, reason: pass ? undefined : failReasons.filter(Boolean).join(" | ") };
  }

  // Legacy flat single condition
  return evalSingleCondition(ctx, params as { field?: string; op?: string; values?: string[]; label?: string });
}

// ─── Main engine function ─────────────────────────────────

export async function validateMove(
  ctx: ValidationContext
): Promise<ValidateMoveResult> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = (getSupabase() as any).schema("storage_location");

  // ─── Auto-enrich context ──────────────────────────────────
  // ดึง product และ location fields ถ้ายังไม่มี
  let enrichedCtx = ctx;
  const needsProduct = !ctx.fda_category_code || !ctx.material_desc || !ctx.fda_category_desc
    || !ctx.brand || !ctx.brand_code || !ctx.material_group || !ctx.material_group_desc
    || !ctx.material_gather_pack || !ctx.base_unit || !ctx.sales_unit || !ctx.combine_brand;
  const needsLocation = !ctx.location_zone_code || !ctx.location_type_code || !ctx.plant || !ctx.sloc;

  if (needsProduct || needsLocation) {
    const pub = getSupabase();

    const [{ data: product }, { data: loc }] = await Promise.all([
      needsProduct
        ? pub.from("Master_Product")
            .select("fda_category_code, material_desc, fda_category_desc, brand, brand_code, material_group, material_group_desc, material_gather_pack, base_unit, sales_unit, combine_brand")
            .eq("material_code", ctx.material_code).maybeSingle()
        : Promise.resolve({ data: null }),
      (!ctx.location_zone_code || !ctx.location_type_code || !ctx.plant || !ctx.sloc || !ctx.row_no || !ctx.column_no || !ctx.bin_no || ctx.stack_layer === undefined || !ctx.material_code_policy || !ctx.status)
        ? db.from("Master_Location").select(`
            location_zone_id,
            location_type_id,
            plant,
            sloc,
            row_no,
            column_no,
            bin_no,
            stack_layer,
            material_code_policy,
            status
          `).eq("location_code", ctx.location_to).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    let location_zone_code: string | null = ctx.location_zone_code ?? null;
    let location_type_code: string | null = ctx.location_type_code ?? null;
    let plant: string | null = ctx.plant ?? null;
    let sloc: string | null = ctx.sloc ?? null;
    let row_no: string | null = ctx.row_no ?? null;
    let column_no: string | null = ctx.column_no ?? null;
    let bin_no: string | null = ctx.bin_no ?? null;
    let stack_layer: number | null = ctx.stack_layer ?? null;
    let material_code_policy: string | null = ctx.material_code_policy ?? null;
    let status: string | null = ctx.status ?? null;

    // Product fields (from Master_Product)
    type ProductRow = {
      fda_category_code?: string;
      material_desc?: string; fda_category_desc?: string;
      brand?: string; brand_code?: string;
      material_group?: string; material_group_desc?: string;
      material_gather_pack?: string; base_unit?: string;
      sales_unit?: string; combine_brand?: string;
    };
    const p = product as ProductRow | null;
    const fda_category_code   = ctx.fda_category_code   ?? p?.fda_category_code   ?? null;
    const material_desc       = ctx.material_desc       ?? p?.material_desc       ?? null;
    const fda_category_desc   = ctx.fda_category_desc   ?? p?.fda_category_desc   ?? null;
    const brand               = ctx.brand               ?? p?.brand               ?? null;
    const brand_code          = ctx.brand_code          ?? p?.brand_code          ?? null;
    const material_group      = ctx.material_group      ?? p?.material_group      ?? null;
    const material_group_desc = ctx.material_group_desc ?? p?.material_group_desc ?? null;
    const material_gather_pack= ctx.material_gather_pack?? p?.material_gather_pack?? null;
    const base_unit           = ctx.base_unit           ?? p?.base_unit           ?? null;
    const sales_unit          = ctx.sales_unit          ?? p?.sales_unit          ?? null;
    const combine_brand       = ctx.combine_brand       ?? p?.combine_brand       ?? null;

    if (loc) {
      // Get location zone code
      if (!location_zone_code && (loc as { location_zone_id?: string }).location_zone_id) {
        const { data: zone } = await db
          .from("Master_Location_Zone")
          .select("location_zone_code")
          .eq("id", (loc as { location_zone_id: string }).location_zone_id)
          .maybeSingle();
        location_zone_code = (zone as { location_zone_code?: string } | null)?.location_zone_code ?? null;
      }

      // Get location type code
      if (!location_type_code && (loc as { location_type_id?: string }).location_type_id) {
        const { data: type } = await db
          .from("Master_Location_Type")
          .select("location_type_code")
          .eq("id", (loc as { location_type_id: string }).location_type_id)
          .maybeSingle();
        location_type_code = (type as { location_type_code?: string } | null)?.location_type_code ?? null;
      }

      // Get other location fields
      plant = plant ?? (loc as { plant?: string }).plant ?? null;
      sloc = sloc ?? (loc as { sloc?: string }).sloc ?? null;
      row_no = row_no ?? (loc as { row_no?: string }).row_no ?? null;
      column_no = column_no ?? (loc as { column_no?: string }).column_no ?? null;
      bin_no = bin_no ?? (loc as { bin_no?: string }).bin_no ?? null;
      stack_layer = stack_layer ?? (loc as { stack_layer?: number }).stack_layer ?? null;
      material_code_policy = material_code_policy ?? (loc as { material_code_policy?: string }).material_code_policy ?? null;
      status = status ?? (loc as { status?: string }).status ?? null;
    }

    enrichedCtx = {
      ...ctx,
      fda_category_code,
      material_desc,
      fda_category_desc,
      brand,
      brand_code,
      material_group,
      material_group_desc,
      material_gather_pack,
      base_unit,
      sales_unit,
      combine_brand,
      location_zone_code: location_zone_code,
      location_type_code: location_type_code,
      plant: plant,
      sloc: sloc,
      row_no: row_no,
      column_no: column_no,
      bin_no: bin_no,
      stack_layer: stack_layer,
      material_code_policy: material_code_policy,
      status: status,
    };
  }
  // ─────────────────────────────────────────────────────────

  // F-04: ตรวจสอบว่า material_code ต้องมีใน Master_Product
  const pub = getSupabase();
  const { data: productExists } = await pub
    .from("Master_Product")
    .select("material_code")
    .eq("material_code", ctx.material_code)
    .maybeSingle();
  if (!productExists) {
    return {
      overall: "BLOCK",
      blocked: true,
      results: [{
        rule_code: "VALIDATE_MATERIAL",
        result: "FAIL",
        severity: "BLOCK",
        fail_reason: `Material code ${ctx.material_code} ไม่พบใน Master_Product`,
        params_used: {},
      }],
    };
  }

  // โหลด rules ของ location_to ตาม apply_on
  const { data: rules, error } = await db
    .from("Master_Location_Rule")
    .select("rule_code, severity, params, priority, apply_on, Master_Validation_Rule(params_schema)")
    .eq("location_code", ctx.location_to)
    .eq("is_active", true)
    .in("apply_on", [ctx.movement_type === "PUT" ? "PUT" : "PICK", "ALL"])
    .order("priority", { ascending: true });

  if (error) throw new Error(error.message);

  const results: RuleCheckResult[] = [];

  // ─── Built-in checks (รันเสมอ ไม่ต้องรอ rule assigned) ───
  if (ctx.movement_type === "PUT") {
    // 1. CARTON_SIZE_MATCH — ห้ามวาง location เดียวกันถ้า carton size ต่างกัน
    const sizeResult = await RULE_REGISTRY["CARTON_SIZE_MATCH"](enrichedCtx, {});
    results.push({
      rule_code: "CARTON_SIZE_MATCH",
      result: sizeResult.pass ? "PASS" : "FAIL",
      severity: "BLOCK",
      fail_reason: sizeResult.reason ?? null,
      params_used: {},
    });

    // 2. CAPACITY — ตรวจ capacity เสมอ
    const capacityResult = await RULE_REGISTRY["CAPACITY"](enrichedCtx, {});
    results.push({
      rule_code: "CAPACITY",
      result: capacityResult.pass ? "PASS" : "FAIL",
      severity: "BLOCK",
      fail_reason: capacityResult.reason ?? null,
      params_used: {},
    });
  }

  if (!rules || rules.length === 0) {
    const hasBlock = results.some(r => r.result === "FAIL" && r.severity === "BLOCK");
    const hasWarn  = results.some(r => r.result === "FAIL" && r.severity === "WARN");
    return {
      overall: hasBlock ? "BLOCK" : hasWarn ? "WARN" : "PASS",
      results,
      blocked: hasBlock,
    };
  }

  for (const rule of rules as Array<{ rule_code: string; severity: string; params: unknown; priority: number; apply_on: string; Master_Validation_Rule?: { params_schema: unknown } | null }>) {
    // built-in rules รันแล้ว ข้ามไปไม่ให้ซ้ำ
    if (rule.rule_code === "CARTON_SIZE_MATCH") continue;
    if (rule.rule_code === "CAPACITY") continue;
    const validator = RULE_REGISTRY[rule.rule_code];
    // COND_* rules: ใช้ params_schema จาก Master_Validation_Rule เสมอ (latest)
    const params = rule.rule_code.startsWith("COND_")
      ? ((rule.Master_Validation_Rule?.params_schema as Record<string, unknown>) ?? {})
      : ((rule.params as Record<string, unknown>) ?? {});

    let checkResult: { pass: boolean; reason?: string };

    if (validator) {
      checkResult = await validator(enrichedCtx, params);
    } else if (rule.rule_code.startsWith("COND_")) {
      // Custom condition rule — evaluate dynamically from params
      checkResult = await conditionEvaluator(enrichedCtx, params);
    } else {
      // rule_code ไม่มีใน registry = ข้ามไป (forward compatible)
      checkResult = { pass: true };
    }

    results.push({
      rule_code: rule.rule_code,
      result: checkResult.pass ? "PASS" : "FAIL",
      severity: rule.severity as "BLOCK" | "WARN",
      fail_reason: checkResult.reason ?? null,
      params_used: params,
    });
  }

  // Determine overall
  const hasBlock = results.some(r => r.result === "FAIL" && r.severity === "BLOCK");
  const hasWarn  = results.some(r => r.result === "FAIL" && r.severity === "WARN");

  const overall: import("@/types").ValidationStatus =
    hasBlock ? "BLOCK" : hasWarn ? "WARN" : "PASS";

  return { overall, results, blocked: hasBlock };
}

// ─── Save validation log ──────────────────────────────────

export async function saveValidationLog(
  movementId: string,
  locationCode: string,
  results: RuleCheckResult[],
  checkedBy?: string
) {
  const db = getSupabase();
  if (results.length === 0) return;

  const rows = results.map(r => ({
    movement_id:  movementId,
    rule_code:    r.rule_code,
    location_code: locationCode,
    result:       r.result,
    severity:     r.severity,
    fail_reason:  r.fail_reason,
    params_used:  r.params_used,
    checked_by:   checkedBy ?? null,
  }));

  await db.from("move_validation_log").insert(rows);
}
