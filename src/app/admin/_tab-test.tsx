"use client";
import { useState } from "react";
import { Search, FlaskConical, CheckCircle2, XCircle, AlertTriangle, ChevronRight } from "lucide-react";
import { validateMove } from "@/validators/moveValidator";
import * as api from "@/lib/api";
import { FdaTag } from "@/components/ui";
import type { RuleCheckResult, LocationDetail } from "@/types";
import type { MasterProduct } from "@/lib/api";

type OverallStatus = "PASS" | "WARN" | "BLOCK";

const severityIcon = {
  PASS: <CheckCircle2 size={14} className="text-emerald-400" />,
  WARN: <AlertTriangle size={14} className="text-amber-400" />,
  BLOCK: <XCircle size={14} className="text-red-400" />,
};

const overallBg: Record<OverallStatus, string> = {
  PASS:  "bg-emerald-500/10 border-emerald-500/20 text-emerald-400",
  WARN:  "bg-amber-500/10  border-amber-500/20  text-amber-400",
  BLOCK: "bg-red-500/10    border-red-500/20    text-red-400",
};

export function TabTest() {
  const [matCode, setMatCode]       = useState("");
  const [matInfo, setMatInfo]       = useState<MasterProduct & { fda_category_code?: string | null; fda_category_desc?: string | null } | null>(null);
  const [matSearch, setMatSearch]   = useState("");
  const [matSuggestions, setMatSuggestions] = useState<MasterProduct[]>([]);
  const [showMatDrop, setShowMatDrop] = useState(false);

  const [locCode, setLocCode]       = useState("");
  const [locInfo, setLocInfo]       = useState<LocationDetail | null>(null);
  const [locSearch, setLocSearch]   = useState("");
  const [locSuggestions, setLocSuggestions] = useState<LocationDetail[]>([]);
  const [showLocDrop, setShowLocDrop] = useState(false);

  const [qty, setQty]               = useState(1);
  const [movType, setMovType]       = useState<"PUT" | "PICK">("PUT");
  const [results, setResults]       = useState<RuleCheckResult[] | null>(null);
  const [overall, setOverall]       = useState<OverallStatus | null>(null);
  const [running, setRunning]       = useState(false);

  // ── material search ──────────────────────────────────────

  const handleMatSearch = async (v: string) => {
    setMatSearch(v); setShowMatDrop(true);
    if (!v.trim()) { setMatSuggestions([]); return; }
    const res = await api.searchMasterProduct(v);
    setMatSuggestions(res);
  };

  const selectMat = async (p: MasterProduct) => {
    setMatCode(p.material_code);
    setMatSearch("");
    setMatSuggestions([]);
    setShowMatDrop(false);
    const fda = await api.getMaterialFda(p.material_code);
    setMatInfo({ ...p, fda_category_code: fda?.fda_category_code ?? null, fda_category_desc: fda?.fda_category_desc ?? null });
  };

  // ── location search ──────────────────────────────────────

  const handleLocSearch = async (v: string) => {
    setLocSearch(v); setShowLocDrop(true);
    if (!v.trim()) { setLocSuggestions([]); return; }
    const all = await api.getLocations();
    setLocSuggestions(
      (all as LocationDetail[]).filter(l =>
        l.location_code.toLowerCase().includes(v.toLowerCase()) ||
        (l.location_zone_desc ?? "").toLowerCase().includes(v.toLowerCase())
      ).slice(0, 8)
    );
  };

  const selectLoc = async (l: LocationDetail) => {
    setLocCode(l.location_code);
    setLocSearch("");
    setLocSuggestions([]);
    setShowLocDrop(false);
    setLocInfo(l);
  };

  // ── run test ─────────────────────────────────────────────

  const handleRun = async () => {
    if (!matCode || !locCode) return;
    setRunning(true); setResults(null); setOverall(null);
    try {
      const res = await validateMove({
        material_code: matCode,
        qty_carton:    qty,
        location_to:   locCode,
        movement_type: movType,
      });
      setResults(res.results);
      setOverall(res.overall as OverallStatus);
    } finally { setRunning(false); }
  };

  const canRun = !!matCode && !!locCode && qty >= 1;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-semibold text-[var(--text1)]">Rule Preview / Test</h2>
        <p className="text-xs text-[var(--text3)] mt-0.5">ทดสอบว่า material นี้ผ่าน rule ของ location นี้ไหม ก่อนทำ Putaway / Picking จริง</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Material input */}
        <div className="card p-4 space-y-3">
          <div className="text-xs font-semibold text-[var(--text3)] uppercase tracking-wider">Material</div>
          <div className="relative">
            <label className="label">ค้นหาสินค้า</label>
            <div className="relative">
              {!matSearch && <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text3)]" />}
              <input className={`inp w-full text-sm ${!matSearch ? "pl-8" : ""}`}
                placeholder="     พิมพ์ชื่อหรือ code…"
                value={matSearch}
                onChange={e => handleMatSearch(e.target.value)}
                onFocus={() => matSearch && setShowMatDrop(true)}
                onBlur={() => setTimeout(() => setShowMatDrop(false), 150)}
                autoComplete="off" />
            </div>
            {showMatDrop && matSuggestions.length > 0 && (
              <div className="absolute z-20 left-0 right-0 mt-1 card shadow-xl max-h-48 overflow-y-auto">
                {matSuggestions.map(p => (
                  <button key={p.material_code} className="w-full text-left px-3 py-2 hover:bg-[var(--surface-hi)] border-b border-[var(--border)] last:border-0"
                    onMouseDown={() => selectMat(p)}>
                    <div className="font-mono text-xs text-[var(--brand)]">{p.material_code}</div>
                    <div className="text-xs text-[var(--text2)]">{p.material_desc ?? "—"}</div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {matInfo && (
            <div className="bg-[var(--surface)] rounded-lg px-3 py-2 space-y-1">
              <div className="font-mono text-sm font-bold text-[var(--brand)]">{matInfo.material_code}</div>
              <div className="text-xs text-[var(--text1)]">{matInfo.material_desc ?? "—"}</div>
              <FdaTag category={matInfo.fda_category_desc} />
            </div>
          )}
        </div>

        {/* Location input */}
        <div className="card p-4 space-y-3">
          <div className="text-xs font-semibold text-[var(--text3)] uppercase tracking-wider">Location</div>
          <div className="relative">
            <label className="label">ค้นหา Location</label>
            <div className="relative">
              {!locSearch && <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text3)]" />}
              <input className={`inp w-full text-sm ${!locSearch ? "pl-8" : ""}`}
                placeholder="     พิมพ์ location code, zone…"
                value={locSearch}
                onChange={e => handleLocSearch(e.target.value)}
                onFocus={() => locSearch && setShowLocDrop(true)}
                onBlur={() => setTimeout(() => setShowLocDrop(false), 150)}
                autoComplete="off" />
            </div>
            {showLocDrop && locSuggestions.length > 0 && (
              <div className="absolute z-20 left-0 right-0 mt-1 card shadow-xl max-h-48 overflow-y-auto">
                {locSuggestions.map(l => (
                  <button key={l.location_code} className="w-full text-left px-3 py-2 hover:bg-[var(--surface-hi)] border-b border-[var(--border)] last:border-0"
                    onMouseDown={() => selectLoc(l)}>
                    <div className="font-mono text-xs font-bold text-[var(--text1)]">{l.location_code}</div>
                    <div className="text-[11px] text-[var(--text3)]">
                      {[l.location_type_desc, l.location_zone_desc, l.sloc].filter(Boolean).join(" · ")}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {locInfo && (
            <div className="bg-[var(--surface)] rounded-lg px-3 py-2 space-y-1">
              <div className="font-mono text-sm font-bold text-[var(--text1)]">{locInfo.location_code}</div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-[var(--text2)]">
                {locInfo.location_type_desc && <span>Type: {locInfo.location_type_desc}</span>}
                {locInfo.location_zone_desc && <span>Zone: {locInfo.location_zone_desc}</span>}
                {locInfo.sloc && <span>Sloc: {locInfo.sloc}</span>}
                {locInfo.material_code_policy && <span className="text-amber-400">Policy: {locInfo.material_code_policy}</span>}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Run options */}
      <div className="flex items-end gap-3 flex-wrap">
        <div>
          <label className="label">จำนวน (ลัง)</label>
          <input type="number" min={1} className="inp w-24 text-center" value={qty}
            onChange={e => setQty(Math.max(1, parseInt(e.target.value) || 1))} />
        </div>
        <div>
          <label className="label">Movement Type</label>
          <select className="inp" value={movType} onChange={e => setMovType(e.target.value as "PUT" | "PICK")}>
            <option value="PUT">PUT — Putaway</option>
            <option value="PICK">PICK — Picking</option>
          </select>
        </div>
        <button className="btn btn-primary flex items-center gap-2 h-11"
          disabled={!canRun || running} onClick={handleRun}>
          <FlaskConical size={15} />
          {running ? "กำลังทดสอบ…" : "Run Test"}
        </button>
      </div>

      {/* Results */}
      {results !== null && overall && (
        <div className="space-y-3">
          <div className={`flex items-center gap-3 px-4 py-3 rounded-xl border font-semibold ${overallBg[overall]}`}>
            {overall === "PASS"  && <CheckCircle2 size={20} />}
            {overall === "WARN"  && <AlertTriangle size={20} />}
            {overall === "BLOCK" && <XCircle size={20} />}
            <span>Overall: {overall}</span>
            <span className="text-xs font-normal opacity-75 ml-1">
              {matCode} → {locCode}
            </span>
          </div>

          {results.length === 0 ? (
            <div className="text-center py-6 text-[var(--text3)] text-sm">ไม่มี rule ที่ผูกกับ location นี้</div>
          ) : (
            <div className="card overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--surface)]">
                    <th className="text-left px-4 py-2.5 text-xs font-semibold text-[var(--text3)] uppercase tracking-wider">Rule</th>
                    <th className="text-left px-4 py-2.5 text-xs font-semibold text-[var(--text3)] uppercase tracking-wider">Result</th>
                    <th className="text-left px-4 py-2.5 text-xs font-semibold text-[var(--text3)] uppercase tracking-wider">Severity</th>
                    <th className="text-left px-4 py-2.5 text-xs font-semibold text-[var(--text3)] uppercase tracking-wider">เหตุผล</th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((r, i) => (
                    <tr key={r.rule_code} className={`border-b border-[var(--border)] last:border-0 ${i % 2 === 1 ? "bg-[var(--surface)]" : ""}`}>
                      <td className="px-4 py-3 font-mono text-xs text-[var(--brand)]">{r.rule_code}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          {severityIcon[r.result as keyof typeof severityIcon] ?? <ChevronRight size={14} />}
                          <span className={`text-xs font-semibold ${r.result === "PASS" ? "text-emerald-400" : "text-red-400"}`}>
                            {r.result}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`text-[10px] px-1.5 py-0.5 rounded border font-medium ${
                          r.severity === "BLOCK"
                            ? "bg-red-500/10 text-red-400 border-red-500/20"
                            : "bg-amber-500/10 text-amber-400 border-amber-500/20"
                        }`}>{r.severity}</span>
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--text2)]">
                        {r.fail_reason ?? <span className="text-emerald-400">—</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
