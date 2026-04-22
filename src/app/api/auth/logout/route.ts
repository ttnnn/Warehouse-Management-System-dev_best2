import { NextResponse } from "next/server";
import { clearResponseCookie } from "@/lib/auth.server";

export async function POST() {
  const res = NextResponse.json({ ok: true });
  return clearResponseCookie(res);
}
