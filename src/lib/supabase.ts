import { createBrowserClient, createServerClient } from '@supabase/ssr'
import type { NextRequest } from 'next/server'

const url         = process.env.NEXT_PUBLIC_SUPABASE_URL!
const anon        = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY!

if (typeof window !== 'undefined' && (!url || !anon)) {
  throw new Error('Missing Supabase env vars')
}

export function getSupabase(schema = "public") {
  const client = createBrowserClient(url, anon, {
    db: { schema },
  })
  return client
}

/**
 * ใช้ใน API Route Handlers (app/api/*) เพื่ออ่าน session จาก cookie
 * ทุก route ที่ต้องการ auth ควรเรียก getUser() จาก client นี้
 */
export function getSupabaseRouteClient(req: NextRequest) {
  return createServerClient(url, anon, {
    cookies: {
      getAll() { return req.cookies.getAll() },
      setAll() {},   // route handlers อ่าน cookie อย่างเดียว — middleware จัดการ refresh
    },
  })
}

/** ทดสอบ connection ของ schema — เรียกใน console หรือ useEffect */
export async function testSchemaConnection(schema = "public") {
  const client = getSupabase(schema)
  console.group(`[Supabase] testing schema: "${schema}"`)
  console.log("URL:", url)
  try {
    const { data, error, status, statusText } = await client
      .from("_test_ping")
      .select("*")
      .limit(1)
    if (error) {
      console.warn("status:", status, statusText)
      console.warn("error code:", error.code)
      if (error.code === "PGRST106") {
        console.error(`❌ Schema "${schema}" ยังไม่ได้ expose`)
      } else if (error.code === "42P01") {
        console.info(`✅ Schema "${schema}" เชื่อมได้`)
      } else {
        console.error("❌ error:", error.message)
      }
    } else {
      console.info(`✅ Schema "${schema}" เชื่อมได้`, data)
    }
  } catch (e) {
    console.error("❌ exception:", e)
  }
  console.groupEnd()
}

/** Server-only: ใช้ service role key สำหรับ API routes (bypass RLS) */
export function getSupabaseAdmin(schema = "public") {
  const client = createBrowserClient(url, serviceRole);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return schema === "public" ? client : (client as any).schema(schema);
}

// Backward compat
export const getSupabaseServer = getSupabase
