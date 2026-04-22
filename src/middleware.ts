import { NextRequest, NextResponse } from "next/server";

const COOKIE_NAME   = "wms_token";
const PUBLIC_PATHS  = ["/login", "/register", "/api/auth/login", "/api/auth/register"];

/** Decode JWT payload without verifying signature (Edge-safe) */
function decodeToken(raw: string): { role_code?: string; exp?: number } | null {
  try {
    const parts = raw.split(".");
    if (parts.length !== 3) return null;
    const payload = JSON.parse(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/")));
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Allow public paths and static assets
  if (
    PUBLIC_PATHS.some(p => pathname.startsWith(p)) ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api/") ||
    pathname === "/favicon.ico" ||
    pathname === "/manifest.json" ||
    pathname === "/sw.js"
  ) {
    return NextResponse.next();
  }

  const raw   = req.cookies.get(COOKIE_NAME)?.value;
  const token = raw ? decodeToken(raw) : null;

  // Not logged in → redirect to login
  if (!token) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("from", pathname);
    return NextResponse.redirect(url);
  }

  // /admin → admin only
  if (pathname.startsWith("/admin") && token.role_code !== "admin") {
    const url = req.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.png$|.*\\.jpg$|.*\\.svg$).*)"],
};
