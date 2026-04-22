"use client";
import { useState } from "react";
import { ArrowLeft, Save, ClipboardCheck, CheckCircle2, ChevronDown, ChevronRight, ChevronUp, Search } from "lucide-react";
import Link from "next/link";
import AppLayout from "@/components/layout/AppLayout";
import { PageHeader, Field, LoadingSkeleton, DatePicker } from "@/components/ui";
import { useGoodsReceiptInputs, useCreateGoodsReceiptInput } from "@/hooks/useWMS";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { formatDateTime } from "@/lib/utils";

// ─── Thai time helpers ────────────────────────────────────

/** วันที่ปัจจุบันตามเวลาไทย → YYYY-MM-DD */
function thaiToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());
}

/** เวลาปัจจุบันตามเวลาไทย → HH:MM */
function thaiNowTime(): string {
  return new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok",
    hour:     "2-digit",
    minute:   "2-digit",
    hour12:   false,
  }).format(new Date()).replace(".", ":").slice(0, 5);
}

// ─── Custom Date Input (DD/MM/YYYY) ──────────────────────


// ─── Custom Time Input (HH : MM) — no AM/PM ──────────────

function TimeInputTH({
  value, onChange, disabled,
}: {
  value: string;
  onChange: (hhmm: string) => void;
  disabled?: boolean;
}) {
  const [hh, mm] = value ? value.split(":") : ["", ""];

  const pad = (n: string) => n.padStart(2, "0");

  return (
    <div className="inp h-11 flex items-center gap-0 p-0 overflow-hidden">
      <input
        type="number"
        min={0} max={23}
        placeholder="HH"
        value={hh}
        disabled={disabled}
        onChange={e => {
          const h = Math.min(23, Math.max(0, +e.target.value));
          onChange(`${pad(String(h))}:${mm || "00"}`);
        }}
        className="w-full bg-transparent text-center outline-none py-2 px-2 font-mono
                   [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none
                   [&::-webkit-inner-spin-button]:appearance-none"
      />
      <span className="text-[var(--text3)] font-mono text-lg select-none">:</span>
      <input
        type="number"
        min={0} max={59}
        placeholder="MM"
        value={mm}
        disabled={disabled}
        onChange={e => {
          const m = Math.min(59, Math.max(0, +e.target.value));
          onChange(`${hh || "00"}:${pad(String(m))}`);
        }}
        className="w-full bg-transparent text-center outline-none py-2 px-2 font-mono
                   [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none
                   [&::-webkit-inner-spin-button]:appearance-none"
      />
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────

const blankForm = () => ({
  material_doc:  "",
  posting_date:  thaiToday(),
  cleaned:       true,
  received_time: thaiNowTime(),
});

export default function GoodsReceiptInputPage() {
  const { data: records = [], isLoading } = useGoodsReceiptInputs();
  const create = useCreateGoodsReceiptInput();

  const { user } = useCurrentUser();
  const [form, setForm]           = useState(blankForm);
  const [submitted, setSubmitted] = useState(false);
  const [expanded, setExpanded]   = useState<Set<string>>(new Set());
  const [histSearch, setHistSearch] = useState("");
  const [histFilter, setHistFilter] = useState<"all"|"pass"|"fail">("all");
  const [histDate, setHistDate]     = useState("");
  const [showAll, setShowAll]       = useState(false);

  const todayISO   = thaiToday();
  const thisMonth  = todayISO.slice(0, 7); // YYYY-MM

  const countToday  = records.filter(r => r.posting_date === todayISO).length;
  const countMonth  = records.filter(r => r.posting_date?.startsWith(thisMonth)).length;
  const countPass   = records.filter(r => r.cleaned === true).length;
  const countFail   = records.filter(r => r.cleaned === false).length;

  const toggleExpand = (id: string) =>
    setExpanded(prev => { const s = new Set(prev); s.has(id) ? s.delete(id) : s.add(id); return s; });

  const handleSubmit = async () => {
    if (!form.material_doc.trim() || !form.posting_date) return;
    const { error } = await create.mutateAsync({
      material_doc:  form.material_doc.trim(),
      posting_date:  form.posting_date,
      cleaned:       form.cleaned,
      received_time: form.received_time || "",
      created_by:    user?.email ?? undefined,
    });
    if (!error) {
      setSubmitted(true);
      setTimeout(() => {
        setForm(blankForm());
        setSubmitted(false);
      }, 1500);
    }
  };

  return (
    <AppLayout>
      <div className="animate-in max-w-lg mx-auto">
        <Link href="/" className="btn btn-ghost text-xs mb-3 -ml-1 inline-flex items-center gap-1 md:hidden">
          <ArrowLeft size={14}/> Back
        </Link>

        <PageHeader
          title="Goods Receipt"
          subtitle="ตรวจรับสินค้า — บันทึกข้อมูลเพิ่มจาก MIGO"
        />

        {/* Dashboard */}
        <div className="grid grid-cols-4 gap-2 mb-6">
          <div className="card p-3 text-center">
            <div className="text-[10px] text-[var(--text3)] mb-1">วันนี้</div>
            <div className="text-xl font-bold font-mono text-[var(--text1)]">{countToday}</div>
          </div>
          <div className="card p-3 text-center">
            <div className="text-[10px] text-[var(--text3)] mb-1">เดือนนี้</div>
            <div className="text-xl font-bold font-mono text-[var(--text1)]">{countMonth}</div>
          </div>
          <div className="card p-3 text-center">
            <div className="text-[10px] text-[var(--ok)] mb-1">ผ่าน</div>
            <div className="text-xl font-bold font-mono text-[var(--ok)]">{countPass}</div>
          </div>
          <div className="card p-3 text-center">
            <div className="text-[10px] text-[var(--fail)] mb-1">ไม่ผ่าน</div>
            <div className="text-xl font-bold font-mono text-[var(--fail)]">{countFail}</div>
          </div>
        </div>

        {/* Form card */}
        <div className="card p-5 space-y-4 mb-6">
          <div className="flex items-center gap-2 mb-1">
            <ClipboardCheck size={16} className="text-[var(--brand)]"/>
            <span className="text-sm font-semibold text-[var(--text1)]">บันทึกการรับสินค้า</span>
          </div>

          <Field label="เลขที่การรับเข้า" required>
            <input
              className="inp font-mono"
              placeholder="เช่น 5000012345"
              maxLength={10}
              value={form.material_doc}
              onChange={e =>
                setForm(f => ({
                  ...f,
                  material_doc: e.target.value.replace(/[^0-9]/g, "").slice(0, 10)
                }))
              }
              disabled={create.isPending || submitted}
            />
          </Field>

          <Field label="วัน/เดือน/ปี (Posting Date)" required>
            <DatePicker
              value={form.posting_date}
              onChange={v => setForm(f => ({ ...f, posting_date: v }))}
              disabled={create.isPending || submitted}
            />
          </Field>
          
{/* 
<Field label={label} required={required}>
      <div className="relative">
        <input
          type="date"
          value={value || ""}                    // ใช้ค่า ISO กับ native date picker
          onChange={handleDateChange}
          disabled={disabled}
          className="inp font-mono tracking-wide w-full
                     [color-scheme:dark] dark:bg-[#1f2937] dark:text-white"
        />

        {/* แสดงผลแบบไทยทับด้านบน (เพื่อให้ผู้ใช้เห็น DD/MM/YYYY) */}
        {/* <div className="pointer-events-none absolute inset-0 flex items-center px-4 font-mono tracking-wide text-[15px] text-gray-300">
          {displayValue || "DD/MM/YYYY"}
        </div>
      </div>
    </Field> */} 


          <Field label="ความสะอาด (Cleaned)">
            <div className="flex gap-2">
              {([{ v: true, label: "ผ่าน" }, { v: false, label: "ไม่ผ่าน" }] as const).map(({ v, label }) => (
                <button
                  key={String(v)}
                  type="button"
                  disabled={create.isPending || submitted}
                  onClick={() => setForm(f => ({ ...f, cleaned: v }))}
                  className={`flex-1 h-11 rounded-lg border text-sm font-medium transition-colors ${
                    form.cleaned === v
                      ? v
                        ? "bg-[var(--ok-bg)] text-[var(--ok)] border-[var(--ok-border)]"
                        : "bg-[var(--fail-bg)] text-[var(--fail)] border-[var(--fail-border)]"
                      : "bg-transparent text-[var(--text2)] border-[var(--border)] hover:border-[var(--borderhi)]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </Field>


          <Field label="เวลาที่รถมาถึง (Received Time)">
            <TimeInputTH
              value={form.received_time}
              onChange={v => setForm(f => ({ ...f, received_time: v }))}
              disabled={create.isPending || submitted}
            />
          </Field>

          <button
            className="btn btn-primary w-full py-3 flex items-center justify-center gap-2 disabled:opacity-40"
            onClick={handleSubmit}
            disabled={create.isPending || submitted || !form.material_doc.trim() || !form.posting_date}
          >
            {submitted ? (
              <><CheckCircle2 size={16}/> บันทึกแล้ว</>
            ) : create.isPending ? (
              "กำลังบันทึก…"
            ) : (
              <><Save size={16}/> บันทึก</>
            )}
          </button>
        </div>

        {/* History */}
        <div>
          <div className="text-[11px] font-semibold text-[var(--text3)] uppercase tracking-wider mb-3">
            รายการล่าสุด
          </div>

          {/* Search + Filter */}
          <div className="card p-3 space-y-2 mb-3">
            {/* Row 1: date + search */}
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <DatePicker
                  value={histDate}
                  onChange={v => { setHistDate(v); setShowAll(false); }}
                  placeholder="วัน/เดือน/ปี"
                />
              </div>
              <div className="relative flex-1">
                <input
                  className="inp text-sm w-full pr-8"
                  placeholder="กรอกเลขที่การรับเข้า..."
                  value={histSearch}
                  onChange={e => { setHistSearch(e.target.value); setShowAll(true); }}
                />
                <Search size={13} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text3)] pointer-events-none" />
              </div>
            </div>
            {/* Row 2: สถานะ */}
            <div>
              <div className="text-xs text-[var(--text3)] mb-1">สถานะ</div>
              <div className="flex gap-2">
                {(["all","pass","fail"] as const).map(v => (
                  <button
                    key={v}
                    onClick={() => setHistFilter(v)}
                    className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                      histFilter === v
                        ? "bg-[var(--ok-bg)] text-[var(--ok)] border border-[var(--ok-border)]"
                        : "bg-[var(--surface)] text-[var(--text2)] hover:bg-[var(--surface-hi)]"
                    }`}
                  >
                    {v === "all" ? "ทั้งหมด" : v === "pass" ? "ผ่าน" : "ไม่ผ่าน"}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {(() => {
            const filtered = records.filter(r => {
              if (histFilter === "pass" && !r.cleaned) return false;
              if (histFilter === "fail" && r.cleaned !== false) return false;
              if (histSearch && !(r.material_doc ?? "").toLowerCase().includes(histSearch.toLowerCase())) return false;
              if (histDate && r.posting_date !== histDate) return false;
              return true;
            });
            const displayed = showAll ? filtered : filtered.slice(0, 5);
            return isLoading ? (
            <LoadingSkeleton rows={3}/>
          ) : filtered.length === 0 ? (
            <div className="text-sm text-[var(--text3)] text-center py-8">ไม่พบรายการ</div>
          ) : (
            <>
            <div className="card overflow-hidden divide-y divide-[var(--border)]">
              {displayed.map(r => (
                <div key={r.id}>
                  {/* Summary row */}
                  <button
                    className="w-full text-left px-4 py-3 hover:bg-[var(--surface)] transition-colors flex items-center gap-3"
                    onClick={() => toggleExpand(r.id)}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-sm font-semibold text-[var(--text1)]">{r.material_doc ?? "—"}</span>
                        <span className={`badge border text-[10px] ${
                          r.cleaned
                            ? "bg-[var(--ok-bg)] text-[var(--ok)] border-[var(--ok-border)]"
                            : "bg-[var(--fail-bg)] text-[var(--fail)] border-[var(--fail-border)]"
                        }`}>
                          {r.cleaned ? "ผ่าน" : "ไม่ผ่าน"}
                        </span>
                      </div>
                      <div className="text-xs text-[var(--text3)] mt-0.5">
                        {r.posting_date ? r.posting_date.split("-").reverse().join("/") : "—"}
                        {r.received_time ? ` · เวลาที่รถมาถึง ${r.received_time ? new Date(r.received_time).toLocaleTimeString("th-TH", {hour: "2-digit",minute: "2-digit",}) + " น.": "—"}` : ""}
                      </div>
                    </div>
                    {/* <div className="text-[10px] text-[var(--text3)] shrink-0">{r.created_date ? formatDateTime(r.created_date) : ""}</div> */}
                    {expanded.has(r.id)
                      ? <ChevronUp size={13} className="text-[var(--text3)] shrink-0" />
                      : <ChevronDown size={13} className="text-[var(--text3)] shrink-0" />}
                  </button>

                  {/* Detail */}
                  {expanded.has(r.id) && (
                    <div className="bg-[var(--surface)] border-t border-[var(--border)] px-4 py-3 grid grid-cols-2 gap-x-6 gap-y-2 text-xs">
                      <div><span className="text-[var(--text3)]">เลขที่การรับเข้า</span><div className="font-mono text-[var(--brand)] mt-0.5">{r.material_doc ?? "—"}</div></div>
                      <div><span className="text-[var(--text3)]">วัน/เดือน/ปี</span><div className="font-mono text-[var(--text1)] mt-0.5">{r.posting_date ? r.posting_date.split("-").reverse().join("/") : "—"}</div></div>
                      <div><span className="text-[var(--text3)]">ปี</span><div className="font-mono text-[var(--text1)] mt-0.5">{r.year ?? "—"}</div></div>
                      <div><span className="text-[var(--text3)]">เวลาที่รถมาถึง</span><div className="font-mono text-[var(--text1)] mt-0.5">    {r.received_time ? new Date(r.received_time).toLocaleTimeString("th-TH", {hour: "2-digit",minute: "2-digit",}) + " น.": "—"}</div></div>
                      <div><span className="text-[var(--text3)]">ความสะอาด</span>
                        <div className="mt-0.5">
                          <span className={`badge border text-[10px] ${r.cleaned ? "bg-[var(--ok-bg)] text-[var(--ok)] border-[var(--ok-border)]" : "bg-[var(--fail-bg)] text-[var(--fail)] border-[var(--fail-border)]"}`}>
                            {r.cleaned ? "ผ่าน" : "ไม่ผ่าน"}
                          </span>
                        </div>
                      </div>

                      <div><span className="text-[var(--text3)]">บันทึกโดย</span><div className="text-[var(--text1)] mt-0.5 truncate">{r.created_by ?? "—"}</div></div>
                    </div>
                  )}
                </div>
              ))}
            </div>
            {filtered.length > 5 && (
              <button
                className="w-full text-xs text-[var(--brand)] py-2 hover:underline"
                onClick={() => setShowAll(v => !v)}
              >
                {showAll ? "แสดงน้อยลง" : `ดูทั้งหมด ${filtered.length} รายการ`}
              </button>
            )}
            </>
          );
          })()}
        </div>
      </div>
    </AppLayout>
  );
}
