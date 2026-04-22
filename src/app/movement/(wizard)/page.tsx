"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2, XCircle, ArrowLeft, ChevronRight,
  RotateCcw, Search, ArrowRight, SlidersHorizontal,
  AlertTriangle, Boxes, Package,
} from "lucide-react";
import * as api from "@/lib/api";
import { useCreateMovement } from "@/hooks/useWMS";
import { validateMove } from "@/validators/moveValidator";
import type { LocationDetail, InventoryBalanceDetail, InventoryPO, GoodsReceipt, RuleCheckResult, ValidationStatus } from "@/types";
import {
  StepDots, ScanArea, InfoRow, CardHeader, calcCapacity,
} from "@/components/ui/WizardUI";
import { FdaTag, ZoneTag } from "@/components/ui";
import LocationFilterPanel from "@/components/ui/LocationFilterPanel";

type Step = 1 | 2 | 3 | 4 ;
const LAST_STEP: Step = 4;

// ─── Helpers ──────────────────────────────────────────────


function formatShelfLifeDate(dateStr: string | null | undefined): string {
  if (!dateStr) return "—";
  try {
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return "—";
    const day = String(date.getDate()).padStart(2, "0");
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const year = date.getFullYear();
    return `${day}/${month}/${year}`;
  } catch {
    return "—";
  }
}

// ─── Wizard ───────────────────────────────────────────────

