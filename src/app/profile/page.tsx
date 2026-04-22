"use client"
import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { ArrowLeft, LogOut, Loader2, Save, KeyRound, User, Palette } from "lucide-react"
import toast from "react-hot-toast"
import AppLayout from "@/components/layout/AppLayout"
import { THEMES, useTheme } from "@/context/ThemeContext"
import type { WarehouseUser } from "@/types"

export default function ProfilePage() {
  const router = useRouter()

  const [user, setUser]           = useState<WarehouseUser | null>(null)
  const [loading, setLoading]     = useState(true)

  // Edit name
  const [userName, setUserName]   = useState("")
  const [savingName, setSavingName] = useState(false)

  // Change password
  const [currentPwd, setCurrentPwd] = useState("")
  const [newPwd, setNewPwd]         = useState("")
  const [confirmPwd, setConfirmPwd] = useState("")
  const [savingPwd, setSavingPwd]   = useState(false)

  // Logout
  const [loggingOut, setLoggingOut] = useState(false)
  const { theme, setTheme } = useTheme()

  useEffect(() => {
    fetch("/api/auth/me", { credentials: "include" })
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (!data || data.error) { router.push("/login"); return }
        setUser(data)
        setUserName(data.user_name ?? "")
        setLoading(false)
      })
  }, [router])

  const handleSaveName = async () => {
    if (!userName.trim()) { toast.error("กรุณากรอกชื่อผู้ใช้"); return }
    setSavingName(true)
    const res = await fetch("/api/auth/me", {
      method:  "PATCH",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ user_name: userName.trim() }),
    })
    setSavingName(false)
    if (!res.ok) {
      const d = await res.json()
      toast.error(d.error ?? "บันทึกไม่สำเร็จ")
    } else {
      setUser(prev => prev ? { ...prev, user_name: userName.trim() } : prev)
      toast.success("บันทึกชื่อผู้ใช้เรียบร้อย")
    }
  }

  const handleSavePassword = async () => {
    if (!currentPwd)         { toast.error("กรุณากรอกรหัสผ่านปัจจุบัน"); return }
    if (!newPwd)             { toast.error("กรุณากรอกรหัสผ่านใหม่"); return }
    if (newPwd.length < 8)   { toast.error("รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร"); return }
    if (newPwd !== confirmPwd){ toast.error("รหัสผ่านไม่ตรงกัน"); return }
    setSavingPwd(true)
    const res = await fetch("/api/auth/me", {
      method:  "PATCH",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ current_password: currentPwd, new_password: newPwd }),
    })
    setSavingPwd(false)
    const data = await res.json()
    if (!res.ok) {
      toast.error(data.error ?? "เปลี่ยนรหัสผ่านไม่สำเร็จ")
    } else {
      setCurrentPwd(""); setNewPwd(""); setConfirmPwd("")
      toast.success("เปลี่ยนรหัสผ่านเรียบร้อย")
    }
  }

  const handleLogout = async () => {
    setLoggingOut(true)
    await fetch("/api/auth/logout", { method: "POST" })
    router.push("/login")
  }

  if (loading) {
    return (
      <AppLayout>
        <div className="flex items-center justify-center py-20">
          <Loader2 size={24} className="animate-spin text-[var(--text3)]" />
        </div>
      </AppLayout>
    )
  }

  const avatarLetter = user?.email ? user.email[0].toUpperCase() : "?"

  return (
    <AppLayout>
      <div className="max-w-lg mx-auto space-y-6">

        <div className="flex items-center gap-3">
          <button onClick={() => router.back()} className="p-2 rounded-lg text-[var(--text2)] hover:text-[var(--text1)] hover:bg-[var(--surface)] transition-colors">
            <ArrowLeft size={18} />
          </button>
          <h1 className="text-[var(--text1)] font-semibold text-lg">บัญชีผู้ใช้</h1>
        </div>

        {/* Avatar */}
        <div className="flex flex-col items-center gap-3 py-6">
          <div className="w-20 h-20 rounded-full bg-[var(--brand-20)] border-2 border-[var(--brand-30)] flex items-center justify-center text-[var(--brand)] text-3xl font-bold select-none">
            {avatarLetter}
          </div>
          <div className="text-center">
            <div className="text-[var(--text1)] font-semibold text-base">
              {user?.user_name || user?.email?.split("@")[0] || "—"}
            </div>
            <div className="text-[var(--text3)] text-sm mt-0.5">{user?.email}</div>
            <div className="mt-1">
              <span className="badge border bg-[var(--brand-15)] text-[var(--brand)] border-[var(--brand-25)] text-xs">
                {user?.role_name ?? user?.role_code ?? "—"}
              </span>
            </div>
          </div>
        </div>

        {/* User info */}
        <div className="card p-5 space-y-4">
          <div className="flex items-center gap-2 text-[var(--text1)] font-medium text-sm">
            <User size={15} className="text-[var(--brand)]" />
            ข้อมูลผู้ใช้
          </div>

          <div className="space-y-1.5">
            <label className="label">ชื่อแสดง</label>
            <input
              type="text"
              value={userName}
              onChange={e => setUserName(e.target.value)}
              placeholder="ชื่อ-นามสกุล หรือชื่อเล่น"
              className="inp"
              disabled={savingName}
            />
          </div>

          <div className="space-y-1">
            <label className="label">อีเมล</label>
            <div className="inp bg-[var(--surface)] text-[var(--text2)] cursor-default select-all text-sm">
              {user?.email}
            </div>
          </div>

          {user && (
            <div className="space-y-1">
              <label className="label">สถานะบัญชี</label>
              <span className={`badge ${user.is_active ? "badge-success" : "badge-danger"}`}>
                {user.is_active ? "ใช้งานอยู่" : "ปิดใช้งาน"}
              </span>
            </div>
          )}

          <button onClick={handleSaveName} disabled={savingName} className="btn btn-primary gap-2 disabled:opacity-50">
            {savingName ? <><Loader2 size={14} className="animate-spin" /> กำลังบันทึก…</> : <><Save size={14} /> บันทึกชื่อ</>}
          </button>
        </div>

        {/* Change password */}
        <div className="card p-5 space-y-4">
          <div className="flex items-center gap-2 text-[var(--text1)] font-medium text-sm">
            <KeyRound size={15} className="text-[var(--brand)]" />
            เปลี่ยนรหัสผ่าน
          </div>

          <div className="space-y-1.5">
            <label className="label">รหัสผ่านปัจจุบัน</label>
            <input type="password" value={currentPwd} onChange={e => setCurrentPwd(e.target.value)} placeholder="••••••••" autoComplete="current-password" className="inp" disabled={savingPwd} />
          </div>

          <div className="space-y-1.5">
            <label className="label">รหัสผ่านใหม่</label>
            <input type="password" value={newPwd} onChange={e => setNewPwd(e.target.value)} placeholder="อย่างน้อย 8 ตัวอักษร" autoComplete="new-password" className="inp" disabled={savingPwd} />
          </div>

          <div className="space-y-1.5">
            <label className="label">ยืนยันรหัสผ่านใหม่</label>
            <input type="password" value={confirmPwd} onChange={e => setConfirmPwd(e.target.value)} placeholder="••••••••" autoComplete="new-password" className="inp" disabled={savingPwd} />
          </div>

          <button onClick={handleSavePassword} disabled={savingPwd || !newPwd || !confirmPwd || !currentPwd} className="btn btn-primary gap-2 disabled:opacity-50">
            {savingPwd ? <><Loader2 size={14} className="animate-spin" /> กำลังเปลี่ยน…</> : <><Save size={14} /> บันทึกรหัสผ่าน</>}
          </button>
        </div>

        {/* Theme */}
        <div className="card p-5 space-y-4">
          <div className="flex items-center gap-2 text-[var(--text1)] font-medium text-sm">
            <Palette size={15} className="text-[var(--brand)]" />
            ธีม
          </div>
          <div className="grid grid-cols-3 gap-2">
            {THEMES.map(t => (
              <button key={t.id} onClick={() => setTheme(t.id)}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm transition-colors ${
                  theme === t.id
                    ? "border-[var(--brand)] bg-[var(--brand-10)] text-[var(--brand)]"
                    : "border-[var(--border)] text-[var(--text2)] hover:border-[var(--borderhi)]"
                }`}>
                <span className="relative w-5 h-5 shrink-0">
                  <span className="absolute inset-0 rounded-full" style={{ background: t.bg, border: "1px solid rgba(255,255,255,.15)" }} />
                  <span className="absolute right-0 bottom-0 w-2.5 h-2.5 rounded-full" style={{ background: t.brand }} />
                </span>
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Logout */}
        <div className="card p-5">
          <button onClick={handleLogout} disabled={loggingOut} className="btn btn-danger w-full justify-center gap-2 py-3 disabled:opacity-50">
            {loggingOut ? <><Loader2 size={14} className="animate-spin" /> กำลังออกจากระบบ…</> : <><LogOut size={14} /> ออกจากระบบ</>}
          </button>
        </div>

      </div>
    </AppLayout>
  )
}
