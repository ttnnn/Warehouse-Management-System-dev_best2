import { NextRequest, NextResponse } from "next/server";
import { getSupabaseRouteClient } from "@/lib/supabase";
import type { ValidationContext } from "@/types";

// POST /api/validate-move — requires authenticated session
export async function POST(req: NextRequest) {
  try {
    // ── 1. Auth check ─────────────────────────────────────────
    const supabase = getSupabaseRouteClient(req);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // ── 2. Parse & validate body ──────────────────────────────
    const ctx: ValidationContext = await req.json();

    if (!ctx.material_code || !ctx.location_to) {
      return NextResponse.json(
        { error: "material_code and location_to are required" },
        { status: 400 }
      );
    }

    // ── 3. Sanitize inputs (prevent wildcard abuse / oversized strings) ──
    const locationTo = String(ctx.location_to).trim().slice(0, 10);
    const movementType = ctx.movement_type === "PUT" ? "PUT" : "PICK";

    // ── 4. Query rules (use same client — already auth-verified) ─
    const { data: rules, error } = await supabase
      .from("master_location_rule")
      .select("rule_code, severity, params, priority, apply_on")
      .eq("location_code", locationTo)
      .eq("is_active", true)
      .in("apply_on", [movementType, "ALL"])
      .order("priority", { ascending: true });

    if (error) {
      // ไม่ leak internal error ออกไป
      console.error("[validate-move]", error.message);
      return NextResponse.json({ error: "Internal server error" }, { status: 500 });
    }

    return NextResponse.json({
      location_to: locationTo,
      rule_count:  rules?.length ?? 0,
      rules:       rules ?? [],
    });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