export default function PickingWizard() {
  const router = useRouter();
  const qc = useQueryClient();
  const createMovement = useCreateMovement();

  const [step, setStep]               = useState<Step>(1);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [step]);
  const [searchFrom, setSearchFrom]   = useState("");
  const [searchTo, setSearchTo]       = useState("");
  const [filterOpen, setFilterOpen]   = useState(false);
  const [filterZone, setFilterZone]   = useState("all");
  const [filterRows, setFilterRows]   = useState<Set<string>>(new Set());
  const [filterCols, setFilterCols]   = useState<Set<string>>(new Set());
  const [filterLocType, setFilterLocType] = useState("all");
  const [filterOpenTo, setFilterOpenTo]   = useState(false);
  const [filterZoneTo, setFilterZoneTo]   = useState("all");
  const [filterRowsTo, setFilterRowsTo]   = useState<Set<string>>(new Set());
  const [filterColsTo, setFilterColsTo]   = useState<Set<string>>(new Set());
  const [filterLocTypeTo, setFilterLocTypeTo] = useState("all");
  const [fromLoc, setFromLoc]         = useState<LocationDetail | null>(null);
  const [selBal, setSelBal]           = useState<InventoryBalanceDetail | null>(null);
  const [toLoc, setToLoc]             = useState<LocationDetail | null>(null);
  const [pickMode, setPickMode]       = useState<"pallet"|"qty">("pallet");
  const [qty, setQty]                 = useState(0);
  const [movePartial, setMovePartial] = useState(false);
  const [qtyPartial, setQtyPartial]   = useState(0);
  const [confirmError, setConfirmError] = useState("");
  const [confirmModal, setConfirmModal] = useState(false);
  const [confirming, setConfirming]     = useState(false);
  const [resultId, setResultId]       = useState<string | null>(null);
  const [valResults, setValResults]   = useState<RuleCheckResult[]>([]);
  const [valStatus, setValStatus]     = useState<ValidationStatus>("PASS");
  const [validating, setValidating]   = useState(false);
  const [valModal, setValModal]       = useState(false);

  // ── Data ──────────────────────────────────────────────

  const { data: locations = [], isLoading: locsLoading } = useQuery({
    queryKey: ["locations"],
    queryFn:  api.getLocations,
  });
  const { data: allBalance = [] } = useQuery({
    queryKey: ["balance", "all"],
    queryFn:  api.getAllBalance,
  });
  const { data: allPOs = [] } = useQuery({
    queryKey: ["pos"],
    queryFn:  () => api.getInventoryPOs(300),
  });
  const { data: allGRs = [] } = useQuery({
    queryKey: ["goodsReceipts"],
    queryFn:  () => api.getGoodsReceipts(300),
  });
  const { data: masterProduct } = useQuery({
    queryKey: ["masterProduct", selBal?.material_code],
    queryFn:  () => api.getMasterProductByCode(selBal?.material_code ?? ""),
    enabled:  !!selBal?.material_code,
  });

  const { data: cartonPerLayer = 1 } = useQuery({
    queryKey: ["cartonPerLayer", selBal?.material_code],
    queryFn:  () => api.getCartonPerLayer(selBal?.material_code ?? ""),
    enabled:  !!selBal?.material_code,
    staleTime: 5 * 60_000,
  });

  const balByLoc = new Map<string, number>();
  for (const b of allBalance as InventoryBalanceDetail[]) {
    if (!b.location_code) continue;
    balByLoc.set(b.location_code, (balByLoc.get(b.location_code) ?? 0) + (b.qty_carton ?? 0));
  }

  // ── Derived ───────────────────────────────────────────

  // Material name + fda_category + packsize maps
  const matName     = new Map<string, string>();
  const matFda      = new Map<string, string>();
  const matPacksize = new Map<string, string>();
  const matQtyUnit  = new Map<string, string>(); // "100 เม็ด/ลัง"
  // shelf life by "material_code|batch_no"
  const matShelfLife = new Map<string, string>();
  for (const gr of allGRs as GoodsReceipt[]) {
    if (gr.material_code && gr.material_desc) matName.set(gr.material_code, gr.material_desc);
    if (gr.material_code && gr.batch_no && gr.shelf_life)
      matShelfLife.set(`${gr.material_code}|${gr.batch_no}`, gr.shelf_life);
  }
  for (const po of allPOs as InventoryPO[]) {
    if (po.material_code && po.material_desc)     matName.set(po.material_code, po.material_desc);
    if (po.material_code && po.fda_category_desc) matFda.set(po.material_code, po.fda_category_desc);
    if (po.material_code && po.packsize)          matPacksize.set(po.material_code, po.packsize);
    if (po.material_code && po.qty_unit != null && po.base_unit)
      matQtyUnit.set(po.material_code, `${po.qty_unit} ${po.base_unit}/ลัง`);
  }

  const sourceLocations = locations.filter((l: LocationDetail) => {
    if (l.status?.toUpperCase() !== "ACTIVE") return false;
    if (l.total_qty_carton > 0) return true;
    // Include locations that have partial stock even if carton qty is 0
    return (allBalance as InventoryBalanceDetail[]).some(
      b => b.location_code === l.location_code && (b.qty_partial ?? 0) > 0
    );
  });

  const destLocations = locations.filter((l: LocationDetail) => {
    if (l.status?.toUpperCase() !== "ACTIVE") return false;
    if (l.location_code === fromLoc?.location_code) return false;
    if (l.stack_layer > 0 && cartonPerLayer > 0) {
      const maxCap = calcCapacity(l.stack_layer, cartonPerLayer);
      if (l.total_qty_carton >= maxCap) return false;
    }
    return true;
  });

  const uniqueZonesTo = Array.from(new Set(destLocations.map((l: LocationDetail) => l.location_zone_desc).filter(Boolean))) as string[];
  const uniqueRowsTo  = Array.from(new Set(destLocations.map((l: LocationDetail) => l.row).filter(Boolean))).sort() as string[];
  const uniqueColsTo  = Array.from(new Set(destLocations.map((l: LocationDetail) => l.column).filter(Boolean))).sort() as string[];
  const locsInZoneTo     = filterZoneTo === "all" ? destLocations : destLocations.filter((l: LocationDetail) => l.location_zone_desc === filterZoneTo);
  const uniqueLocTypesTo = Array.from(new Set(locsInZoneTo.map((l: LocationDetail) => l.location_type_desc).filter(Boolean))) as string[];

  const activeFilterCountTo =
    (filterZoneTo !== "all" ? 1 : 0) +
    (filterRowsTo.size > 0 ? 1 : 0) +
    (filterColsTo.size > 0 ? 1 : 0) +
    (filterLocTypeTo !== "all" ? 1 : 0);

  const filteredDestLocations = destLocations.filter((l: LocationDetail) => {
    if (filterZoneTo !== "all" && l.location_zone_desc !== filterZoneTo) return false;
    if (filterRowsTo.size > 0 && !filterRowsTo.has(l.row ?? "")) return false;
    if (filterColsTo.size > 0 && !filterColsTo.has(l.column ?? "")) return false;
    if (filterLocTypeTo !== "all" && l.location_type_desc !== filterLocTypeTo) return false;
    if (!searchTo) return true;
    const s = searchTo.toLowerCase();
    return (
      l.location_code.toLowerCase().includes(s) ||
      (l.location_zone_desc ?? "").toLowerCase().includes(s)
    );
  });

  // ── Handlers ──────────────────────────────────────────

  const handleSelectMaterial = (l: LocationDetail, b: InventoryBalanceDetail) => {
    setFromLoc(l);
    setSelBal(b);
    setPickMode("pallet");
    setQty(b.qty_carton ?? 0);
    setMovePartial((b.qty_partial ?? 0) > 0);
    setQtyPartial(b.qty_partial ?? 0);
    setStep(2);
  };

  const handleSelectTo = async (l: LocationDetail) => {
    setToLoc(l);
    setConfirmError("");
    setValResults([]);
    setValStatus("PASS");
    setValModal(false);
    setValidating(true);
    setStep(3);

    try {
      const r = await validateMove({
        material_code: selBal?.material_code ?? "",
        batch_no:      selBal?.batch_no ?? null,
        qty_carton:    qty,
        location_to:   l.location_code,
        movement_type: "PICK",
      });
      setValResults(r.results);
      setValStatus(r.overall);
      if (r.results.some(x => x.result === "FAIL")) setValModal(true);
    } finally {
      setValidating(false);
    }
  };

  const handleConfirm = async () => {
    if (!fromLoc || !selBal || !toLoc) return;
    if (valStatus === "BLOCK") {
      setConfirmError("Location นี้ไม่ผ่าน validation rule กรุณาเลือก Location ใหม่");
      return;
    }
    if (toLoc.stack_layer > 0 && cartonPerLayer > 0) {
      const maxCap = calcCapacity(toLoc.stack_layer, cartonPerLayer);
      if (toLoc.total_qty_carton + qty > maxCap) {
        setConfirmError(`ปลายทางไม่มีที่ว่างพอ — มีอยู่แล้ว ${toLoc.total_qty_carton} ลัง, ความจุสูงสุด ${maxCap} ลัง, ต้องการย้าย ${qty} ลัง`);
        return;
      }
    }
    setConfirming(true); setConfirmError("");
    try {
      const { data, error } = await createMovement.mutateAsync({
        material_code: selBal.material_code ?? "",
        batch_no:      selBal.batch_no ?? undefined,
        location_from: fromLoc.location_code,
        location_to:   toLoc.location_code,
        qty_carton:    qty,
        partial:       movePartial && qtyPartial > 0,
        qty_partial:   movePartial ? qtyPartial : 0,
        movement_type: "Transfer",
      });
      if (error) { setConfirmError(error); }
      else {
        setResultId(data?.id ?? null);
        qc.invalidateQueries({ queryKey: ["balance"] });
        qc.invalidateQueries({ queryKey: ["locations"] });
        qc.invalidateQueries({ queryKey: ["mobileDashboard"] });
        setStep(4);
      }
    } finally { setConfirming(false); }
  };


  // Filter options derived from sourceLocations
  const uniqueZones = Array.from(new Set(sourceLocations.map((l: LocationDetail) => l.location_zone_desc).filter(Boolean))) as string[];
  const uniqueRows  = Array.from(new Set(sourceLocations.map((l: LocationDetail) => l.row).filter(Boolean))).sort() as string[];
  const uniqueCols  = Array.from(new Set(sourceLocations.map((l: LocationDetail) => l.column).filter(Boolean))).sort() as string[];
  const locsInZone     = filterZone === "all" ? sourceLocations : sourceLocations.filter((l: LocationDetail) => l.location_zone_desc === filterZone);
  const uniqueLocTypes = Array.from(new Set(locsInZone.map((l: LocationDetail) => l.location_type_desc).filter(Boolean))) as string[];

  const activeFilterCount =
    (filterZone !== "all" ? 1 : 0) +
    (filterRows.size > 0 ? 1 : 0) +
    (filterCols.size > 0 ? 1 : 0) +
    (filterLocType !== "all" ? 1 : 0);

  const sourceLocationBalances = new Map<string, InventoryBalanceDetail[]>();
  for (const l of sourceLocations) {
    const balances = (allBalance as InventoryBalanceDetail[]).filter(
      b => b.location_code === l.location_code &&
        ((b.qty_carton ?? 0) > 0 || (b.qty_partial ?? 0) > 0)
    );
    if (balances.length > 0) sourceLocationBalances.set(l.location_code, balances);
  }

  const destLocationBalances = new Map<string, InventoryBalanceDetail[]>();
  for (const b of allBalance as InventoryBalanceDetail[]) {
    if ((b.qty_carton ?? 0) <= 0 && (b.qty_partial ?? 0) <= 0) continue;
    const arr = destLocationBalances.get(b.location_code ?? "") ?? [];
    arr.push(b);
    destLocationBalances.set(b.location_code ?? "", arr);
  }

  const filteredSourceLocs = sourceLocations.filter((l: LocationDetail) => {
    if (filterZone !== "all" && l.location_zone_desc !== filterZone) return false;
    if (filterRows.size > 0 && !filterRows.has(l.row ?? "")) return false;
    if (filterCols.size > 0 && !filterCols.has(l.column ?? "")) return false;
    if (filterLocType !== "all" && l.location_type_desc !== filterLocType) return false;
    if (!searchFrom) return true;
    const s = searchFrom.toLowerCase();
    const bal = (allBalance as InventoryBalanceDetail[]).filter(
      b => b.location_code === l.location_code && (b.qty_carton ?? 0) > 0
    );
    return (
      l.location_code.toLowerCase().includes(s) ||
      (l.location_zone_desc ?? "").toLowerCase().includes(s) ||
      bal.some(b =>
        (b.material_code ?? "").toLowerCase().includes(s) ||
        (matName.get(b.material_code ?? "") ?? "").toLowerCase().includes(s)
      )
    );
  });

  const reset = () => {
    setStep(1); setFromLoc(null); setSelBal(null); setToLoc(null);
    setPickMode("pallet"); setQty(0); setMovePartial(false); setQtyPartial(0);
    setConfirmError(""); setConfirmModal(false); setResultId(null);
    setSearchFrom(""); setSearchTo("");
    setFilterZone("all"); setFilterRows(new Set()); setFilterCols(new Set()); setFilterLocType("all");
    setFilterZoneTo("all"); setFilterRowsTo(new Set()); setFilterColsTo(new Set()); setFilterLocTypeTo("all");
    setFilterOpen(false); setFilterOpenTo(false);
  };

  const qtyValid   = qty >= 1 || (movePartial && qtyPartial >= 1);

  // TO number from result id
  const toNumber = resultId
    ? `TO-${resultId.replace(/-/g, "").slice(0, 10).toUpperCase()}`
    : "—";

  // ── Layout ────────────────────────────────────────────

  return (
    <div className="min-h-dvh flex flex-col bg-[--bg] md:ml-[210px]">

      {/* Header */}
      <header className="bg-[var(--bg)] border-b border-[var(--border)] sticky top-0 z-10">
        <div className="px-4 sm:px-6">
          <div className="flex items-center gap-3 py-3">
            <button
              onClick={() => step > 1 ? setStep((step - 1) as Step) : router.back()}
              className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[var(--text2)] hover:text-[var(--text1)] hover:bg-[var(--surface-hi)] transition-all -ml-1.5 shrink-0${step === LAST_STEP ? " hidden" : step === 1 ? " md:hidden" : ""}`}>
              <ArrowLeft size={15} />
              <span className="text-sm font-medium">Back</span>
            </button>
            <div>
              <div className="flex">
                <h1 className="text-[var(--text1)] font-bold text-base leading-tight">Picking</h1>
                <h3 className="text-[14px] text-[var(--text3)] mt-0.5 ml-1">หยิบ/ย้ายสินค้า</h3>            
              </div>
              {/* <h1 className="text-[var(--text1)] font-bold text-base leading-tight">Picking</h1> */}
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-[var(--brand)] text-xs font-medium">ขั้นตอน {step} จาก 4</span>
                <StepDots step={step} />
              </div>
            </div>
          </div>
          <div className="h-0.5 bg-[var(--surface-hi)] rounded-full -mx-4">
            <div className="h-0.5 bg-[var(--brand)] rounded-full transition-all duration-500"
              style={{ width: `${(step / LAST_STEP) * 100}%` }} />
          </div>
        </div>
      </header>

      {/* Content */}
      <main className="flex-1 overflow-y-auto pb-48">
        <div className="px-4 sm:px-6 py-4 flex flex-col gap-3">

          {/* ══ STEP 1 — เลือก Source Location ══ */}
          {step === 1 && (
            <>
              {/* Search + Filter toggle */}
              <div className="flex gap-2">
                <div className="relative flex-1">
                  {!searchFrom && <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text3)]" />}
                  <input
                    className={`inp w-full ${!searchFrom ? "pl-8" : ""}`}
                    placeholder="     ค้นหาตำแหน่งจัดเก็บ"
                    value={searchFrom}
                    onChange={e => setSearchFrom(e.target.value)}
                  />
                </div>
                <button
                  onClick={() => setFilterOpen(v => !v)}
                  className={`relative px-3 py-2 rounded-lg border transition-colors ${
                    filterOpen || activeFilterCount > 0
                      ? "bg-[var(--brand-30)] border-[var(--brand-50)] text-[var(--brand)]"
                      : "bg-[var(--brand-20)] border-[var(--brand-30)] text-[var(--brand)] hover:bg-[var(--brand-30)]"
                  }`}>
                  <SlidersHorizontal size={16}/>
                  {activeFilterCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-[var(--brand)] text-white text-[9px] font-bold flex items-center justify-center">
                      {activeFilterCount}
                    </span>
                  )}
                </button>
              </div>

              {/* Filter panel */}
              {filterOpen && (
                <LocationFilterPanel
                  showStatus={false}
                  uniqueZones={uniqueZones}
                  uniqueRows={uniqueRows}
                  uniqueCols={uniqueCols}
                  uniqueLocTypes={uniqueLocTypes}
                  filterStatus="all"
                  onFilterStatus={() => {}}
                  filterZone={filterZone}
                  onFilterZone={v => { setFilterZone(v); setFilterLocType("all"); }}
                  filterRows={filterRows}
                  onFilterRows={setFilterRows}
                  filterCols={filterCols}
                  onFilterCols={setFilterCols}
                  filterLocType={filterLocType}
                  onFilterLocType={setFilterLocType}
                  activeFilterCount={activeFilterCount}
                  onClear={() => { setFilterZone("all"); setFilterRows(new Set()); setFilterCols(new Set()); setFilterLocType("all"); }}
                />
              )}

              <div className="text-[11px] font-semibold text-[var(--text3)] uppercase tracking-wider">
                ตำแหน่งจัดเก็บที่มีสินค้า ({filteredSourceLocs.length})
              </div>

              {locsLoading ? (
                <div className="space-y-2">
                  {[1,2,3].map(i => <div key={i} className="h-20 rounded-xl bg-[var(--surface)] animate-pulse" />)}
                </div>
              ) : filteredSourceLocs.length === 0 ? (
                <div className="text-center py-12 text-[var(--text3)] text-sm">ไม่มี Location ที่มีสินค้า</div>
              ) : (
                <div className="space-y-3">
                  {filteredSourceLocs.map((l: LocationDetail) => {
                    const balances = sourceLocationBalances.get(l.location_code) ?? [];
                    return (
                      <div key={l.location_code} className="card overflow-hidden">
                        <div className="px-4 py-3 flex items-center justify-between gap-3 border-b border-[var(--border)]">
                          <span className="font-bold font-mono text-[var(--text1)] text-lg leading-tight">{l.location_code}</span>
                          <ZoneTag zone={l.location_zone_desc} />
                        </div>
                        <div className="divide-y divide-[var(--border)]">
                          {balances.map((b: InventoryBalanceDetail) => (
                            <button
                              key={(b.material_code ?? "") + (b.batch_no ?? "")}
                              onClick={() => handleSelectMaterial(l, b)}
                              className="w-full text-left hover:bg-[var(--surface-hi)] transition-all"
                            >
                              <div className="px-4 py-2.5">
                                {/* Row 1: รหัสยา + FDA tag + วันในคลัง + จำนวน */}
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                                    <span className="font-mono text-xs font-semibold text-[var(--brand)] shrink-0">{b.material_code}</span>
                                    <FdaTag category={b.fda_category_desc ?? matFda.get(b.material_code ?? "")} />
                                    {b.created_date && (() => {
                                      const days = Math.floor((Date.now() - new Date(b.created_date).getTime()) / 86400000);
                                      return (
                                        <span className="shrink-0 text-[10px] px-1.5 py-0.5 rounded border font-medium border-gray-300 bg-white text-black">
                                          {days} วันในคลัง
                                        </span>
                                      );
                                    })()}
                                  </div>
                                  <div className="text-right shrink-0 flex items-center gap-1.5">
                                    <span className="font-mono text-sm font-bold text-[var(--text1)]">{b.qty_carton} ลัง</span>
                                    <ChevronRight size={14} className="text-[var(--text3)]" />
                                  </div>
                                </div>
                                {/* Row 2: ชื่อยา */}
                                {matName.get(b.material_code ?? "") && (
                                  <div className="text-xs text-[var(--text1)] mt-0.5 leading-snug">{matName.get(b.material_code ?? "")}</div>
                                )}
                                {/* Row 3: Batch */}
                                {b.batch_no && (
                                  <div className="text-[10px] text-[var(--text3)] mt-0.5">Batch: {b.batch_no}</div>
                                )}
                                {(b.qty_partial ?? 0) > 0 && (
                                  <div className="text-[10px] text-[var(--warn)] mt-0.5">ลังเศษ {b.qty_partial} {b.partial_unit ?? "pcs"}</div>
                                )}
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* ══ STEP 2 — เลือก Destination Location ══ */}
          {step === 2 && (
            <>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  {!searchTo && <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text3)]" />}
                  <input
                    className={`inp w-full ${!searchTo ? "pl-8" : ""}`}
                    placeholder="    ค้นหาตำแหน่งจัดเก็บ"
                    value={searchTo}
                    onChange={e => setSearchTo(e.target.value)}
                  />
                </div>
                <button
                  onClick={() => setFilterOpenTo(v => !v)}
                  className={`relative px-3 py-2 rounded-lg border transition-colors ${
                    filterOpenTo || activeFilterCountTo > 0
                      ? "bg-[var(--brand-30)] border-[var(--brand-50)] text-[var(--brand)]"
                      : "bg-[var(--brand-20)] border-[var(--brand-30)] text-[var(--brand)] hover:bg-[var(--brand-30)]"
                  }`}>
                  <SlidersHorizontal size={16}/>
                  {activeFilterCountTo > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-[var(--brand)] text-white text-[9px] font-bold flex items-center justify-center">
                      {activeFilterCountTo}
                    </span>
                  )}
                </button>
              </div>

              {filterOpenTo && (
                <LocationFilterPanel
                  showStatus={false}
                  uniqueZones={uniqueZonesTo}
                  uniqueRows={uniqueRowsTo}
                  uniqueCols={uniqueColsTo}
                  uniqueLocTypes={uniqueLocTypesTo}
                  filterStatus="all"
                  onFilterStatus={() => {}}
                  filterZone={filterZoneTo}
                  onFilterZone={v => { setFilterZoneTo(v); setFilterLocTypeTo("all"); }}
                  filterRows={filterRowsTo}
                  onFilterRows={setFilterRowsTo}
                  filterCols={filterColsTo}
                  onFilterCols={setFilterColsTo}
                  filterLocType={filterLocTypeTo}
                  onFilterLocType={setFilterLocTypeTo}
                  activeFilterCount={activeFilterCountTo}
                  onClear={() => {
                    setFilterZoneTo("all");
                    setFilterRowsTo(new Set());
                    setFilterColsTo(new Set());
                    setFilterLocTypeTo("all");
                  }}
                />
              )}

              <div className="text-[11px] font-semibold text-[var(--text3)] uppercase tracking-wider">
                ตำแหน่งจัดเก็บปลายทาง ({filteredDestLocations.length})
              </div>

              <div className="grid gap-2 md:grid-cols-2">
                {filteredDestLocations
                  .filter((l: LocationDetail) => {
                    if (!searchTo) return true;
                    const s = searchTo.toLowerCase();
                    return (
                      l.location_code.toLowerCase().includes(s) ||
                      (l.location_zone_desc ?? "").toLowerCase().includes(s)
                    );
                  })
                  .map((l: LocationDetail) => {
                    const items = destLocationBalances.get(l.location_code) ?? [];
                    return (
                      <div key={l.location_code} className="card overflow-hidden">
                        <button
                          onClick={() => handleSelectTo(l)}
                          className="w-full text-left px-4 py-3 hover:bg-[var(--surface-hi)] active:scale-[0.98] transition-all border-b border-[var(--border)]"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-xl font-bold font-mono text-[var(--text1)] leading-tight">{l.location_code}</div>
                              {(() => {
                                const cap = calcCapacity(l.stack_layer, cartonPerLayer);
                                const used = balByLoc.get(l.location_code) ?? 0;
                                const isFull = used >= cap;
                                return (
                                  <div className={`text-xs mt-0.5 font-mono ${isFull ? "text-[var(--fail)]" : "text-[var(--text3)]"}`}>
                                    {used}/{cap} ลัง{isFull ? " · เต็ม" : ""}
                                  </div>
                                );
                              })()}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <ZoneTag zone={l.location_zone_desc} />
                              <ChevronRight size={14} className="text-[var(--text3)]" />
                            </div>
                          </div>
                        </button>
                        {items.length > 0 && (
                          <div className="divide-y divide-[var(--border)]">
                            {items.map(b => (
                              <div key={(b.material_code ?? "") + (b.batch_no ?? "")} className="px-4 py-2.5">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                                    <span className="font-mono text-xs font-semibold text-[var(--brand)] shrink-0">{b.material_code}</span>
                                    <FdaTag category={b.fda_category_desc ?? matFda.get(b.material_code ?? "")} />
                                    {b.created_date && (() => {
                                      const days = Math.floor((Date.now() - new Date(b.created_date).getTime()) / 86400000);
                                      return (
                                        <span className="shrink-0 text-[10px] px-1.5 py-0.5 rounded border font-medium border-gray-300 bg-white text-black">
                                          {days} วันในคลัง
                                        </span>
                                      );
                                    })()}
                                  </div>
                                  <span className="font-mono text-sm font-bold text-[var(--text1)] shrink-0">{b.qty_carton} ลัง</span>
                                </div>
                                {matName.get(b.material_code ?? "") && (
                                  <div className="text-xs text-[var(--text1)] mt-0.5 leading-snug">{matName.get(b.material_code ?? "")}</div>
                                )}
                                {b.batch_no && (
                                  <div className="text-[10px] text-[var(--text3)] mt-0.5">Batch: {b.batch_no}</div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            </>
          )}

          {/* ══ STEP 3 — จำนวน + Scan Confirm ══ */}
          {step === 3 && fromLoc && selBal && toLoc && (
            <>
              {/* From → To */}
              <div className="card px-4 py-3 flex items-center justify-between">
                <div className="text-center flex-1">
                  <div className="text-sm text-[var(--text3)] mb-0.5">ต้นทาง</div>
                  <div className="font-bold font-mono text-[var(--brand)] text-3xl leading-tight">{fromLoc.location_code}</div>
                </div>
                <ArrowRight size={20} className="text-[var(--text3)] mx-3 shrink-0" />
                <div className="text-center flex-1">
                  <div className="text-sm text-[var(--text3)] mb-0.5">ปลายทาง</div>
                  <div className="font-bold font-mono text-[var(--ok)] text-3xl leading-tight">{toLoc.location_code}</div>
                </div>
              </div>

              {/* Material info + pick mode */}
              {(() => {
                const mc         = selBal.material_code ?? "";
                const batch      = selBal.batch_no ?? "";
                // const maxQty     = selBal.qty_carton ?? 0;
                const srcQty     = selBal.qty_carton ?? 0;
                const toCap      = toLoc.stack_layer > 0 && cartonPerLayer > 0
                  ? calcCapacity(toLoc.stack_layer, cartonPerLayer)
                  : Infinity;
                const toUsed     = balByLoc.get(toLoc.location_code) ?? 0;
                const toRemaining = Math.max(0, toCap - toUsed);
                const maxQty     = Math.min(srcQty, toRemaining);
                const hasPartial = (selBal.qty_partial ?? 0) > 0;
                const shelfLife  = matShelfLife.get(`${mc}|${batch}`) ?? null;
                const subtitle   = [
                  matFda.get(mc),
                  matPacksize.get(mc) ? `ขนาด ${matPacksize.get(mc)}` : null,
                  matQtyUnit.get(mc),
                ].filter(Boolean).join(" · ");
                return (
                  <>
                    {/* Material card */}
                    <div className="card px-4 py-3 space-y-3">
                      <div>
                       <div className="flex items-center gap-2 flex-wrap">
                          <div className="text-base font-mono font-bold text-[var(--text1)]">{mc}</div>

                          <FdaTag category={(allBalance as InventoryBalanceDetail[]).find(b => b.material_code === mc)?.fda_category_desc ?? matFda.get(mc ?? "")} />
                        </div>
                        <div className="font-normal text-[13px] text-[var(--text1)] mt-0.5">{masterProduct?.material_desc || matName.get(mc) || mc}</div>
                        {batch && (
                          <div className="mt-1.2">
                           <span className="text-xs font-mono text-[var(--text2)]">
                              Batch {batch}
                           </span>
                          </div>
                        )}
                      </div>
                      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--border)]">
                        <div className="text-center">
                          <div className="text-xs text-[var(--text3)]">มีในช่อง</div>
                          <div className="font-bold text-[var(--text1)] font-mono text-base mt-0.5">{srcQty} ลัง</div>
                        </div>
                        <div className="text-center">
                          <div className="text-xs text-[var(--text3)]">หยิบได้สูงสุด</div>
                          <div className={`font-bold font-mono text-base mt-0.5 ${toRemaining < srcQty ? "text-[var(--warn)]" : "text-[var(--text1)]"}`}>
                            {toCap === Infinity ? "—" : `${toRemaining} ลัง`}
                          </div>
                        </div>
                        <div className="text-center">
                          <div className="text-xs text-[var(--text3)]">หมดอายุ</div>
                          <div className={`font-bold font-mono text-base mt-0.5 ${shelfLife ? "text-[var(--warn)]" : "text-[var(--text3)]"}`}>
                            {formatShelfLifeDate(shelfLife)}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* เลือกวิธีหยิบ */}
                    <div>
                      <div className="text-xs font-semibold text-[var(--text3)] uppercase tracking-wider mb-2 ">เลือกวิธีหยิบ</div>
                      <div className="grid grid-cols-2 gap-3">
                        <button
                          onClick={() => { setPickMode("pallet"); setQty(maxQty); setMovePartial(hasPartial); setQtyPartial(selBal.qty_partial ?? 0); }}
                          className={`rounded-xl p-4 flex flex-col items-center gap-2 border-2 transition-all active:scale-[0.98] ${pickMode === "pallet" ? "border-[var(--brand)] bg-[var(--brand-10)] " : "border-[var(--border)]  opacity-60"}`}
                        >
                          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${pickMode === "pallet" ? "bg-[var(--brand-30)] text-[var(--brand)]" : "bg-[var(--surface)] text-[var(--text3)]"}`}>
                            <Boxes size={20}/>
                          </div>
                          <div className={`font-semibold text-sm ${pickMode === "pallet" ? "text-[var(--brand)]" : "text-[var(--text2)]"}`}>ย้ายทั้งพาเลท</div>
                          <div className="text-[10px] text-[var(--text3)]">หยิบออกทั้งหมด</div>
                        </button>
                        <button
                          onClick={() => { setPickMode("qty"); setQty(maxQty); setMovePartial(false); }}
                          className={`rounded-xl p-4 flex flex-col items-center gap-2 border-2 transition-all active:scale-[0.98] ${pickMode === "qty" ? "border-[var(--brand)] bg-[var(--brand-10)]" : "border-[var(--border)] opacity-60"}`}
                        >
                          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${pickMode === "qty" ? "bg-[var(--brand-30)] text-[var(--brand)]" : "bg-[var(--surface)] text-[var(--text3)]"}`}>
                            <Package size={20}/>
                          </div>
                          <div className={`font-semibold text-sm ${pickMode === "qty" ? "text-[var(--brand)]" : "text-[var(--text2)]"}`}>ระบุจำนวน</div>
                          <div className="text-[10px] text-[var(--text3)]">หยิบบางส่วน</div>
                        </button>
                      </div>
                    </div>

                    {/* Pallet mode summary */}
                    {pickMode === "pallet" && (
                      <div className="card px-4 py-3 bg-[var(--brand-10)] border-[var(--brand-30)]">
                        <div className="flex items-center justify-between gap-3">
                          <div className="text-sm text-[var(--text2)] leading-snug">
                            ย้ายออกทั้งหมด<br/>
                            <span className="text-xs text-[var(--text3)]">ช่อง {fromLoc.location_code} จะว่างหลังดำเนินการ</span>
                          </div>
                          <div className="text-[var(--warn)] font-bold font-mono text-2xl shrink-0">{maxQty} ลัง</div>
                        </div>
                        {hasPartial && (
                          <div className="mt-2 flex items-center gap-2 text-xs text-[var(--warn)] bg-[var(--warn-bg)] border border-[var(--warn)]/20 rounded-lg px-3 py-2">
                            <AlertTriangle size={13} className="shrink-0"/>
                            รวมลังเศษ {selBal.qty_partial} {selBal.partial_unit ?? "pcs"} จะถูกย้ายด้วย
                          </div>
                        )}
                      </div>
                    )}

                    {/* Qty mode stepper */}
                    {pickMode === "qty" && (
                      <div className="card px-4 py-4">
                        <div className="text-xs text-[var(--text3)] mb-3 text-center">จำนวนที่ต้องการย้าย (ลัง)</div>
                        <div className="flex items-center justify-center gap-4">
                          <button onClick={() => setQty(q => Math.max(1, q - 1))} disabled={maxQty === 0}
                            className="w-10 h-10 rounded-xl bg-[var(--surface-hi)] border border-[var(--borderhi)] text-[var(--text1)] font-bold flex items-center justify-center active:scale-95 transition-all text-xl disabled:opacity-30">−</button>
                          <input type="number" min={1} max={maxQty} value={qty || ""}
                            disabled={maxQty === 0}
                            onChange={e => setQty(Math.min(maxQty, Math.max(1, parseInt(e.target.value) || 1)))}
                            className="w-24 text-center text-4xl font-bold font-mono text-[var(--warn)] bg-transparent border-none outline-none disabled:opacity-50"/>
                          <button onClick={() => setQty(q => Math.min(maxQty, q + 1))} disabled={maxQty === 0}
                            className="w-10 h-10 rounded-xl bg-[var(--surface-hi)] border border-[var(--borderhi)] text-[var(--text1)] font-bold flex items-center justify-center active:scale-95 transition-all text-xl disabled:opacity-30">+</button>
                        </div>
                        <div className="text-center text-xs text-[var(--text3)] mt-2">
                          มีสินค้า {srcQty} ลัง · หยิบได้สูงสุด {maxQty} ลัง
                          {toRemaining < srcQty && toCap !== Infinity && (
                            <span className="text-[var(--warn)]"> (จำกัดโดยที่ว่างปลายทาง)</span>
                          )}
                        </div>
                        {hasPartial && (
                          <button type="button" onClick={() => setMovePartial(p => !p)}
                            className={`mt-3 w-full flex items-center gap-3 px-3 py-2.5 rounded-lg border transition-colors ${movePartial ? "border-[var(--warn)] bg-[var(--warn-bg)]" : "border-[var(--border)]"}`}>
                            <div className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${movePartial ? "bg-[var(--warn)] border-[var(--warn)]" : "border-[var(--text3)]"}`}>
                              {movePartial && <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 8 8"><path d="M1 4l2 2 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>}
                            </div>
                            <span className={`text-sm font-medium ${movePartial ? "text-[var(--warn)]" : "text-[var(--text2)]"}`}>
                              ย้ายลังเศษ ({selBal.qty_partial} {selBal.partial_unit ?? "pcs"})
                            </span>
                          </button>
                        )}
                      </div>
                    )}
                  </>
                );
              })()}
{/* 
              {validating && (
                <div className="card border-[var(--brand-20)] px-4 py-3 text-[var(--brand)] text-sm">
                  กำลังตรวจสอบ location ด้วย rule…
                </div>
              )}

              {valResults.length > 0 && (
                <div className="card overflow-hidden">
                  <CardHeader>Validation</CardHeader>
                  <div className="divide-y divide-[var(--border)]">
                    {valResults.map(r => (
                      <div key={r.rule_code} className="flex items-start gap-3 px-4 py-3">
                        {r.result === "PASS"
                          ? <CheckCircle2 size={16} className="text-[var(--ok)] mt-0.5 shrink-0" />
                          : r.severity === "BLOCK"
                            ? <XCircle size={16} className="text-[var(--fail)] mt-0.5 shrink-0" />
                            : <AlertTriangle size={16} className="text-[var(--warn)] mt-0.5 shrink-0" />}
                        <div>
                          <div className="text-sm text-[var(--text1)] font-mono">{r.rule_code}</div>
                          {r.fail_reason && <div className="text-xs text-[var(--text2)] mt-0.5">{r.fail_reason}</div>}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {valStatus === "BLOCK" && (
                <div className="card border-[var(--fail-border)] px-4 py-3 flex items-center gap-2 text-[var(--fail)] text-sm">
                  <AlertTriangle size={15} className="shrink-0" />
                  Rule ไม่ผ่าน — กรุณาเลือก Destination ใหม่
                </div>
              )} */}

              {confirmError && (
                <div className="card border-[var(--fail-border)] px-4 py-3 text-[var(--fail)] text-sm">{confirmError}</div>
              )}

              {/* <button onClick={() => { setToLoc(null); setScannedDest(""); setStep(3); }}
                className="btn btn-secondary w-full py-3">
                ย้อนกลับเลือก Destination
              </button> */}
            </>
          )}

          {/* ══ STEP 5 — Success ══ */}
          {step === LAST_STEP && fromLoc && selBal && toLoc && (
            <div className="flex flex-col gap-4">
              <div className="card p-6 text-center border-[var(--ok-border)] bg-[var(--ok-bg)]">
                <div className="w-16 h-16 rounded-full bg-[var(--ok-bg)] border border-[var(--ok-border)] flex items-center justify-center mx-auto mb-3">
                  <CheckCircle2 size={32} className="text-[var(--ok)]" />
                </div>
                <h2 className="text-xl font-bold text-[var(--text1)]">ย้ายสินค้าสำเร็จ</h2>
                {/* <p className="text-[var(--text2)] text-sm mt-1">Transfer Order บันทึกแล้ว</p> */}
              </div>

              <div className="card overflow-hidden">
                <div className="flex items-center justify-between px-4 py-2.5 bg-[var(--surface)] border-b border-[var(--border)]">
                  <span className="text-sm font-bold text-[var(--text2)] uppercase tracking-wider">รายละเอียดการย้ายสินค้า</span>
                  <span className="text-sm px-1.5 py-0.5 rounded border bg-[var(--ok-bg)] text-[var(--ok)] border-[var(--ok-border)] font-medium">
                    ยืนยัน
                  </span>
                </div>
                <div className="px-4">
                  {/* <InfoRow label="TO Number" value={toNumber} accent="text-[var(--brand)]" /> */}
                  <InfoRow label="ต้นทาง"       value={fromLoc.location_code} accent="text-[var(--text1)]" />
                  <InfoRow label="ปลายทาง"      value={toLoc.location_code} accent="text-[var(--text1)]" />
                  <InfoRow label="รหัสสินค้า"  value={selBal.material_code} />
                  {matName.get(selBal.material_code ?? "") && (
                    <InfoRow label="ชื่อยา" value={matName.get(selBal.material_code ?? "")} />
                  )}
                  <InfoRow label="จำนวน"     value={`${qty} ลัง`} accent="text-[var(--text1)]" />
                  {movePartial && qtyPartial > 0 && (
                    <InfoRow
                      label="ลังเศษ"
                      value={`${qtyPartial} ${selBal.partial_unit ?? "pcs"}`}
                      accent="text-[var(--warn)]"
                    />
                  )}
                  {selBal.batch_no && <InfoRow label="Batch" value={selBal.batch_no} />}
                </div>
              </div>
            </div>
          )}

        </div>
      </main>

      {/* Bottom bar */}
      <div className="fixed bottom-[56px] md:bottom-0 left-0 right-0 md:left-[210px] bg-[var(--bg)] border-t border-[var(--border)]">
        <div className="px-4 sm:px-6 pb-6 pt-3 flex flex-col gap-2 max-w-lg">

          {step === 3 && fromLoc && toLoc && (
            <button
              onClick={() => setConfirmModal(true)}
              disabled={!qtyValid || confirming}
              className="btn btn-primary w-full py-3.5 text-base flex items-center justify-center gap-2 disabled:opacity-40"
            >
              ยืนยันการย้าย
            </button>
          )}

          {step === LAST_STEP && (
            <>
              <button onClick={reset}
                className="btn btn-primary w-full py-3.5 text-base flex items-center justify-center gap-2">
                  ย้ายรายการถัดไป <ArrowRight size={14} />
              </button>
              {/* <button onClick={() => router.back()}
                className="btn btn-secondary w-full py-3 text-sm md:hidden">
                ← Back
              </button> */}
            </>
          )}


          {/* {(step === 1 || step === 2 || step === 3) && (
            <button
              onClick={() => document.querySelector<HTMLInputElement>(".inp")?.focus()}
              className="w-full py-3.5 rounded-xl bg-amber-500/90 hover:bg-amber-500 text-white font-bold text-sm tracking-widest flex items-center justify-center gap-2 active:scale-[0.98] transition-all">
              ⌘ SCAN BARCODE
            </button>
          )} */}

          {/* {step === 1 && (
            <button onClick={() => router.push("/")}
              className="btn btn-secondary w-full py-3 text-sm">
              กลับ Menu
            </button>
          )} */}
        </div>
      </div>
{/* 
      {valModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => valStatus !== "BLOCK" && setValModal(false)} />
          <div className="relative w-full max-w-sm card p-5 animate-in shadow-2xl">
            <div className={`flex items-center gap-2 mb-4 ${valStatus === "BLOCK" ? "text-[var(--fail)]" : "text-[var(--warn)]"}`}>
              {valStatus === "BLOCK"
                ? <XCircle size={22} className="shrink-0"/>
                : <AlertTriangle size={22} className="shrink-0"/>}
              <h3 className="font-bold text-base">
                {valStatus === "BLOCK" ? "ไม่สามารถใช้ Location นี้ได้" : "มีคำเตือน"}
              </h3>
            </div>

            <div className="space-y-2 mb-5">
              {valResults.filter(r => r.result === "FAIL").map(r => (
                <div key={r.rule_code} className={`rounded-lg px-3 py-2.5 text-sm border ${
                  r.severity === "BLOCK"
                    ? "bg-[var(--fail-bg,#2d1212)] border-[var(--fail-border)] text-[var(--fail)]"
                    : "bg-[var(--warn-bg)] border-[var(--warn)]/30 text-[var(--warn)]"
                }`}>
                  <div className="font-semibold text-xs mb-0.5">{r.rule_code}</div>
                  <div className="leading-snug">{r.fail_reason}</div>
                </div>
              ))}
            </div>

            <div className="flex flex-col gap-2">
              {valStatus !== "BLOCK" && (
                <button
                  onClick={() => setValModal(false)}
                  className="btn btn-primary w-full py-3">
                  รับทราบ — ดำเนินการต่อ
                </button>
              )}
              <button
                onClick={() => { setValModal(false); setToLoc(null); setScannedDest(""); setStep(3); }}
                className="btn btn-secondary w-full py-3">
                กลับเลือก Destination ใหม่
              </button>
            </div>
          </div>
        </div>
      )} */}
      {/* Confirm modal */}
      {confirmModal && fromLoc && toLoc && selBal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => !confirming && setConfirmModal(false)} />
          <div className="relative w-full max-w-sm card p-5 animate-in shadow-2xl space-y-4">
            <h3 className="font-bold text-base text-[var(--text1)]">ยืนยันการย้ายสินค้า</h3>

            <div className="rounded-xl bg-[var(--surface)] divide-y divide-[var(--border)] overflow-hidden text-sm">
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-[var(--text3)]">ต้นทาง</span>
                <span className="font-mono font-bold text-[var(--text1)]">{fromLoc.location_code}</span>
              </div>
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-[var(--text3)]">ปลายทาง</span>
                <span className="font-mono font-bold text-[var(--ok)]">{toLoc.location_code}</span>
              </div>
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-[var(--text3)]">รหัสสินค้า</span>
                <span className="font-mono text-[var(--brand)]">{selBal.material_code}</span>
              </div>
              {(selBal.material_desc || masterProduct?.material_desc || matName.get(selBal.material_code ?? "")) && (
                <div className="flex justify-between gap-4 px-4 py-2.5">
                  <span className="text-[var(--text3)] shrink-0">ชื่อสินค้า</span>
                  <span className="text-[var(--text1)] text-right text-xs leading-snug">
                    {selBal.material_desc || masterProduct?.material_desc || matName.get(selBal.material_code ?? "")}
                  </span>
                </div>
              )}
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-[var(--text3)]">จำนวน</span>
                <span className="font-mono font-bold text-[var(--warn)]">{qty} ลัง</span>
              </div>
              {movePartial && qtyPartial > 0 && (
                <div className="flex justify-between px-4 py-2.5">
                  <span className="text-[var(--text3)]">ลังเศษ</span>
                  <span className="font-mono text-amber-400">{qtyPartial} {selBal.partial_unit ?? "pcs"}</span>
                </div>
              )}
            </div>

            {confirmError && (
              <p className="text-[var(--fail)] text-sm">{confirmError}</p>
            )}

            <div className="flex flex-col gap-2 pt-1">
              <button
                onClick={async () => { await handleConfirm(); setConfirmModal(false); }}
                disabled={confirming}
                className="btn btn-primary w-full py-3 flex items-center justify-center gap-2 disabled:opacity-40"
              >
                {confirming ? "กำลังดำเนินการ…" : <><CheckCircle2 size={16}/> ยืนยัน</>}
              </button>
              <button
                onClick={() => setConfirmModal(false)}
                disabled={confirming}
                className="btn btn-secondary w-full py-3"
              >
                ยกเลิก
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}