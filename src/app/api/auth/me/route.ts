import { NextRequest, NextResponse } from "next/server";
import {
  verifyToken,
  hashPassword,
  verifyPassword,
  signToken,
  setResponseCookie,
  COOKIE_NAME,
} from "@/lib/auth.server";

import { getSupabase } from "@/lib/supabase";

/* ------------------------------------------------ */
/* GET  /api/auth/me */
/* ------------------------------------------------ */

export async function GET(req: NextRequest) {
  const raw = req.cookies.get(COOKIE_NAME)?.value;
  const token = raw ? verifyToken(raw) : null;

  if (!token) {
    return NextResponse.json({ user: null }, { status: 200 });
  }

  const db = getSupabase("storage_location");

  const { data: user } = await db
    .from("Warehouse_User")
    .select("id, email, user_name, is_active, role_code, created_date")
    .eq("id", token.id)
    .maybeSingle();

  if (!user || !user.is_active) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Join role permissions
  const { data: role } = await db
    .from("warehouse_user_with_role")
    .select("role_name, can_putaway, can_pick, can_transfer, can_admin, can_manage_users")
    .eq("id", token.id)
    .maybeSingle();

  return NextResponse.json({ ...user, ...(role ?? {}) });
}

/* ------------------------------------------------ */
/* PATCH  /api/auth/me */
/* ------------------------------------------------ */

export async function PATCH(req: NextRequest) {
  const raw = req.cookies.get(COOKIE_NAME)?.value;
  const token = raw ? verifyToken(raw) : null;

  if (!token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const db = getSupabase("storage_location");

  /* ---------- update username ---------- */

  if (body.user_name !== undefined) {
    const { error } = await db
      .from("Warehouse_User")
      .update({
        user_name: body.user_name?.trim() || null,
      })
      .eq("id", token.id);

    if (error) {
      return NextResponse.json(
        { error: error.message },
        { status: 500 }
      );
    }
  }

  /* ---------- change password ---------- */

  if (body.new_password) {
    if (body.new_password.length < 8) {
      return NextResponse.json(
        { error: "รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร" },
        { status: 400 }
      );
    }

    const { data: user } = await db
      .from("Warehouse_User")
      .select("password_hash")
      .eq("id", token.id)
      .single();

    if (
      !user?.password_hash ||
      !verifyPassword(body.current_password ?? "", user.password_hash)
    ) {
      return NextResponse.json(
        { error: "รหัสผ่านปัจจุบันไม่ถูกต้อง" },
        { status: 400 }
      );
    }

    const { error } = await db
      .from("Warehouse_User")
      .update({
        password_hash: hashPassword(body.new_password),
      })
      .eq("id", token.id);

    if (error) {
      return NextResponse.json(
        { error: error.message },
        { status: 500 }
      );
    }
  }

  /* ---------- refresh token ---------- */

  const { data: updated } = await db
    .from("Warehouse_User")
    .select("id,email,role_code")
    .eq("id", token.id)
    .single();

  const res = NextResponse.json({ ok: true });

  if (updated) {
    const newToken = signToken({
      id: updated.id,
      email: updated.email,
      role_code: updated.role_code ?? "operator",
    });

    setResponseCookie(res, newToken);
  }

  return res;
}