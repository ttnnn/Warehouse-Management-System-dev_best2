/**
 * WMS Location Utilities + F-07 Suggest Best Location
 *
 * F-02  detectCartonSizeType — ดึง carton_size_type และ carton_per_layer ของ material
 * F-03  calcMaxCapacity      — คำนวณ max carton ที่ location รับได้
 * F-07  suggestBestLocation  — แนะนำ location ที่เหมาะสมเรียงตาม priority
 */

import { getSupabase } from "@/lib/supabase";
import { validateMove } from "@/validators/moveValidator";
import type { LocationDetail } from "@/types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sl = () => (getSupabase() as any).schema("storage_location");

// ─── F-02: Detect Carton Size Type ───────────────────────

export interface CartonSizeResult {
  carton_size_type: string | null;
  carton_per_layer: number;
}

/**
 * ดึง carton_size_type และ carton_per_layer ของ material
 *
 * Logic:
 *   master_product_packaging WHERE material_code → carton_size_code
 *   master_carton_packaging  WHERE carton_size_code → carton_per_layer
 *
 * ถ้าไม่มีข้อมูล → carton_per_layer = 1 (default)
 */
export async function detectCartonSizeType(material_code: string): Promise<CartonSizeResult> {
  const { data: pp } = await getSupabase()
    .from("master_product_packaging")
    .select("carton_size_code")
    .eq("material_code", material_code)
    .maybeSingle();

  if (!pp?.carton_size_code) return { carton_size_type: null, carton_per_layer: 1 };

  const { data: cp } = await getSupabase()
    .from("master_carton_packaging")
    .select("carton_per_layer")
    .eq("carton_size_code", pp.carton_size_code)
    .maybeSingle();

  return {
    carton_size_type: pp.carton_size_code,
    carton_per_layer: (cp as { carton_per_layer?: number } | null)?.carton_per_layer ?? 1,
  };
}

// ─── F-03: Calculate Max Capacity ────────────────────────

/**
 * คำนวณจำนวน carton สูงสุดที่ location รับได้
 *
 * Logic: stack_layer × carton_per_layer
 */
export async function calcMaxCapacity(location_code: string, material_code: string): Promise<number> {
  const { data: loc } = await sl()
    .from("Master_Location")
    .select("stack_layer")
    .eq("location_code", location_code)
    .maybeSingle();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const stackLayer = (loc as any)?.stack_layer ?? 1;
  const { carton_per_layer } = await detectCartonSizeType(material_code);
  return stackLayer * carton_per_layer;
}

// ─── F-07: Suggest Best Location ─────────────────────────

export interface SuggestLocationParams {
  material_code:  string;
  qty_carton:     number;
  allowed_zones?: string[];
  movement_type?: "PUT" | "PICK";
}

export interface SuggestedLocation extends LocationDetail {
  max_capacity:    number;
  remaining:       number;
  has_same_mat:    boolean;
  validation_pass: boolean;
}

// ── internal helpers ──────────────────────────────────────

interface MaterialInfo {
  fda_category_code: string | null;
  fda_category_desc: string | null;
}

async function getMaterialInfo(material_code: string): Promise<MaterialInfo> {
  const { data } = await getSupabase()
    .from("Master_Product")
    .select("fda_category_code, fda_category_desc")
    .eq("material_code", material_code)
    .maybeSingle();
  return (data as MaterialInfo | null) ?? { fda_category_code: null, fda_category_desc: null };
}

async function getAllowedZoneCodesForFda(fda_category_code: string | null): Promise<string[] | null> {
  if (!fda_category_code) return null;
  const { data } = await sl()
    .from("Master_Drug_Zone")
    .select("allowed_zone_code")
    .eq("fda_category_code", fda_category_code)
    .eq("is_active", true);
  if (!data || (data as unknown[]).length === 0) return null;
  return (data as { allowed_zone_code: string }[]).map(r => r.allowed_zone_code);
}

// ── main ──────────────────────────────────────────────────

export async function suggestBestLocation(params: SuggestLocationParams): Promise<SuggestedLocation[]> {
  const { material_code, qty_carton, allowed_zones, movement_type = "PUT" } = params;

  const [matInfo, { carton_per_layer }, { data: rawLocs }] = await Promise.all([
    getMaterialInfo(material_code),
    detectCartonSizeType(material_code),
    sl().from("Master_Location").select("*").eq("status", "ACTIVE"),
  ]);

  const [allowedZoneCodes, { data: balanceRows }] = await Promise.all([
    getAllowedZoneCodesForFda(matInfo.fda_category_code),
    getSupabase().from("inventory_balance").select("location_code, material_code, qty_carton").gt("qty_carton", 0),
  ]);

  const locs = (rawLocs ?? []) as Array<Record<string, unknown>>;

  const balMap = new Map<string, number>();
  const matMap = new Map<string, boolean>();
  for (const b of (balanceRows ?? []) as Array<{ location_code: string; material_code: string; qty_carton: number }>) {
    balMap.set(b.location_code, (balMap.get(b.location_code) ?? 0) + (b.qty_carton ?? 0));
    if (b.material_code === material_code) matMap.set(b.location_code, true);
  }

  const { data: typeRows } = await sl().from("Master_Location_Type").select("id, location_type_desc");
  const { data: zoneRows } = await sl().from("Master_Location_Zone").select("id, location_zone_code, location_zone_desc");

  const typeMap = new Map<string, string | null>((typeRows ?? []).map((t: Record<string, unknown>) => [t.id as string, t.location_type_desc as string | null]));
  const zoneMap = new Map<string, { code: string | null; desc: string | null }>((zoneRows ?? []).map((z: Record<string, unknown>) => [z.id as string, { code: z.location_zone_code as string | null, desc: z.location_zone_desc as string | null }]));

  const results: SuggestedLocation[] = [];

  for (const raw of locs) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const loc = raw as any;
    const locationCode    = loc.location_code as string;
    const locationTypeDesc = typeMap.get(loc.location_type_id ?? "") ?? null;
    const zoneInfo        = zoneMap.get(loc.location_zone_id ?? "") ?? { code: null, desc: null };

    if (allowed_zones && allowed_zones.length > 0) {
      if (!zoneInfo.code || !allowed_zones.includes(zoneInfo.code)) continue;
    }

    const stackLayer   = (loc.stack_layer as number | undefined) ?? 1;
    const max_capacity = stackLayer * carton_per_layer;
    const currentQty   = balMap.get(locationCode) ?? 0;
    const remaining    = max_capacity - currentQty;

    if (movement_type === "PUT" && remaining < qty_carton) continue;

    const locDetail: LocationDetail = {
      ...(loc as unknown as LocationDetail),
      location_type_desc: locationTypeDesc,
      location_zone_desc: zoneInfo.desc,
      total_qty_carton:   currentQty,
      material_count:     0,
    };

    const validation = await validateMove({
      material_code,
      batch_no:    null,
      qty_carton:  qty_carton,
      location_to: locationCode,
      movement_type,
    });

    const validation_pass = validation.overall !== "BLOCK";

    results.push({
      ...locDetail,
      max_capacity,
      remaining,
      has_same_mat:     matMap.get(locationCode) ?? false,
      validation_pass,
    });
  }

  results.sort((a, b) => {
    if (a.validation_pass !== b.validation_pass) return a.validation_pass ? -1 : 1;
    if (a.has_same_mat   !== b.has_same_mat)    return a.has_same_mat    ? -1 : 1;
    if (b.remaining      !== a.remaining)        return b.remaining - a.remaining;
    return (a.total_qty_carton ?? 0) - (b.total_qty_carton ?? 0);
  });

  return results;
}
