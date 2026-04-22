import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { format, formatDistanceToNow } from "date-fns";
import type { ValidationStatus } from "@/types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(d: string | null | undefined): string {
  if (!d) return "—";
  try { return format(new Date(d), "dd/MM/yyyy"); } catch { return d; }
}

export function formatDateTime(d: string | null | undefined): string {
  if (!d) return "—";
  try { return format(new Date(d), "dd/MM/yyyy HH:mm"); } catch { return d; }
}

export function formatRelative(d: string | null | undefined): string {
  if (!d) return "—";
  try { return formatDistanceToNow(new Date(d), { addSuffix: true }); } catch { return d; }
}

export const STATUS_COLOR: Record<string, string> = {
  ACTIVE:   "bg-green-500/15 text-green-400 border-green-500/25",
  INACTIVE: "bg-slate-500/15 text-slate-400 border-slate-500/25",
  BLOCKED:  "bg-red-500/15 text-red-400 border-red-500/25",
};

export const VAL_COLOR: Record<ValidationStatus, string> = {
  PASS:    "bg-green-500/15 text-green-400 border-green-500/25",
  WARN:    "bg-amber-500/15 text-amber-400 border-amber-500/25",
  BLOCK:   "bg-red-500/15 text-red-400 border-red-500/25",
  PENDING: "bg-slate-500/15 text-slate-400 border-slate-500/25",
};

export const SEVERITY_COLOR: Record<string, string> = {
  BLOCK: "bg-red-500/15 text-red-400 border-red-500/25",
  WARN:  "bg-amber-500/15 text-amber-400 border-amber-500/25",
};

export const MOVEMENT_COLOR: Record<string, string> = {
  Received: "bg-brand-500/15 text-brand-400 border-brand-500/25",
  Transfer: "bg-sky-500/15 text-sky-400 border-sky-500/25",
};

export const ZONE_TAG_COLORS: Record<string, { border: string; text: string }> = {
  "โซนจัดเก็บยาหนัก":          { border: "#a51220", text: "#6b0a12" },
  "โซนหน่วยจัด":                { border: "#286a99", text: "#0c2e5e" },
  "โซนพื้นที่สำรองเก็บ":        { border: "#8822cc", text: "#4a0077" },
  "โซนพื้นที่ไม่ควบคุมอุณหภูมิ": { border: "#888780", text: "#333330" },
  "โซนบรรจุภัณฑ์":              { border: "#b8960a", text: "#6b5200" },
  "โซนเภสัชเคมีภัณฑ์":          { border: "#548235", text: "#1e3a0f" },
  "โซนเอกสาร":                  { border: "#3377aa", text: "#0c2e50" },
  "โซนจัดเก็บ":                 { border: "#2a7a65", text: "#0d3d30" },
};

export function zoneTagStyle(zone: string | null | undefined): { backgroundColor: string; borderColor?: string; color?: string } {
  const c = zone ? ZONE_TAG_COLORS[zone] : undefined;
  if (!c) return { backgroundColor: "#ffffff" };
  return { backgroundColor: "#ffffff", borderColor: c.border, color: c.text };
}

export const FDA_TAG_COLORS: Record<string, { bg: string; border: string; text: string }> = {
  "ยาอันตราย":                 { bg: "#ddeaf7", border: "#2f75b5", text: "#1a4a78" },
  "ยาสามัญ":                   { bg: "#fff8d6", border: "#c9a400", text: "#7a5e00" },
  "วัตถุออกฤทธิ์จิตประสาท":   { bg: "#ffe8f3", border: "#cc4488", text: "#7a1a4a" },
  "ยาควบคุมพิเศษ":             { bg: "#fdebd8", border: "#c96a1e", text: "#7a3500" },
  "ผลิตภัณฑ์เสริมอาหาร":      { bg: "#d6eed6", border: "#008000", text: "#004400" },
  "เครื่องมือแพทย์(F)":        { bg: "#f0f0f0", border: "#aaaaaa", text: "#444444" },
};

export function fdaTagStyle(cat: string | null | undefined): { backgroundColor?: string; borderColor?: string; color?: string } {
  if (!cat) return {};
  const exact = FDA_TAG_COLORS[cat];
  if (exact) return { backgroundColor: exact.bg, borderColor: exact.border, color: exact.text };
  const key = Object.keys(FDA_TAG_COLORS).find(k => cat.includes(k) || k.includes(cat));
  const c = key ? FDA_TAG_COLORS[key] : undefined;
  if (!c) return {};
  return { backgroundColor: c.bg, borderColor: c.border, color: c.text };
}
