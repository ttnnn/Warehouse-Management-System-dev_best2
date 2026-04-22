"use client"
import { useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Eye, EyeOff, Warehouse, AlertCircle, Loader2 } from "lucide-react"

export default function RegisterPage() {
  const router = useRouter()
  const [email, setEmail]         = useState("")
  const [userName, setUserName]   = useState("")
  const [password, setPassword]   = useState("")
  const [confirm, setConfirm]     = useState("")
  const [showPwd, setShowPwd]     = useState(false)
  const [error, setError]         = useState("")
  const [loading, setLoading]     = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email.trim() || !password) { setError("กรุณากรอกข้อมูลให้ครบ"); return }
    if (password.length < 8)        { setError("รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร"); return }
    if (password !== confirm)        { setError("รหัสผ่านไม่ตรงกัน"); return }
    setLoading(true); setError("")

    const res = await fetch("/api/auth/register", {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ email: email.trim(), password, user_name: userName.trim() || undefined }),
    })
    const data = await res.json()
    if (!res.ok) { setError(data.error ?? "สมัครบัญชีไม่สำเร็จ"); setLoading(false); return }
    router.push("/")
    router.refresh()
  }

  return (
    <div className="min-h-dvh bg-[var(--bg)] flex items-center justify-center p-4">
      <div className="w-full max-w-sm space-y-6">
        {/* Brand */}
        <div className="text-center space-y-3">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-[var(--brand-20)] border border-[var(--brand-30)]">
            <Warehouse size={30} className="text-[var(--brand)]" />
          </div>
          <div>
            <div className="font-bold text-2xl text-[var(--text1)] tracking-tight">WMS</div>
            <div className="text-[var(--text3)] text-sm mt-0.5">สร้างบัญชีผู้ใช้</div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="card p-6 space-y-4">
          <h2 className="text-[var(--text1)] font-semibold">สมัครสมาชิก</h2>

          {error && (
            <div className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
              <AlertCircle size={15} className="shrink-0" />
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="label">อีเมล *</label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="user@company.com"
              autoComplete="email"
              className="inp"
              disabled={loading}
            />
          </div>

          <div className="space-y-1.5">
            <label className="label">ชื่อแสดง (ไม่บังคับ)</label>
            <input
              type="text"
              value={userName}
              onChange={e => setUserName(e.target.value)}
              placeholder="ชื่อ-นามสกุล หรือชื่อเล่น"
              autoComplete="name"
              className="inp"
              disabled={loading}
            />
          </div>

          <div className="space-y-1.5">
            <label className="label">รหัสผ่าน * (อย่างน้อย 8 ตัวอักษร)</label>
            <div className="relative">
              <input
                type={showPwd ? "text" : "password"}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="new-password"
                className="inp pr-10"
                disabled={loading}
              />
              <button
                type="button"
                onClick={() => setShowPwd(v => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text3)] hover:text-[var(--text2)] p-1"
              >
                {showPwd ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="label">ยืนยันรหัสผ่าน *</label>
            <input
              type="password"
              value={confirm}
              onChange={e => setConfirm(e.target.value)}
              placeholder="••••••••"
              autoComplete="new-password"
              className="inp"
              disabled={loading}
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn btn-primary w-full py-3 text-sm justify-center disabled:opacity-50"
          >
            {loading
              ? <><Loader2 size={15} className="animate-spin" /> กำลังสมัคร…</>
              : "สมัครสมาชิก"
            }
          </button>
        </form>

        <p className="text-center text-[var(--text3)] text-sm">
          มีบัญชีแล้ว?{" "}
          <Link href="/login" className="text-[var(--brand)] hover:underline">
            เข้าสู่ระบบ
          </Link>
        </p>
      </div>
    </div>
  )
}
