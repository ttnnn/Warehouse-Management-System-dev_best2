"use client";
import { useEffect, useRef, useState } from "react";
import { Palette } from "lucide-react";
import { THEMES, useTheme } from "@/context/ThemeContext";

export default function ThemePicker() {
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = THEMES.find(t => t.id === theme)!;

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  return (
    <div ref={ref} className="fixed top-4 right-4 z-50">
      {/* Trigger button */}
      <button
        onClick={() => setOpen(o => !o)}
        title="Change theme"
        style={{ background: current.brand }}
        className="w-9 h-9 rounded-full flex items-center justify-center shadow-lg
                   transition-transform duration-150 hover:scale-110 active:scale-95"
      >
        <Palette size={15} style={{ color: current.bg }} strokeWidth={2.2} />
      </button>

      {/* Dropdown */}
      {open && (
        <div
          className="absolute right-0 top-11 animate-in rounded-xl shadow-2xl p-2 min-w-[170px]"
          style={{
            background: "var(--card)",
            border: "1px solid var(--borderhi)",
          }}
        >
          <p className="label px-2 mb-1.5">Theme</p>
          <div className="flex flex-col gap-0.5">
            {THEMES.map(t => {
              const active = theme === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => { setTheme(t.id); setOpen(false); }}
                  className="flex items-center gap-2.5 w-full px-2 py-1.5 rounded-lg text-sm
                             transition-colors duration-100 text-left"
                  style={{
                    background: active ? "var(--surface-hi)" : "transparent",
                    color: active ? "var(--brand)" : "var(--text1)",
                  }}
                >
                  {/* Swatch */}
                  <span className="relative flex-shrink-0 w-6 h-6">
                    <span
                      className="absolute inset-0 rounded-full"
                      style={{ background: t.bg, border: "1px solid rgba(255,255,255,.12)" }}
                    />
                    <span
                      className="absolute right-0 bottom-0 w-3 h-3 rounded-full"
                      style={{ background: t.brand, border: "1px solid rgba(255,255,255,.2)" }}
                    />
                  </span>
                  <span className="flex-1">{t.label}</span>
                  {active && <span className="text-xs font-bold" style={{ color: "var(--brand)" }}>✓</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
