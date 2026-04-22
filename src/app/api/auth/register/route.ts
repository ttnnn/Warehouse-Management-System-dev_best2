import { NextRequest, NextResponse } from "next/server";
import { hashPassword, signToken, setResponseCookie } from "@/lib/auth.server";
import { getSupabase } from "@/lib/supabase";

export async function POST(req: NextRequest) {
  try {
    const { email, password, user_name } = await req.json();

    if (!email || !password) {
      return NextResponse.json(
        { error: "กรุณากรอกข้อมูลให้ครบ" },
        { status: 400 }
      );
    }

    if (password.length < 8) {
      return NextResponse.json(
        { error: "รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร" },
        { status: 400 }
      );
    }

    const normalEmail = email.trim().toLowerCase();

    // check duplicate
    const { data: existing, error: checkError } = await getSupabase("storage_location")
      .from("Warehouse_User")
      .select("id")
      .eq("email", normalEmail)
      .maybeSingle();

    if (checkError) {
      console.error("CHECK USER ERROR:", checkError);
      return NextResponse.json(
        { error: "ตรวจสอบผู้ใช้ล้มเหลว" },
        { status: 500 }
      );
    }

    if (existing) {
      return NextResponse.json(
        { error: "อีเมลนี้มีในระบบแล้ว" },
        { status: 409 }
      );
    }

    // hash password
    const password_hash = hashPassword(password);

    // create user
    const { data: newUser, error: insertError } = await getSupabase("storage_location")
      .from("Warehouse_User")
      .insert({
        email: normalEmail,
        user_name: user_name?.trim() || null,
        password_hash,
        role_code: "operator",
        is_active: true,
      })
      .select("id, email, role_code")
      .single();

    if (insertError || !newUser) {
      console.error("REGISTER ERROR:", insertError);
      return NextResponse.json(
        { error: "สมัครบัญชีไม่สำเร็จ" },
        { status: 500 }
      );
    }

    // create jwt
    const token = signToken({
      id: newUser.id,
      email: newUser.email,
      role_code: newUser.role_code ?? "operator",
    });

    const res = NextResponse.json({ ok: true, user: newUser });
    return setResponseCookie(res, token);

  } catch (err) {
    console.error("UNEXPECTED ERROR:", err);
    return NextResponse.json(
      { error: "เกิดข้อผิดพลาดของระบบ" },
      { status: 500 }
    );
  }
}