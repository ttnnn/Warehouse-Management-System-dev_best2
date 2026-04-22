"use client";
import { useState, useRef, useEffect, useCallback } from "react";
import { Camera, CheckCircle2, ChevronDown, X, ScanLine } from "lucide-react";
import type { LocationDetail } from "@/types";

// ─── Step Dots ────────────────────────────────────────────

export function StepDots({ step, total = 4 }: { step: number; total?: number }) {
  return (
    <div className="flex items-center gap-1.5">
      {Array.from({ length: total }, (_, i) => {
        const n = i + 1;
        return (
          <span key={n} className={`rounded-full transition-all duration-300 ${
            n < step   ? "w-2.5 h-2.5 bg-[var(--ok)]" :
            n === step ? "w-3 h-3 bg-[var(--brand)]" :
                         "w-2 h-2 bg-[var(--surface-hi)]"
          }`} />
        );
      })}
    </div>
  );
}

// ─── Scan Input (simple) ──────────────────────────────────

export function ScanInput({ onScan, placeholder = "สแกนหรือพิมพ์รหัส…", autoFocus = false }: {
  onScan: (v: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const [val, setVal] = useState("");
  const commit = () => { const v = val.trim(); if (v) { onScan(v); setVal(""); } };
  return (
    <div className="flex gap-2">
      <input autoFocus={autoFocus} value={val}
        onChange={e => setVal(e.target.value)}
        onKeyDown={e => { if (e.key === "Enter") commit(); }}
        placeholder={placeholder}
        className="inp flex-1 text-sm" />
      <button onClick={commit}
        className="px-4 py-2 rounded-lg bg-[var(--brand-20)] border border-[var(--brand-30)] text-[var(--brand)] text-sm font-medium hover:bg-[var(--brand-30)] transition-colors active:scale-95">
        OK
      </button>
    </div>
  );
}

// ─── Scan Area (visual dashed box + input) ─────────────────

export function ScanArea({ label, scanned, onScan, hint }: {
  label: string;
  scanned?: string;
  onScan: (v: string) => void;
  hint?: string;
}) {
  const [val, setVal] = useState("");
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { setTimeout(() => ref.current?.focus(), 150); }, []);
  const commit = () => { const v = val.trim(); if (v) { onScan(v); setVal(""); } };

  return (
    <div className="space-y-2">
      <div
        className={`border-2 border-dashed rounded-xl h-32 flex flex-col items-center justify-center gap-2 cursor-pointer relative overflow-hidden transition-colors ${
          scanned ? "border-[var(--ok-border)] bg-[var(--ok-bg)]" : "border-[var(--brand-40)] bg-[var(--brand-5)]"
        }`}
        onClick={() => ref.current?.focus()}
      >
        {scanned ? (
          <>
            <CheckCircle2 size={28} className="text-[var(--ok)]" />
            <p className="text-[var(--ok)] text-sm font-semibold">สแกนแล้ว</p>
            <p className="text-[var(--text2)] text-xs font-mono">{scanned}</p>
          </>
        ) : (
          <>
            <Camera size={28} className="text-[var(--brand)]" />
            <p className="text-[var(--brand)] text-sm font-medium">{label}</p>
            {hint && <p className="text-[var(--text3)] text-xs">{hint}</p>}
          </>
        )}
        <input ref={ref} value={val} onChange={e => setVal(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter") commit(); }}
          className="absolute opacity-0 inset-0 w-full cursor-pointer" />
      </div>
      <div className="flex gap-2">
        <input value={val} onChange={e => setVal(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter") commit(); }}
          placeholder="หรือพิมพ์เอง…"
          className="inp flex-1 text-sm" />
        <button onClick={commit}
          className="px-4 py-2 rounded-lg bg-[var(--brand-20)] border border-[var(--brand-30)] text-[var(--brand)] text-sm font-medium hover:bg-[var(--brand-30)] transition-colors active:scale-95">
          ยืนยัน
        </button>
      </div>
    </div>
  );
}

// ─── Info Row ─────────────────────────────────────────────

export function InfoRow({ label, value, accent }: {
  label: string;
  value?: string | null;
  accent?: string;
}) {
  return (
    <div className="flex items-center justify-between py-2.5 border-b border-[var(--border)] last:border-0">
      <span className="text-[var(--text3)] text-sm">{label}</span>
      <span className={`text-sm font-semibold font-mono ${accent ?? "text-[var(--text1)]"}`}>{value ?? "—"}</span>
    </div>
  );
}

// ─── Card Header ──────────────────────────────────────────

export function CardHeader({ children, badge }: {
  children: React.ReactNode;
  badge?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between px-4 py-3 bg-[var(--surface)] border-b border-[var(--border)]">
      <span className="text-[11px] font-bold text-[var(--text2)] uppercase tracking-wider">{children}</span>
      {badge}
    </div>
  );
}

// ─── Select Field ─────────────────────────────────────────

export function SelectField({ label, value, onChange, options, disabled, placeholder = "-- เลือก --" }: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  disabled?: boolean;
  placeholder?: string;
}) {
  return (
    <div className="px-4 py-3 border-b border-[var(--border)] last:border-0">
      <label className="text-xs font-bold text-[var(--text2)] uppercase tracking-wider mb-2 block">
        {label} <span className="text-[var(--fail)]">*</span>
      </label>
      <div className="relative">
        <select value={value} onChange={e => onChange(e.target.value)} disabled={disabled}
          className="inp appearance-none pr-8 disabled:opacity-40 disabled:cursor-not-allowed"
          style={{ backgroundColor: "var(--bg)", color: "var(--text1)" }}>
          <option value="" style={{ backgroundColor: "var(--bg)", color: "var(--text1)" }}>{placeholder}</option>
          {options.map(o => (
            <option key={o.value} value={o.value}
              style={{ backgroundColor: "var(--bg)", color: "var(--text1)" }}>
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text3)] pointer-events-none" />
      </div>
    </div>
  );
}

// ─── Primary Button ───────────────────────────────────────

export function PrimaryBtn({ onClick, disabled, children, loading }: {
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
  loading?: boolean;
}) {
  return (
    <button onClick={onClick} disabled={disabled || loading}
      className="btn btn-primary w-full py-3.5 text-base text-center disabled:opacity-40 disabled:cursor-not-allowed">
      {loading ? "กำลังดำเนินการ…" : children}
    </button>
  );
}

// ─── Capacity calculator ──────────────────────────────────
// Special case: stack_layer=3 + carton_per_layer=10 → 40 (not 30)
export function calcCapacity(stackLayer: number, cartonPerLayer: number): number {
  if (stackLayer === 3 && cartonPerLayer === 10) return 40;
  return stackLayer * cartonPerLayer;
}

// ─── locDesc helper ───────────────────────────────────────

export function locDesc(l: LocationDetail) {
  return [
    l.location_zone_desc,
    l.row    ? `แถว${l.row}`    : null,
    l.column ? `ชั้น${l.column}` : null,
    l.bin    ? `ช่อง${l.bin}`   : null,
  ].filter(Boolean).join(" · ") || "—";
}

// ─── QR / Barcode parser ──────────────────────────────────
// Format: material_code|unit|batch_no|qty|material_code|year|po_no
// (material_doc removed from format — not required)

export interface ParsedBarcode {
  material_code: string;
  unit?: string;
  batch_no?: string;
  qty?: number;
  year?: string;
  material_doc?: string; // not in QR format, may be filled separately
  po_no?: string;
  raw: string;
}

export function parseBarcode(raw: string): ParsedBarcode {
  const parts = raw.split("|");
  if (parts.length >= 6) {
    return {
      raw,
      material_code: parts[0].trim(),
      unit:          parts[1]?.trim() || undefined,
      batch_no:      parts[2]?.trim() || undefined,
      qty:           parts[3] ? parseInt(parts[3], 10) || undefined : undefined,
      // parts[4] = material_code (duplicate, skip)
      year:          parts[5]?.trim() || undefined,
      po_no:         parts[6]?.trim() || undefined,
    };
  }
  // fallback to plain material code
  return { raw, material_code: raw.trim() };
}

// ─── Camera Scanner ───────────────────────────────────────

export function CameraScanner({ onScan, onClose }: {
  onScan: (raw: string) => void;
  onClose: () => void;
}) {
  const videoRef  = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef    = useRef<number>(0);
  const [error, setError]       = useState("");
  const [detected, setDetected] = useState("");

  const stopCamera = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
  }, []);

  useEffect(() => {
    let detector: { detect: (src: HTMLVideoElement) => Promise<{ rawValue: string }[]> } | null = null;

    async function start() {
      try {
        // Try BarcodeDetector API (Chrome Android / Safari 16.4+)
        if ("BarcodeDetector" in window) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          detector = new (window as any).BarcodeDetector({
            formats: ["qr_code", "code_128", "code_39", "ean_13", "data_matrix"],
          });
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } },
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        if (detector) {
          const scan = async () => {
            if (!videoRef.current || videoRef.current.readyState < 2) {
              rafRef.current = requestAnimationFrame(scan);
              return;
            }
            try {
              const results = await detector!.detect(videoRef.current);
              if (results.length > 0) {
                const raw = results[0].rawValue;
                setDetected(raw);
                stopCamera();
                setTimeout(() => onScan(raw), 400);
                return;
              }
            } catch { /* ignore frame errors */ }
            rafRef.current = requestAnimationFrame(scan);
          };
          rafRef.current = requestAnimationFrame(scan);
        }
      } catch (e) {
        setError((e as Error).message ?? "ไม่สามารถเปิดกล้องได้");
      }
    }

    start();
    return () => stopCamera();
  }, [onScan, stopCamera]);

  return (
    <div className="fixed inset-0 z-50 bg-black flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-black/80">
        <span className="text-[var(--text1)] text-sm font-medium">สแกน Barcode / QR</span>
        <button onClick={() => { stopCamera(); onClose(); }}
          className="p-2 rounded-lg bg-[var(--surface-hi)] text-[var(--text1)] hover:bg-[var(--surface-hi)] transition-colors">
          <X size={18} />
        </button>
      </div>

      {/* Camera view */}
      <div className="flex-1 relative overflow-hidden">
        <video ref={videoRef} playsInline muted
          className="w-full h-full object-cover" />

        {/* Scan frame overlay */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="relative w-64 h-64">
            {/* Corner marks */}
            {[
              "top-0 left-0 border-t-4 border-l-4 rounded-tl-lg",
              "top-0 right-0 border-t-4 border-r-4 rounded-tr-lg",
              "bottom-0 left-0 border-b-4 border-l-4 rounded-bl-lg",
              "bottom-0 right-0 border-b-4 border-r-4 rounded-br-lg",
            ].map((cls, i) => (
              <span key={i} className={`absolute w-8 h-8 border-[var(--brand)] ${cls}`} />
            ))}
            <ScanLine size={20} className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-[var(--brand)] opacity-60 animate-pulse" />
          </div>
          <div className="absolute bottom-20 text-center">
            <p className="text-white/70 text-xs">จัดให้ barcode อยู่ในกรอบ</p>
          </div>
        </div>

        {/* Detected flash */}
        {detected && (
          <div className="absolute inset-0 bg-[var(--ok-bg)] flex items-center justify-center">
            <div className="bg-[var(--bg)] rounded-2xl px-6 py-4 text-center">
              <CheckCircle2 size={32} className="text-[var(--ok)] mx-auto mb-2" />
              <p className="text-[var(--text1)] font-mono text-sm">{detected}</p>
            </div>
          </div>
        )}

        {/* Camera error */}
        {error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/90 px-6">
            <p className="text-[var(--fail)] text-sm text-center">{error}</p>
            <ManualInputInModal onScan={v => { stopCamera(); onScan(v); }} onClose={() => { stopCamera(); onClose(); }} />
          </div>
        )}

        {/* No BarcodeDetector — show manual input overlay */}
        {!("BarcodeDetector" in window) && !error && (
          <div className="absolute bottom-0 left-0 right-0 bg-[var(--bg)]/95 border-t border-[var(--border)] px-4 pt-3 pb-6 space-y-2">
            <p className="text-[var(--warn)] text-xs text-center">กล้องเปิดอยู่ แต่ไม่รองรับสแกนอัตโนมัติ — พิมพ์รหัสด้านล่าง</p>
            <ManualInputInModal onScan={v => { stopCamera(); onScan(v); }} onClose={() => { stopCamera(); onClose(); }} />
          </div>
        )}
      </div>
    </div>
  );
}

function ManualInputInModal({ onScan, onClose }: { onScan: (v: string) => void; onClose: () => void }) {
  const [val, setVal] = useState("");
  const commit = () => { const v = val.trim(); if (v) onScan(v); };
  return (
    <div className="w-full space-y-2">
      <div className="flex gap-2">
        <input
          autoFocus
          value={val}
          onChange={e => setVal(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter") commit(); }}
          placeholder="พิมพ์รหัส Material / Barcode…"
          className="inp flex-1 text-sm"
        />
        <button onClick={commit}
          className="px-4 py-2 rounded-lg bg-[var(--brand-20)] border border-[var(--brand-30)] text-[var(--brand)] text-sm font-medium hover:bg-[var(--brand-30)] transition-colors active:scale-95">
          ยืนยัน
        </button>
      </div>
      <button onClick={onClose} className="w-full text-xs text-[var(--text3)] hover:text-[var(--text2)] py-1">
        ยกเลิก
      </button>
    </div>
  );
}
