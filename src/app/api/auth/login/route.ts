import { NextRequest, NextResponse } from "next/server";
import { verifyPassword, signToken, setResponseCookie } from "@/lib/auth.server";
import { getSupabase } from "@/lib/supabase";

export async function POST(req: NextRequest) {
  const { email, password } = await req.json();

  if (!email || !password)
    return NextResponse.json({ error: "กรุณากรอกข้อมูลให้ครบ" }, { status: 400 });

  const db = getSupabase("storage_location");
  const { data: user } = await db
    .from("Warehouse_User")
    .select("id, email, user_name, password_hash, is_active, role_code")
    .eq("email", email.trim().toLowerCase())
    .maybeSingle();

  if (!user || !user.password_hash)
    return NextResponse.json({ error: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" }, { status: 401 });

  if (!user.is_active)
    return NextResponse.json({ error: "บัญชีนี้ถูกปิดใช้งาน กรุณาติดต่อผู้ดูแลระบบ" }, { status: 403 });

  if (!verifyPassword(password, user.password_hash))
    return NextResponse.json({ error: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" }, { status: 401 });

  const token = signToken({ id: user.id, email: user.email, role_code: user.role_code ?? "operator" });
  const res   = NextResponse.json({ ok: true });
  return setResponseCookie(res, token);
}
