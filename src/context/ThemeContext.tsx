"use client";
import { createContext, useContext, useEffect, useState } from "react";

export type ThemeId = "midnight" | "ocean" | "dusk" | "ember" | "rose" | "light";

export const THEMES: { id: ThemeId; label: string; bg: string; brand: string }[] = [
  { id: "midnight", label: "Midnight", bg: "#080d1a", brand: "#22c55e" },
  { id: "ocean",    label: "Ocean",    bg: "#020c1b", brand: "#22d3ee" },
  { id: "dusk",     label: "Dusk",     bg: "#0c0a1a", brand: "#a78bfa" },
  { id: "ember",    label: "Ember",    bg: "#100d02", brand: "#fbbf24" },
  { id: "rose",     label: "Rose",     bg: "#ecc9c9", brand: "#fb7185" },
  { id: "light",    label: "Light",    bg: "#f1f5f9", brand: "#16a34a" },
];

type ThemeCtx = { theme: ThemeId; setTheme: (t: ThemeId) => void };
const Ctx = createContext<ThemeCtx>({ theme: "light", setTheme: () => {} });

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<ThemeId>(() => {
    if (typeof window === "undefined") return "light";
    const saved = localStorage.getItem("wms-theme") as ThemeId | null;
    return saved && THEMES.some(t => t.id === saved) ? saved : "light";
  });

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("wms-theme", theme);
  }, [theme]);

  return <Ctx.Provider value={{ theme, setTheme }}>{children}</Ctx.Provider>;
}

export const useTheme = () => useContext(Ctx);
