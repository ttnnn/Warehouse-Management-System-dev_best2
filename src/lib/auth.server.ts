import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";

const SECRET = process.env.AUTH_SECRET ?? "change-this-secret-in-production";
export const COOKIE_NAME = "wms_token";
export const EXPIRE_DAYS = 4 / 24; // 4 hours

const COOKIE_OPTS = {
  httpOnly: true,
  secure:   process.env.NODE_ENV === "production" && process.env.HTTPS === "true",
  sameSite: "lax" as const,
  path:     "/",
  maxAge:   EXPIRE_DAYS * 86400,
};

// ─── Password ─────────────────────────────────────────────

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  try {
    const [salt, hash] = stored.split(":");
    const derived = scryptSync(password, salt, 64);
    return timingSafeEqual(Buffer.from(hash, "hex"), derived);
  } catch {
    return false;
  }
}

// ─── JWT ──────────────────────────────────────────────────

export interface TokenPayload {
  id:        string;
  email:     string;
  role_code: string;
  exp:       number;
}

function b64url(str: string): string {
  return Buffer.from(str).toString("base64url");
}

export function signToken(payload: Omit<TokenPayload, "exp">): string {
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const exp    = Math.floor(Date.now() / 1000) + EXPIRE_DAYS * 86400;
  const body   = b64url(JSON.stringify({ ...payload, exp }));
  const sig    = createHmac("sha256", SECRET)
    .update(`${header}.${body}`)
    .digest("base64url");
  return `${header}.${body}.${sig}`;
}

export function verifyToken(token: string): TokenPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expected = createHmac("sha256", SECRET)
      .update(`${header}.${body}`)
      .digest("base64url");
    if (!timingSafeEqual(Buffer.from(sig, "base64url"), Buffer.from(expected, "base64url"))) return null;
    const payload = JSON.parse(Buffer.from(body, "base64url").toString()) as TokenPayload;
    if (payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

// ─── Cookie helpers ───────────────────────────────────────

/** ใช้กับ NextResponse โดยตรง (Route Handlers) */
export function setResponseCookie(res: NextResponse, token: string): NextResponse {
  res.cookies.set(COOKIE_NAME, token, COOKIE_OPTS);
  return res;
}

export function clearResponseCookie(res: NextResponse): NextResponse {
  res.cookies.set(COOKIE_NAME, "", { ...COOKIE_OPTS, maxAge: 0 });
  return res;
}

/** อ่าน token จาก request cookie (Server Components / Route Handlers) */
export function getTokenFromCookies(): TokenPayload | null {
  const token = cookies().get(COOKIE_NAME)?.value;
  if (!token) return null;
  return verifyToken(token);
}
