"use client";
import { X, Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import { cn, fdaTagStyle, zoneTagStyle } from "@/lib/utils";
import { useState, useRef, useEffect } from "react";
import {
  format,
  parseISO,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  eachDayOfInterval,
  isSameMonth,
  isSameDay,
  addMonths,
  subMonths,
  addDays,
  isToday,
} from "date-fns";

export function Modal({ open, onClose, title, children, size="md" }: {
  open: boolean; onClose: ()=>void; title: string; children: React.ReactNode; size?: "sm"|"md"|"lg";
}) {
  if (!open) return null;
  const w = { sm:"max-w-sm", md:"max-w-lg", lg:"max-w-2xl" };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose}/>
      <div className={cn("relative card w-full p-6 animate-in shadow-2xl overflow-y-auto max-h-[calc(100dvh-8rem)] md:max-h-[calc(100dvh-2rem)]", w[size])}>
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-display text-lg font-700 text-[var(--text1)]">{title}</h2>
          <button className="btn btn-ghost -mr-1" onClick={onClose}><X size={17}/></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function PageHeader({ title, subtitle, action }: {
  title: string; subtitle?: string; action?: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between mb-6 gap-4">
      <div>
        <h1 className="font-display text-2xl font-800 text-[var(--text1)]">{title}</h1>
        {subtitle && <p className="text-sm text-[var(--text2)] mt-0.5">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function StatCard({ label, value, sub, icon, accent }: {
  label: string; value: string|number; sub?: string; icon?: React.ReactNode; accent?: string;
}) {
  return (
    <div className="card p-3 sm:p-5 flex items-start gap-3">
      {icon && <div className={cn("w-8 h-8 sm:w-10 sm:h-10 rounded-lg flex items-center justify-center shrink-0", accent ?? "bg-[var(--brand-15)]")}>{icon}</div>}
      <div className="min-w-0">
        <div className="text-xs text-[var(--text2)] font-medium mb-1 leading-tight">{label}</div>
        <div className="font-display text-xl sm:text-2xl font-700 text-[var(--text1)]">{value}</div>
        {sub && <div className="text-xs text-[var(--text3)] mt-0.5 leading-tight">{sub}</div>}
      </div>
    </div>
  );
}

export function Spinner({ size=20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className="animate-spin">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" strokeDasharray="31" className="opacity-20"/>
      <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/>
    </svg>
  );
}

export function EmptyState({ icon, title, subtitle, action }: {
  icon?: React.ReactNode; title: string; subtitle?: string; action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center gap-3">
      {icon && <div className="text-[var(--text3)] mb-2">{icon}</div>}
      <div className="text-[var(--text2)] font-medium">{title}</div>
      {subtitle && <div className="text-sm text-[var(--text3)] max-w-xs">{subtitle}</div>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function Field({ label, required, children, error, hint }: {
  label: string; required?: boolean; children: React.ReactNode; error?: string; hint?: string;
}) {
  return (
    <div>
      <label className="label">{label}{required && <span className="text-[var(--fail)] ml-0.5">*</span>}</label>
      {children}
      {hint && <p className="text-xs text-[var(--text3)] mt-1">{hint}</p>}
      {error && <p className="text-xs text-[var(--fail)] mt-1">{error}</p>}
    </div>
  );
}

export function Badge({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("badge", className)}>{children}</span>;
}

export function ValidationBadge({ status }: { status: string }) {
  const cls: Record<string,string> = {
    PASS:    "badge badge-ok",
    WARN:    "badge badge-warn",
    BLOCK:   "badge badge-fail",
    FAIL:    "badge badge-fail",
    PENDING: "badge bg-[var(--surface-hi)] text-[var(--text2)] border-[var(--borderhi)]",
  };
  const label: Record<string,string> = {
    PASS:    "ผ่าน",
    WARN:    "คำเตือน",
    BLOCK:   "บล็อก",
    FAIL:    "ไม่ผ่าน",
    PENDING: "รอ",
  };
  return <span className={cls[status] ?? "badge"}>{label[status] ?? status}</span>;
}

export function SeverityBadge({ severity }: { severity: string }) {
  const cls: Record<string,string> = {
    BLOCK: "badge badge-fail",
    WARN:  "badge badge-warn",
  };
  const label: Record<string,string> = {
    BLOCK: "บล็อก",
    WARN:  "คำเตือน",
  };
  return <span className={cls[severity] ?? "badge"}>{label[severity] ?? severity}</span>;
}

export function StatusBadge({ status }: { status: string }) {
  const key = status?.toUpperCase() ?? "";
  const cls: Record<string,string> = {
    ACTIVE:   "badge badge-ok",
    INACTIVE: "badge bg-[var(--surface-hi)] text-[var(--text2)] border-[var(--borderhi)]",
    BLOCKED:  "badge badge-fail",
  };
  const label: Record<string,string> = {
    ACTIVE:   "ใช้งาน",
    INACTIVE: "ปิดใช้",
    BLOCKED:  "ระงับ",
  };
  return <span className={(cls[key] ?? "badge") + " whitespace-nowrap"}>{label[key] ?? status}</span>;
}

export function MovementBadge({ type }: { type: string | null }) {
  const cls: Record<string,string> = {
    Received: "badge badge-ok",
    Transfer: "badge badge-alert",
    Pick:     "badge badge-warn",
  };
  const label: Record<string,string> = {
    Received: "รับเข้า",
    Transfer: "โอนย้าย",
    Pick:     "หยิบ",
  };
  if (!type) return <span className="badge">—</span>;
  return <span className={cls[type] ?? "badge badge-warn"}>{label[type] ?? type}</span>;
}

export { RoleGuard } from "./RoleGuard";

export function DatePicker({
  value,
  onChange,
  disabled,
  placeholder = "วัน/เดือน/ปี",
}: {
  value: string;
  onChange: (iso: string) => void;
  disabled?: boolean;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(() => value ? parseISO(value) : new Date());
  const ref = useRef<HTMLDivElement>(null);

  const selectedDate = value ? parseISO(value) : null;
  const displayValue = selectedDate ? format(selectedDate, "dd/MM/yyyy") : "";

  // Build 6-week grid (Sun–Sat)
  const monthStart = startOfMonth(currentMonth);
  const gridStart = startOfWeek(monthStart, { weekStartsOn: 0 });
  const gridEnd   = addDays(gridStart, 41);
  const days      = eachDayOfInterval({ start: gridStart, end: gridEnd });

  const handleDateSelect = (date: Date) => {
    onChange(format(date, "yyyy-MM-dd"));
    setOpen(false);
  };

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        className="inp flex items-center justify-between pr-3"
        onClick={() => {
          if (disabled) return;
          if (!open && ref.current) {
            const rect = ref.current.getBoundingClientRect();
            setOpenUp(window.innerHeight - rect.bottom < 320);
          }
          setOpen(!open);
        }}
        disabled={disabled}
      >
        <span className={cn("font-mono tracking-wide", !displayValue && "text-[var(--text3)]")}>
          {displayValue || placeholder}
        </span>
        <Calendar size={16} className="text-[var(--text2)] shrink-0" />
      </button>

      {open && (
        <div className={cn("absolute left-0 z-50 card p-4 shadow-lg w-[280px]", openUp ? "bottom-full mb-1" : "top-full mt-1")}>
          {/* Header */}
          <div className="flex items-center justify-between mb-3">
            <span className="font-semibold text-sm text-[var(--text1)]">
              {format(currentMonth, "MMMM yyyy")} ▾
            </span>
            <div className="flex gap-1">
              <button type="button" onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
                className="btn btn-ghost p-1 text-[var(--text2)]">↑</button>
              <button type="button" onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
                className="btn btn-ghost p-1 text-[var(--text2)]">↓</button>
            </div>
          </div>

          {/* Day headers */}
          <div className="grid grid-cols-7 mb-1">
            {["Su","Mo","Tu","We","Th","Fr","Sa"].map(d => (
              <div key={d} className="text-center text-xs font-medium text-[var(--text3)] py-1">{d}</div>
            ))}
          </div>

          {/* Days grid */}
          <div className="grid grid-cols-7 gap-y-0.5">
            {days.map(day => {
              const isSelected  = selectedDate && isSameDay(day, selectedDate);
              const isCurMonth  = isSameMonth(day, currentMonth);
              const isTodayDate = isToday(day);
              return (
                <button
                  key={day.toISOString()}
                  type="button"
                  onClick={() => handleDateSelect(day)}
                  className={cn(
                    "h-8 w-8 mx-auto text-xs rounded transition-colors",
                    isSelected
                      ? "bg-[var(--brand)] text-white font-semibold ring-2 ring-orange-400 ring-offset-1"
                      : isTodayDate
                      ? "bg-[var(--brand-15)] text-[var(--brand)] font-semibold"
                      : "hover:bg-[var(--surface-hi)] text-[var(--text1)]",
                    !isCurMonth && "text-[var(--text3)] opacity-40"
                  )}
                >
                  {format(day, "d")}
                </button>
              );
            })}
          </div>

          {/* Footer */}
          <div className="flex justify-between mt-3 pt-2 border-t border-[var(--border)]">
            <button type="button"
              onClick={() => { onChange(""); setOpen(false); }}
              className="text-xs text-[var(--brand)] hover:underline px-1">
              Clear
            </button>
            <button type="button"
              onClick={() => handleDateSelect(new Date())}
              className="text-xs text-[var(--brand)] hover:underline px-1">
              Today
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const FDA_NAME_MAP: Record<string, string> = {
  "วัตถุออกฤทธิ์ต่อจิตประสาท": "วัตถุออกฤทธิ์จิตประสาท",
  "ออกฤทธิ์ต่อจิตประสาท":      "วัตถุออกฤทธิ์จิตประสาท",
};

function normalizeFda(cat: string): string {
  if (FDA_NAME_MAP[cat]) return FDA_NAME_MAP[cat];
  for (const [old, next] of Object.entries(FDA_NAME_MAP)) {
    if (cat.includes(old)) return next;
  }
  return cat;
}

export function ZoneTag({ zone }: { zone: string | null | undefined }) {
  if (!zone) return null;
  return (
    <span
      className="inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-medium shrink-0"
      style={zoneTagStyle(zone)}
    >
      {zone}
    </span>
  );
}

export function FdaTag({ category }: { category: string | null | undefined }) {
  if (!category) return null;
  const display = normalizeFda(category);
  return (
    <span
      className="inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-medium shrink-0"
      style={fdaTagStyle(display)}
    >
      {display}
    </span>
  );
}

export function LoadingSkeleton({ rows=4 }: { rows?: number }) {
  return (
    <div className="space-y-2">
      {[...Array(rows)].map((_,i) => (
        <div key={i} className="card h-14 animate-pulse" style={{ opacity: 1 - i * 0.15 }}/>
      ))}
    </div>
  );
}
