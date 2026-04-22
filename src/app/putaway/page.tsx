"use client";
import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Camera, CheckCircle2, XCircle, AlertTriangle,
  ArrowLeft, ChevronRight, PackageCheck,
  Search, /* QrCode, */ SlidersHorizontal, // [QR-CONFIRM-DISABLED]
} from "lucide-react";
import * as api from "@/lib/api";
import type { MasterProduct } from "@/lib/api";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useInventoryPOs } from "@/hooks/useWMS";
import type { InventoryPO } from "@/types";
import { validateMove } from "@/validators/moveValidator";
import type { LocationDetail, RuleCheckResult, InventoryBalanceDetail } from "@/types";
import {
  StepDots, /* ScanInput, */ InfoRow, CardHeader, // [QR-CONFIRM-DISABLED]
  SelectField, PrimaryBtn, locDesc,
  CameraScanner, parseBarcode, calcCapacity,
} from "@/components/ui/WizardUI";
import LocationFilterPanel from "@/components/ui/LocationFilterPanel";
import { FdaTag, ZoneTag } from "@/components/ui";

type Step = 1 | 2 | 3 | 4;
const LAST_STEP: Step = 4;

export default function PutawayWizard() {
  const router = useRouter();
  const qc     = useQueryClient();
  const { user } = useCurrentUser();
  const [step, setStep] = useState<Step>(1);

  // Step 1 — ข้อมูลสินค้า (กรอกตรง ไม่ดึง GR)
  const [materialCode, setMaterialCode] = useState("");
  const [materialDesc, setMaterialDesc] = useState("");
  const [descLoading, setDescLoading]       = useState(false);
  const [descNotFound, setDescNotFound]     = useState(false);
  const [fdaCategoryDesc, setFdaCategoryDesc] = useState("");
  const [batchNo, setBatchNo]           = useState("");
  const [qty, setQty]                   = useState(1);
  const [partial, setPartial]           = useState(false);
  const [qtyPartial, setQtyPartial]     = useState(0);
  const [partialUnit, setPartialUnit]   = useState("PIECE");
  const [matdoc, setMatdoc]             = useState("");
  const [poNo, setPoNo]                 = useState(""); // ได้จากสแกน barcode หรือกรอกเอง → บันทึกลง Inventory_Movement.po_no
  // const [palletNo, setPalletNo]      = useState(""); // ลบ Pallet No
  const [selectedPlant, setSelectedPlant] = useState("");
  const [selectedSloc, setSelectedSloc]   = useState("");
  const [year, setYear]                   = useState("");
  const [unit, setUnit]                   = useState("");

  // Product search autocomplete
  const [nameSearch, setNameSearch]             = useState("");
  const [nameSuggestions, setNameSuggestions]   = useState<MasterProduct[]>([]);
  const [showNameDrop, setShowNameDrop]         = useState(false);
  const [nameSearching, setNameSearching]       = useState(false);
  const nameDebounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const codeDebounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Step 2
  const [selectedLoc, setSelectedLoc]   = useState("");
  const [locSearch, setLocSearch]       = useState("");
  const [filterOpen, setFilterOpen]     = useState(false);
  const [filterStatus, setFilterStatus] = useState<"all"|"active"|"empty"|"has"|"full"|"blocked">("all");
  const [filterZone, setFilterZone]     = useState("all");
  const [filterRows, setFilterRows]     = useState<Set<string>>(new Set());
  const [filterCols, setFilterCols]     = useState<Set<string>>(new Set());
  const [filterLocType, setFilterLocType] = useState("all");

  // Step 3
  const [valResults, setValResults]         = useState<RuleCheckResult[]>([]);
  const [valStatus, setValStatus]           = useState("");
  const [validating, setValidating]         = useState(false);
  const [valModal, setValModal]             = useState(false);
  // [QR-CONFIRM-DISABLED] เดิมใช้สแกน QR location เพื่อกัน user ลืมบันทึก → เปลี่ยนเป็น Receiving Check (Function-12) แทน
  // const [locConfirmScan, setLocConfirmScan] = useState("");
  const [confirming, setConfirming]         = useState(false);
  const [confirmError, setConfirmError]     = useState("");
  const [confirmModal, setConfirmModal]     = useState(false);

  // Step 4
  const [createdMovId, setCreatedMovId] = useState<string | null>(null);

  // Camera
  const [cameraOpen, setCameraOpen] = useState(false);
  const [locCameraOpen, setLocCameraOpen] = useState(false);

  // Over-receive warning
  const [overReceiveMsg, setOverReceiveMsg] = useState("");
  const [isOverReceive, setIsOverReceive]   = useState(false);


  // ── Queries ───────────────────────────────────────────

  const { data: plantList = [] } = useQuery({ queryKey: ["plantsFromLocations"], queryFn: api.getPlantsFromMasterLocation, staleTime: 60_000 });
  const { data: slocList = [] } = useQuery({
    queryKey: ["distinctSlocs", selectedPlant],
    queryFn: () => api.getDistinctSlocByPlant(selectedPlant),
    enabled: !!selectedPlant,
  });

  const { data: allLocations = [] } = useQuery({ queryKey: ["locations"], queryFn: api.getLocations });
  const activeLocations = (allLocations as LocationDetail[]).filter(l =>
    l.status?.toUpperCase() === "ACTIVE" &&
    l.location_code !== "9999" &&
    (!selectedPlant || l.plant === selectedPlant) &&
    (!selectedSloc  || l.sloc  === selectedSloc)
  );


  const { data: allBalance = [] } = useQuery<InventoryBalanceDetail[]>({
    queryKey: ["balance", "all"],
    queryFn:  api.getAllBalance,
    enabled:  step === 2,
  });

  const { data: matCodeList = [] } = useQuery({
    queryKey: ["materialCodeList"],
    queryFn:  api.getMaterialCodeList,
    enabled:  step === 2,
    staleTime: 5 * 60_000,
  });
  const { data: allPOs = [] } = useInventoryPOs();
  const matNameMap = new Map(matCodeList.map(m => [m.material_code, m.material_desc]));

  // Auto-lookup matdoc จาก material_code + po_no ใน Inventory_PO
  useEffect(() => {
    if (!materialCode || !poNo) { setMatdoc(""); return; }
    const found = (allPOs as InventoryPO[]).find(
      p => p.material_code === materialCode && p.po_no === poNo && p.material_doc
    );
    setMatdoc(found?.material_doc ?? "");
  }, [materialCode, poNo, allPOs]);

  const { data: baseUnits = [] } = useQuery<string[]>({
    queryKey: ["baseUnitsByMaterial", materialCode],
    queryFn: () => api.getBaseUnitsByMaterial(materialCode),
    enabled: !!materialCode,
    staleTime: 10 * 60_000,
  });

  // auto-set partialUnit จาก base_unit ของ material
  useEffect(() => {
    setPartialUnit(baseUnits[0] ?? "");
  }, [baseUnits]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [step]);

  // ตรวจ over-receive ทุกครั้งที่ poNo / materialCode / batchNo / qty เปลี่ยน
  useEffect(() => {
    setIsOverReceive(false);
    setOverReceiveMsg("");
    if (!poNo || !materialCode || !batchNo || qty < 1) return;
    api.checkOverReceive(poNo, materialCode, batchNo, qty).then(check => {
      if (check?.isOver) {
        setIsOverReceive(true);
        setOverReceiveMsg(
          `จำนวนเกิน PO!\nPO: ${check.qty_po} ลัง  |  รับแล้ว: ${check.received} ลัง  |  คงเหลือ: ${check.remaining} ลัง\nกำลังจะรับ: ${qty} ลัง`
        );
      }
    });
  }, [poNo, materialCode, batchNo, qty]);

  // Map: location_code → balance rows
  const locBalanceMap = new Map<string, InventoryBalanceDetail[]>();
  for (const b of allBalance as InventoryBalanceDetail[]) {
    if ((b.qty_carton ?? 0) <= 0 && (b.qty_partial ?? 0) <= 0) continue;
    const arr = locBalanceMap.get(b.location_code ?? "") ?? [];
    arr.push(b);
    locBalanceMap.set(b.location_code ?? "", arr);
  }

  const { data: locBalance = [] } = useQuery<InventoryBalanceDetail[]>({
    queryKey: ["balByLoc", selectedLoc],
    queryFn:  () => api.getBalanceByLocation(selectedLoc),
    enabled:  !!selectedLoc && step === 3,
  });

  const { data: cartonPerLayer = 1 } = useQuery({
    queryKey: ["cartonPerLayer", materialCode],
    queryFn:  () => api.getCartonPerLayer(materialCode),
    enabled:  !!materialCode,
  });

  const locUsed = locBalance.reduce((s, b) => s + (b.qty_carton ?? 0), 0);
  const locCap  = (() => {
    const l = (allLocations as LocationDetail[]).find(x => x.location_code === selectedLoc);
    return l ? calcCapacity(l.stack_layer, cartonPerLayer) : 0;
  })();

  // ── Handlers ──────────────────────────────────────────

  // เมื่อ material code เปลี่ยน → lookup ชื่อ
  const handleCodeChange = (val: string) => {
    const code = val.trim().toUpperCase();
    setMaterialCode(code);
    setMaterialDesc("");
    setFdaCategoryDesc("");
    setDescNotFound(false);
    if (codeDebounce.current) clearTimeout(codeDebounce.current);
    if (!code) return;
    setDescLoading(true);
    codeDebounce.current = setTimeout(async () => {
      const p = await api.getMasterProductByCode(code);
      setDescLoading(false);
      if (p) { setMaterialDesc(p.material_desc ?? ""); setFdaCategoryDesc(p.fda_category_desc ?? ""); setDescNotFound(false); }
      else    { setDescNotFound(true); }
    }, 400);
  };

  // ค้นหาชื่อยา → แสดง dropdown
  const handleNameSearch = (val: string) => {
    setNameSearch(val);
    setShowNameDrop(true);
    if (nameDebounce.current) clearTimeout(nameDebounce.current);
    if (!val.trim()) { setNameSuggestions([]); return; }
    setNameSearching(true);
    nameDebounce.current = setTimeout(async () => {
      const search = val.trim().toLowerCase();
      const results = await api.searchMasterProduct(val);
      setNameSuggestions(results.sort((a, b) => {
        const aDesc = (a.material_desc ?? "").toLowerCase();
        const bDesc = (b.material_desc ?? "").toLowerCase();
        const aIndex = aDesc.indexOf(search);
        const bIndex = bDesc.indexOf(search);
        if (aIndex !== bIndex) return aIndex - bIndex;
        return aDesc.localeCompare(bDesc);
      }));
      setNameSearching(false);
    }, 300);
  };

  // เลือกสินค้าจาก dropdown → fill ทั้ง code + name
  const handleSelectProduct = (p: MasterProduct) => {
    setMaterialCode(p.material_code);
    setMaterialDesc(p.material_desc ?? "");
    setNameSearch("");
    setNameSuggestions([]);
    setShowNameDrop(false);
  };

  const handleScan = (raw: string) => {
    setCameraOpen(false);
    const parsed = parseBarcode(raw);
    if (parsed.material_code) handleCodeChange(parsed.material_code);
    if (parsed.unit)          setUnit(parsed.unit);
    if (parsed.batch_no)      setBatchNo(parsed.batch_no);
    if (parsed.qty)           setQty(parsed.qty);
    if (parsed.year)          setYear(parsed.year);
    if (parsed.po_no)         setPoNo(parsed.po_no);
  };

  const handleLocScan = (raw: string) => {
    setLocCameraOpen(false);
    const code = raw.trim().toUpperCase();
    const found = (allLocations as LocationDetail[]).find(l => l.location_code === code);
    if (found) {
      handleSelectLocation(code);
    } else {
      setLocSearch(code);
    }
  };

  const handleSelectLocation = async (code: string) => {
    setSelectedLoc(code); setValidating(true); setValResults([]);
    setValStatus(""); /* setLocConfirmScan(""); */ setStep(3); // [QR-CONFIRM-DISABLED]
    try {
      const r = await validateMove({
        material_code: materialCode,
        batch_no:      batchNo || null,
        qty_carton:    qty,
        location_to:   code,
        movement_type: "PUT",
        shelf_life:    null,
      });
      setValResults(r.results); setValStatus(r.overall);
      if (r.results.some(x => x.result === "FAIL")) setValModal(true);
    } finally { setValidating(false); }
  };

  const handleConfirm = async () => {
    if (!materialCode || !selectedLoc) return;
    setConfirming(true); setConfirmError("");
    try {
      const { data: mov, error } = await api.createMovement({
        material_code:  materialCode,
        batch_no:       batchNo || undefined,
        location_to:    selectedLoc,
        qty_carton:     qty,
        partial:        partial,
        qty_partial:    partial ? qtyPartial : 0,
        partial_unit:   partial ? partialUnit : undefined,
        movement_type:  "Received",
        created_by:     user?.user_name || "unknown",
        material_doc:   matdoc || undefined,
        po_no:          poNo   || undefined,
        // base_unit_code: unit   || undefined,
        base_unit_code: "KAR",
        year:           year   || undefined,
      });
      if (error) { setConfirmError(error); return; }
      if (mov) setCreatedMovId(mov.id);
      qc.invalidateQueries({ queryKey: ["locations"] });
      qc.invalidateQueries({ queryKey: ["balByLoc"] });
      qc.invalidateQueries({ queryKey: ["mobileDashboard"] });
      setStep(4);
    } finally { setConfirming(false); }
  };

  const reset = () => {
    setStep(1);
    setMaterialCode(""); setMaterialDesc(""); setDescLoading(false); setDescNotFound(false);
    setBatchNo(""); setQty(1); setPartial(false);
    setQtyPartial(0); setPartialUnit("Piece"); setMatdoc(""); setPoNo(""); setYear(""); setUnit(""); setSelectedPlant(""); setSelectedSloc("");
    setSelectedLoc(""); setLocSearch("");
    setNameSearch(""); setNameSuggestions([]); setShowNameDrop(false);
    setValResults([]); setValStatus(""); setConfirmError(""); setCreatedMovId(null);
    setFilterStatus("all"); setFilterZone("all"); setFilterRows(new Set()); setFilterCols(new Set()); setFilterLocType("all");
  };

  const step1Ready = !!materialCode && !!selectedPlant && !!selectedSloc && qty >= 1 && /* !!matdoc.trim() && */ !!batchNo.trim() && (!partial || qtyPartial >= 1) && !isOverReceive;
  // [QR-CONFIRM-DISABLED] needsConfirmScan / locConfirmScan → ถูกแทนด้วย Receiving Check (Function-12)
  // const needsConfirmScan = valStatus !== "" && valStatus !== "PASS";
  const canConfirm = !validating && valStatus !== "BLOCK";//&&
    // (!needsConfirmScan || locConfirmScan === selectedLoc);
  const selectedLocDetail = (allLocations as LocationDetail[]).find(l => l.location_code === selectedLoc);
  // const toNumber = createdMovId ? `TO-${createdMovId.replace(/-/g, "").slice(0, 10).toUpperCase()}` : "—";

  // Filter options
  const uniqueZones = Array.from(new Set(activeLocations.map(l => l.location_zone_desc).filter(Boolean))) as string[];
  const uniqueRows  = Array.from(new Set(activeLocations.map(l => l.row).filter(Boolean))).sort() as string[];
  const uniqueCols  = Array.from(new Set(activeLocations.map(l => l.column).filter(Boolean))).sort() as string[];
  const locsInZone  = filterZone === "all" ? activeLocations : activeLocations.filter(l => l.location_zone_desc === filterZone);
  const uniqueLocTypes = Array.from(new Set(locsInZone.map(l => l.location_type_desc).filter(Boolean))) as string[];


  const activeFilterCount =
    (filterStatus !== "all" ? 1 : 0) + (filterZone !== "all" ? 1 : 0) +
    (filterRows.size > 0 ? 1 : 0) + (filterCols.size > 0 ? 1 : 0) + (filterLocType !== "all" ? 1 : 0);

  const isLocFull = (l: LocationDetail) =>
    l.stack_layer > 0 && l.total_qty_carton >= calcCapacity(l.stack_layer, cartonPerLayer);

  const filteredLocs = activeLocations
    .filter(l => {
      // ซ่อน location ที่คำนวณ capacity ไม่ได้ (stack_layer = 0)
      if (l.stack_layer <= 0) return false;

      const items = locBalanceMap.get(l.location_code) ?? [];
      const cap   = calcCapacity(l.stack_layer, cartonPerLayer);
      const used  = items.reduce((s, b) => s + (b.qty_carton ?? 0), 0);
      const remaining = cap - used;

      if (items.length > 0) {
        // ซ่อนถ้า carton_per_layer ของของในนั้น ≠ ของที่จะเอาเข้า
        const locCpl = items[0].carton_per_layer;
        if (locCpl !== null && locCpl !== cartonPerLayer) return false;
      }

      // ซ่อนถ้าพื้นที่ที่เหลือรับของที่จะเอาเข้าไม่ได้
      if (remaining < qty) return false;

      if (locSearch) {
        const s = locSearch.toLowerCase();
        if (!l.location_code.toLowerCase().includes(s) &&
            !(l.location_zone_desc ?? "").toLowerCase().includes(s) &&
            !(l.location_type_desc ?? "").toLowerCase().includes(s)) return false;
      }
      if (filterStatus === "empty" && l.total_qty_carton > 0) return false;
      if (filterStatus === "has"   && l.total_qty_carton === 0) return false;
      if (filterZone !== "all" && l.location_zone_desc !== filterZone) return false;
      if (filterRows.size > 0 && !filterRows.has(l.row ?? "")) return false;
      if (filterCols.size > 0 && !filterCols.has(l.column ?? "")) return false;
      if (filterLocType !== "all" && l.location_type_desc !== filterLocType) return false;
      return true;
    })
    .sort((a, b) => a.location_code.localeCompare(b.location_code));

  // ── Layout ────────────────────────────────────────────

  return (
    <>
    {cameraOpen && (
      <CameraScanner onScan={handleScan} onClose={() => setCameraOpen(false)} />
    )}
    {locCameraOpen && (
      <CameraScanner onScan={handleLocScan} onClose={() => setLocCameraOpen(false)} />
    )}
    <div className="min-h-dvh flex flex-col bg-[var(--card)] md:ml-[210px]">

      {/* Header */}
      <header className="bg-[var(--bg)] border-b border-[var(--border)] sticky top-0 z-10">
        <div className="px-4 sm:px-6">
          <div className="flex items-center gap-3 py-3">
            <button
              onClick={() => { if (step > 1) { if (step === 2) setLocSearch(""); setStep((step - 1) as Step); } else router.back(); }}
              className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[var(--text2)] hover:text-[var(--text1)] hover:bg-[var(--surface-hi)] transition-all -ml-1.5 shrink-0${step === LAST_STEP ? " hidden" : step === 1 ? " md:hidden" : ""}`}>
              <ArrowLeft size={15} />
              <span className="text-sm font-medium">Back</span>
            </button>
            <div>
              <div className="flex items-baseline gap-1">
                <h1 className="text-[var(--text1)] font-bold text-base leading-tight">Putaway</h1>
                <h3 className="text-[13px] text-[var(--text3)]">รับสินค้าเข้าคลัง</h3>
              </div>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-[var(--brand)] text-xs font-medium">Step {step}/4</span>
                <StepDots step={step} />
              </div>
            </div>
          </div>
          <div className="h-0.5 bg-[var(--surface)] rounded-full -mx-4">
            <div className="h-0.5 bg-[var(--brand)] rounded-full transition-all duration-500"
              style={{ width: `${(step / LAST_STEP) * 100}%` }} />
          </div>
        </div>
      </header>

      {/* Content */}
      <main className="flex-1 overflow-y-auto pb-44">
        <div className="px-4 sm:px-6 py-4 flex flex-col gap-4">

          {/* Over-receive warning modal */}
          {overReceiveMsg && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-6">
              <div className="card w-full max-w-sm p-5 space-y-4">
                <div className="flex items-center gap-2 text-[var(--fail)]">
                  <AlertTriangle className="w-5 h-5 shrink-0" />
                  <span className="font-semibold">จำนวนเกิน PO</span>
                </div>
                <p className="text-sm text-[var(--text1)] whitespace-pre-line">{overReceiveMsg}</p>
                <button
                  className="w-full btn-primary bg-[var(--fail)] hover:bg-[var(--fail)]"
                  onClick={() => setOverReceiveMsg("")}
                >
                  รับทราบ
                </button>
              </div>
            </div>
          )}

          {/* ══ STEP 1 — ข้อมูลสินค้า ══ */}
          {step === 1 && (
            <>
              {isOverReceive && (
                <div className="flex items-start gap-2 px-4 py-3 rounded-xl bg-[var(--fail-bg)] border border-[var(--fail-border)] text-[var(--fail)] text-sm whitespace-pre-line">
                  <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{overReceiveMsg}</span>
                </div>
              )}
              {/* Scan hint */}
              <div className="card overflow-hidden">
                <CardHeader>สแกน / พิมพ์รหัสสินค้า</CardHeader>
                <div className="p-4 space-y-3">
                  <button
                    onClick={() => setCameraOpen(true)}
                    className="w-full border-2 border-dashed border-[var(--brand)] bg-[var(--surface)] rounded-xl h-20 flex flex-col items-center justify-center gap-1.5 active:scale-[0.98] transition-transform">
                    <Camera size={20} className="text-[var(--brand)]" />
                    <p className="text-[var(--brand)] text-sm font-medium">แตะเพื่อสแกน Barcode</p>
                  </button>
                  {/* <ScanInput
                    onScan={handleScan}
                    autoFocus
                    placeholder="พิมพ์หรือสแกน Material Code…"
                  /> */}
                </div>
              </div>

              {/* Item info form */}
              <div className="card overflow-hidden">
                <CardHeader>ข้อมูลสินค้า</CardHeader>
                <div className="px-4 py-3 space-y-3">
                  {/* ค้นหาชื่อยา */}
                  <div className="relative">
                    <label className="label">ค้นหาชื่อยา</label>
                    <div className="relative">
                      {!nameSearch && <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text3)]" />}
                      <input
                        className={`inp ${!nameSearch ? "pl-8" : ""}`}
                        placeholder="     ค้นหาด้วยชื่อหรือรหัสยา"
                        value={nameSearch}
                        onChange={e => handleNameSearch(e.target.value)}
                        onFocus={() => nameSearch && setShowNameDrop(true)}
                        onBlur={() => setTimeout(() => setShowNameDrop(false), 150)}
                        autoComplete="off"
                      />
                      {nameSearching && (
                        <div className="absolute right-3 top-1/2 -translate-y-1/2 w-3 h-3 border-2 border-[var(--brand)] border-t-transparent rounded-full animate-spin" />
                      )}
                    </div>
                    {showNameDrop && nameSuggestions.length > 0 && (
                      <div className="absolute z-20 left-0 right-0 mt-1 card shadow-xl overflow-hidden max-h-60 overflow-y-auto">
                        {nameSuggestions.map(p => (
                          <button
                            key={p.material_code}
                            className="w-full text-left px-3 py-2.5 hover:bg-[var(--surface-hi)] border-b border-[var(--border)] last:border-0 transition-colors"
                            onMouseDown={() => handleSelectProduct(p)}
                          >
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs text-[var(--brand)] shrink-0">{p.material_code}</span>
                              {/* {p.brand && <span className="badge badge-warn text-[9px]">{p.brand}</span>} */}
                            </div>
                            <div className="text-xs text-[var(--text1)] mt-0.5 leading-snug">{p.material_desc ?? "—"}</div>
                          </button>
                        ))}
                      </div>
                    )}
                    {showNameDrop && !nameSearching && nameSearch.length > 1 && nameSuggestions.length === 0 && (
                      <div className="absolute z-20 left-0 right-0 mt-1 card px-3 py-3 text-xs text-[var(--text3)]">
                        ไม่พบสินค้าที่ตรงกับ "{nameSearch}"
                      </div>
                    )}
                  </div>
                  {/* Material Code */}
                  <div>
                    <label className="label">รหัสสินค้า<span className="text-[var(--fail)]">*</span></label>
                    <input
                      className="inp font-mono bg-[var(--surface)] text-[var(--text2)]"
                      placeholder="เช่น G10561103"
                      value={materialCode}
                      readOnly
                      // onChange={e => handleCodeChange(e.target.value)}
                    />
                  </div>

                  {/* Material Name — read-only display, auto-fill เมื่อสแกน/พิมพ์ mat code */}
                  <div>
                    <label className="label">
                      ชื่อสินค้า
                      {descLoading && <span className="ml-1 text-[var(--text3)] font-normal text-[10px]">กำลังค้นหา…</span>}
                    </label>
                    <div className="relative">
                      <div className={`inp pr-8 min-h-[44px] flex items-center ${!materialDesc ? "text-[var(--text3)]" : "text-[var(--text1)]"}`}>
                        {descLoading
                          ? <span className="text-[var(--text3)] text-sm">กำลังค้นหา…</span>
                          : materialDesc || <span className="text-sm">—</span>
                        }
                      </div>
                      {descLoading && (
                        <div className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 border-2 border-[var(--brand)] border-t-transparent rounded-full animate-spin" />
                      )}
                    </div>
                  </div>



                  <div>
                    <label className="label">Batch / Lot No <span className="text-[var(--fail)]">*</span></label>
                    <input
                      className="inp bg-[var(--surface)] text-[var(--text2)]"
                      placeholder="เช่น 26F02006"
                      value={batchNo}
                      readOnly
                      // onChange={e => setBatchNo(e.target.value.trim().slice(0, 8))}
                    />
                  </div>

                  <div>
                    <label className="label">จำนวน (ลัง) <span className="text-[var(--fail)]">*</span></label>
                    <div className="flex items-center gap-2">
                      {/* <button
                        type="button"
                        onClick={() => setQty(q => Math.max(1, q - 1))}
                        className="w-10 h-11 rounded-xl bg-[var(--card2)] border border-[var(--border)] text-[var(--text1)] text-xl font-bold hover:bg-[var(--surface-hi)] active:scale-95 transition-all">
                        −
                      </button> */}
                      <input
                        type="number"
                        min={1}
                        value={qty === 0 ? "" : qty}
                        // onChange={e => setQty(e.target.value === "" ? 0 : parseInt(e.target.value) || 0)}
                       readOnly
                        className="w-50 h-11 text-center font-bold text-[var(--brand)] text-xl font-mono rounded-xl bg-[var(--surface)] border border-[var(--border)] outline-none"
                      />
                      {/* <button
                        type="button"
                        onClick={() => setQty(q => q + 1)}
                        className="w-10 h-11 rounded-xl bg-[var(--card2)] border border-[var(--border)] text-[var(--text1)] text-xl font-bold hover:bg-[var(--surface-hi)] active:scale-95 transition-all">
                        +
                      </button> */}
                    </div>
                  </div>

                  {/* {matdoc && (
                    <div>
                      <label className="label">เลขที่การรับเข้า</label>
                      <input
                        className="inp font-mono bg-[var(--surface)] text-[var(--text2)]"
                        value={matdoc}
                        readOnly
                      />
                    </div>
                  )} */}

                  {/* PO No — ได้จากสแกน barcode (parts[7]) หรือกรอกเอง ใช้ match Inventory_PO */}
                  <div>
                    <label className="label">เลขที่ PO</label>
                    <input
                      className="inp font-mono bg-[var(--surface)] text-[var(--text2)]"
                      placeholder="เช่น 4500000001"
                      value={poNo}
                      readOnly
                      // onChange={e => setPoNo(e.target.value.trim())}
                    />
                  </div>
                </div>

                {/* Partial */}
                <div className="px-4 py-3 border-t border-[var(--border)] space-y-3">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input type="checkbox" checked={partial} onChange={e => {
                      setPartial(e.target.checked);
                      if (!e.target.checked) setQtyPartial(0);
                    }}
                      className="w-4 h-4 rounded accent-[var(--brand)]" />
                    <span className="text-sm text-[var(--text2)]">ลังเศษ</span>
                  </label>
                  {partial && (
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min={0}
                        value={qtyPartial === 0 ? "" : qtyPartial}
                        onChange={e => setQtyPartial(e.target.value === "" ? 0 : Math.max(0, parseInt(e.target.value) || 0))}
                        placeholder="จำนวน"
                        className="inp w-24 text-right text-sm font-mono"
                      />
                      <input
                        className="inp w-32 text-sm font-mono bg-[var(--surface)] text-[var(--text2)] text-center"
                        value={partialUnit}
                        readOnly
                        placeholder="—"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Plant / Sloc */}
              <div className="card overflow-hidden">
                <SelectField
                  label="โรงงาน (PLANT)"
                  value={selectedPlant}
                  onChange={v => { setSelectedPlant(v); setSelectedSloc(""); }}
                  options={(plantList as Array<{ plant: string; plant_label: string }>).map(p => ({ value: p.plant, label: p.plant_label ?? p.plant }))}
                />
                <SelectField
                  label="คลัง (SLOC)"
                  value={selectedSloc}
                  onChange={setSelectedSloc}
                  options={(slocList as Array<{ sloc: string; sloc_label: string }>)
                    .filter(s => s.sloc === "W100")
                    .map(s => ({ value: s.sloc, label: s.sloc_label ?? s.sloc }))}
                  disabled={!selectedPlant}
                />
              </div>
            </>
          )}

          {/* ══ STEP 2 — เลือก Location ══ */}
          {step === 2 && (
            <>
              {/* Search + Scan + Filter toggle */}
              <div className="flex gap-2">
                <div className="relative flex-1">
                  {!locSearch && <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text3)]" />}
                  <input
                    className={`inp w-full text-sm ${!locSearch ? "pl-8" : ""}`}
                    placeholder="    ค้นหาตำแหน่งจัดเก็บ…"
                    value={locSearch}
                    onChange={e => setLocSearch(e.target.value)}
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
                  hideBlocked
                  uniqueZones={uniqueZones}
                  uniqueRows={uniqueRows}
                  uniqueCols={uniqueCols}
                  uniqueLocTypes={uniqueLocTypes}
                  excludeStatuses={["active", "full"]}
                  filterStatus={filterStatus}
                  onFilterStatus={setFilterStatus}
                  filterZone={filterZone}
                  onFilterZone={v => { setFilterZone(v); setFilterLocType("all"); }}
                  filterRows={filterRows}
                  onFilterRows={setFilterRows}
                  filterCols={filterCols}
                  onFilterCols={setFilterCols}
                  filterLocType={filterLocType}
                  onFilterLocType={setFilterLocType}
                  activeFilterCount={activeFilterCount}
                  onClear={() => { setFilterStatus("all"); setFilterZone("all"); setFilterRows(new Set()); setFilterCols(new Set()); setFilterLocType("all"); }}
                />
              )}

              {/* Item summary */}
              <div className="card px-4 py-3 flex gap-4 text-sm">
                <div className="flex-1 space-y-1">
                  <div className="flex justify-between">
                    <span className="text-[var(--text3)]">รหัสสินค้า</span>
                    <span className="font-mono font-semibold text-[var(--text1)]">{materialCode}</span>
                  </div>
                  {materialDesc && (
                    <div className="flex justify-between gap-4">
                      <span className="text-[var(--text3)] shrink-0">ชื่อสินค้า</span>
                      <span className="text-[var(--text1)] text-xs text-right leading-snug">{materialDesc}</span>
                    </div>
                  )}                  
                  {fdaCategoryDesc && (
                    <div className="flex items-center justify-between py-2.5 border-b border-[var(--border)]">
                      <span className="text-[var(--text3)] text-sm">ประเภทยา</span>
                      <FdaTag category={fdaCategoryDesc} />
                    </div>
                  )}
                  {batchNo && (
                    <div className="flex justify-between">
                      <span className="text-[var(--text3)]">Batch</span>
                      <span className="font-mono text-[var(--text1)]">{batchNo}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-[var(--text3)]">จำนวน</span>
                    <span className="font-mono  text-[var(--text1)]">{qty} ลัง</span>
                  </div>


                  <div className="flex justify-between">
                    <span className="text-[var(--text3)]">จำนวน(ลังเศษ)</span>
                    <span className="font-mono  text-[var(--text1)]">{qtyPartial} {partialUnit}</span>
                  </div>
                  {/* {matdoc && (
                    <div className="flex justify-between">
                      <span className="text-[var(--text3)]">เลขที่การรับเข้า</span>
                      <span className="font-mono text-[var(--text1)]">{matdoc}</span>
                    </div>
                  )} */}
                  {poNo && (
                    <div className="flex justify-between">
                      <span className="text-[var(--text3)]">เลขที่ PO</span>
                      <span className="font-mono text-[var(--text1)]">{poNo}</span>
                    </div>
                  )}
                  {/* {year && (
                    <div className="flex justify-between">
                      <span className="text-[var(--text3)]">ปี</span>
                      <span className="font-mono text-[var(--text1)]">{year}</span>
                    </div>
                  )} */}
                </div>
              </div>

              {/* Location list */}
              <div>
                <div className="text-xs font-bold text-[var(--text2)] uppercase tracking-wider mb-2">
                  ตำแหน่งจัดเก็บ ({filteredLocs.length})
                </div>
                <div className="flex flex-col gap-2">
                  {filteredLocs.length === 0 && (
                    <div className="card px-4 py-6 text-center text-[var(--text3)] text-sm">ไม่พบตำแหน่งจัดเก็บ</div>
                  )}
                  {filteredLocs.map(l => {
                    const isFull = isLocFull(l);
                    const items       = locBalanceMap.get(l.location_code) ?? [];
                    return (
                      <div key={l.location_code} className="card overflow-hidden">
                        {/* Location header */}
                        <button
                          onClick={() => handleSelectLocation(l.location_code)}
                          className="w-full text-left px-4 py-3 hover:bg-[var(--surface-hi)] active:scale-[0.98] transition-all border-b border-[var(--border)]">
                          <div className="flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className={`text-lg font-bold font-mono leading-tight ${isFull ? "text-[var(--text3)]" : "text-[var(--text1)]"}`}>{l.location_code}</div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <ZoneTag zone={l.location_zone_desc} />
                              <ChevronRight size={14} className="text-[var(--text3)]" />
                            </div>
                          </div>
                        </button>
                        {/* Items in location */}
                        {items.length > 0 && (
                          <div className="border-t border-[var(--border)] divide-y divide-[var(--border)]">
                            {items.map(b => (
                              <div
                                key={(b.material_code ?? "") + (b.batch_no ?? "")}
                                className="px-4 py-2.5"
                              >
                                {/* Row 1: รหัสยา + FDA tag + วันในคลัง + จำนวน */}
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                                    <span className="font-mono text-xs font-semibold text-[var(--brand)] shrink-0">{b.material_code}</span>
                                    <FdaTag category={b.fda_category_desc} />
                                    {b.created_date && (() => {
                                      const days = Math.floor((Date.now() - new Date(b.created_date).getTime()) / 86400000);
                                      return (
                                        <span className={`shrink-0 text-[10px] px-1.5 py-0.5 rounded border font-medium ${
                                          "border-gray-300 bg-white text-black"
                                        }`}>
                                          {days} วันในคลัง
                                        </span>
                                      );
                                    })()}
                                  </div>
                                  <div className="text-right shrink-0">
                                    <span className="font-mono text-sm font-bold text-[var(--text1)]">{b.qty_carton} ลัง</span>
                                    {(b.qty_partial ?? 0) > 0 && (
                                      <div className="text-[var(--warn)] text-[10px]">+{b.qty_partial} {b.partial_unit ?? "Piece"}</div>
                                    )}
                                  </div>
                                </div>
                                {/* Row 2: ชื่อยา */}
                                {matNameMap.get(b.material_code ?? "") && (
                                  <div className="text-xs text-[var(--text1)] mt-0.5 leading-snug">{matNameMap.get(b.material_code ?? "")}</div>
                                )}
                                {/* Row 3: Batch */}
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
              </div>
            </>
          )}

          {/* ══ STEP 3 — ยืนยัน Putaway ══ */}
          {step === 3 && (
            <>
              <div className="rounded-xl bg-[var(--card2)] border border-[var(--brand-20)] p-5 text-center">
                <div className="text-[var(--text3)] text-xs mb-1 uppercase tracking-wider">Location ที่เลือก</div>
                <div className="text-[var(--brand)] text-5xl font-bold font-mono tracking-wider mt-1">{selectedLoc}</div>
                {selectedLocDetail && (
                  <div className="text-[var(--text3)] text-xs mt-2">{locDesc(selectedLocDetail)}</div>
                )}
                {validating && <div className="mt-2 text-[var(--brand)] text-xs animate-pulse">กำลังตรวจสอบ…</div>}
              </div>

              <div className="card overflow-hidden">
                <CardHeader 
                // badge={
                //   valStatus === "BLOCK" ? <span className="badge badge-fail text-[10px]">✗ ไม่ผ่าน</span>
                //   : valStatus === "WARN" ? <span className="badge badge-warn text-[10px]">⚠ คำเตือน</span>
                //   : valStatus === "PASS" ? <span className="badge badge-ok text-[10px]">✓ ผ่าน</span>
                //   : null
                // }
                >รายละเอียดการรับสินค้า</CardHeader>
                <div className="px-4">
                  <InfoRow label="รหัสสินค้า"    value={materialCode} accent="text-[var(--text1)]" />
                  {materialDesc && <InfoRow label="ชื่อสินค้า" value={materialDesc} />}
                  {fdaCategoryDesc && (
                    <div className="flex items-center justify-between py-2.5 border-b border-[var(--border)]">
                      <span className="text-[var(--text3)] text-sm">ประเภทยา</span>
                      <FdaTag category={fdaCategoryDesc} />
                    </div>
                  )}
                  {batchNo  && <InfoRow label="Batch"  value={batchNo} />}
                  {/* {matdoc && <InfoRow label="เลขที่การรับเข้า" value={matdoc} accent="text-[var(--text1)]" />} */}
                  {poNo     && <InfoRow label="PO No"            value={poNo}    accent="text-[var(--text1)]" />}
                  <InfoRow label="จำนวน"        value={`${qty} ลัง`} accent="text-[var(--text1)]" />
                  <InfoRow label="จำนวนลังเศษ"      value={`${qtyPartial} ${partialUnit}`} accent="text-[var(--text1)]" />
                  <InfoRow label="ตำแหน่งจัดเก็บ"     value={selectedLoc} accent="text-[var(--text1)]" />
                  <InfoRow label="ใช้ไปแล้ว"  value={`${locUsed}/${locCap} ลัง`} accent="text-[var(--text1)]" />
                  <InfoRow label="โรงงาน / คลัง" value={`${selectedPlant} / ${selectedSloc}`} />
                </div>
              </div>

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
                  Rule ไม่ผ่าน — กรุณาเลือกตำแหน่งจัดเก็บใหม่
                </div>
              )}

              {/* [QR-CONFIRM-DISABLED] สแกน QR location เพื่อยืนยัน → เปลี่ยนเป็น Receiving Check (Function-12) แทน
              {needsConfirmScan && valStatus !== "BLOCK" && (
                <div className="card overflow-hidden">
                  <CardHeader>
                    <div className="flex items-center gap-1.5"><QrCode size={13} />ยืนยัน LOCATION ด้วยการสแกน</div>
                  </CardHeader>
                  <div className="p-4 space-y-3">
                    <div className={`border-2 border-dashed rounded-xl p-4 text-center transition-colors ${
                      locConfirmScan === selectedLoc
                        ? "border-[var(--ok-border)] bg-[var(--ok-bg)]"
                        : "border-[var(--brand-40)] bg-[var(--brand-5)]"
                    }`}>
                      {locConfirmScan === selectedLoc
                        ? <div className="text-[var(--ok)] text-sm font-semibold">✓ ยืนยันแล้ว</div>
                        : <>
                            <div className="text-[var(--brand)] font-semibold text-sm">Scan Label บน {selectedLoc}</div>
                            <div className="text-[var(--text3)] text-xs mt-1">สแกนเพื่อยืนยันตำแหน่ง</div>
                          </>
                      }
                    </div>
                    <ScanInput onScan={v => setLocConfirmScan(v)} placeholder={`สแกน label ${selectedLoc}…`} />
                  </div>
                </div>
              )}
              */}

              {confirmError && (
                <div className="card border-[var(--fail-border)] px-4 py-3 text-[var(--fail)] text-sm">{confirmError}</div>
              )}
            </>
          )}

          {/* ══ STEP 4 — สำเร็จ ══ */}
          {step === LAST_STEP && (
            <>
              <div className="rounded-xl bg-[var(--ok-bg)] border border-[var(--ok-border)] p-5 flex flex-col items-center text-center gap-2">
                <div className="w-10 h-10 rounded-full bg-[var(--ok-bg)] border border-[var(--ok-border)] flex items-center justify-center">
                  <PackageCheck size={22} className="text-[var(--ok)]" />
                </div>
                <div className="font-bold text-[var(--text1)] text-base">จัดเก็บสำเร็จ</div>
                <div className="text-[var(--ok)] text-sm">Stock อัปเดต Real-time แล้ว</div>
              </div>

              <div className="card overflow-hidden">
                <CardHeader 
                // badge={
                //   <span className="badge badge-ok text-[10px]">Confirmed</span>
                // }
                >รายละเอียดการรับสินค้า</CardHeader>
                <div className="px-4">
                  {/* <InfoRow label="TO Number"    value={toNumber}    accent="text-[var(--brand)]" /> */}
                  <InfoRow label="รหัสสินค้า"     value={materialCode} accent="text-[var(--text1)]" />
                  {materialDesc && <InfoRow label="ชื่อสินค้า" value={materialDesc} />}
                  {fdaCategoryDesc && (
                    <div className="flex items-center justify-between py-2.5 border-b border-[var(--border)]">
                      <span className="text-[var(--text3)] text-sm">ประเภทยา</span>
                      <FdaTag category={fdaCategoryDesc} />
                    </div>
                  )}
                  {batchNo  && <InfoRow label="Batch"  value={batchNo} />}
                  {/* {matdoc && <InfoRow label="เลขที่การรับเข้า" value={matdoc} accent="text-[var(--text1)]" />} */}
                  {poNo     && <InfoRow label="PO No"            value={poNo}    accent="text-[var(--text1)]" />}
                  {year && <InfoRow label="ปี" value={year} />}
                  {/* <InfoRow label="จำนวน"        value={`${qty} ลัง${partial ? ` + ${qtyPartial} pcs` : ""}`} accent="text-[var(--warn)]" /> */}
                  <InfoRow label="จำนวน"        value={`${qty} ลัง`} accent="text-[var(--text1)]" />
                  <InfoRow label="จำนวนลังเศษ"        value={`${qtyPartial} ${partialUnit}`} accent="text-[var(--text1)]" />
                  <InfoRow label="ตำแหน่งจัดเก็บ"     value={selectedLoc} accent="text-[var(--text1)]" />
                  <InfoRow label="โรงงาน / คลัง" value={`${selectedPlant} / ${selectedSloc}`} />
                  <InfoRow label="วันที่/เวลา"  value={new Date().toLocaleString("th-TH", { dateStyle: "short", timeStyle: "short" })} />
                </div>
              </div>
            </>
          )}

        </div>
      </main>

      {/* Bottom bar */}
      <div className="fixed bottom-[56px] md:bottom-0 left-0 right-0 md:left-[210px] bg-[var(--bg)] border-t border-[var(--border)] backdrop-blur-sm">
        <div className="px-4 sm:px-6 pb-4 pt-3 flex flex-col gap-2 max-w-lg mx-auto w-full">

          {step === 1 && (
            <PrimaryBtn onClick={() => setStep(2)} disabled={!step1Ready}>
              เลือกตำแหน่งจัดเก็บ ›
            </PrimaryBtn>
          )}


          {step === 3 && (
            <PrimaryBtn onClick={() => setConfirmModal(true)} disabled={!canConfirm} loading={confirming}>
              <span className="flex items-center justify-center gap-2">
                <PackageCheck size={18} />
                ยืนยันการรับเข้า
                <ChevronRight size={16} />
              </span>
            </PrimaryBtn>
          )}
          {step === 3 && (
            <button onClick={() => { setSelectedLoc(""); setLocSearch(""); setStep(2); }}
              className="btn btn-secondary w-full py-3">
              ← ย้อนกลับเลือกตำแหน่งใหม่
            </button>
          )}

          {step === LAST_STEP && (
            <>
              <PrimaryBtn onClick={reset}>+ รับสินค้าใหม่</PrimaryBtn>
              {/* <button onClick={() => router.push("/")} className="btn btn-secondary w-full py-3">หน้าหลัก</button> */}
            </>
          )}

          {/* {(step === 1 || step === 2) && ( */}
          {/* {step === 1 && (
            <button
              onClick={() => setCameraOpen(true)}
              className="w-full py-3.5 rounded-xl bg-[var(--secondary)] hover:bg-[var(--brand)] text-white font-bold text-sm tracking-widest flex items-center justify-center gap-2 active:scale-[0.98] transition-all">
              ⌘ SCAN BARCODE
            </button>
          )} */}
        </div>
      </div>
    </div>

    {/* ── Confirm Popup ──────────────────────────────── */}
    {confirmModal && (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setConfirmModal(false)}/>
        <div className="relative w-full max-w-sm card p-5 animate-in shadow-2xl space-y-4">
          <div className="flex items-center gap-2 text-[var(--text1)]">
            <PackageCheck size={20} className="text-[var(--brand)] shrink-0"/>
            <h3 className="font-bold text-base">ยืนยันการรับเข้า</h3>
          </div>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between gap-3">
              <span className="text-[var(--text3)] shrink-0">รหัสสินค้า</span>
              <span className="font-mono font-semibold text-[var(--text1)]">{materialCode}</span>
            </div>
            {materialDesc && (
              <div className="flex justify-between gap-3">
                <span className="text-[var(--text3)] shrink-0">ชื่อสินค้า</span>
                <span className="text-[var(--text1)] text-right text-xs leading-snug">{materialDesc}</span>
              </div>
            )}
            {batchNo && (
              <div className="flex justify-between gap-3">
                <span className="text-[var(--text3)] shrink-0">Batch</span>
                <span className="font-mono text-[var(--text1)]">{batchNo}</span>
              </div>
            )}
            <div className="flex justify-between gap-3">
              <span className="text-[var(--text3)] shrink-0">จำนวน</span>
              <span className="font-mono font-semibold text-[var(--brand)]">{qty} ลัง</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-[var(--text3)] shrink-0">ตำแหน่งจัดเก็บ</span>
              <span className="font-mono font-bold text-[var(--text1)]">{selectedLoc}</span>
            </div>
          </div>
          <div className="flex flex-col gap-2 pt-1">
            <PrimaryBtn onClick={() => { setConfirmModal(false); handleConfirm(); }} loading={confirming}>
              <span className="flex items-center justify-center gap-2">
                <PackageCheck size={16}/>ยืนยัน
              </span>
            </PrimaryBtn>
            <button onClick={() => setConfirmModal(false)} className="btn btn-secondary w-full py-3">ยกเลิก</button>
          </div>
        </div>
      </div>
    )}

    {/* ── Validation Alert Popup ──────────────────────── */}
    {valModal && (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => valStatus !== "BLOCK" && setValModal(false)}/>
        <div className="relative w-full max-w-sm card p-5 animate-in shadow-2xl">

          {/* Header */}
          <div className={`flex items-center gap-2 mb-4 ${valStatus === "BLOCK" ? "text-[var(--fail)]" : "text-[var(--warn)]"}`}>
            {valStatus === "BLOCK"
              ? <XCircle size={22} className="shrink-0"/>
              : <AlertTriangle size={22} className="shrink-0"/>}
            <h3 className="font-bold text-base">
              {valStatus === "BLOCK" ? "ไม่สามารถใช้ Location นี้ได้" : "มีคำเตือน"}
            </h3>
          </div>

          {/* Rule failures */}
          <div className="space-y-2 mb-5">
            {valResults.filter(r => r.result === "FAIL").map(r => (
              <div key={r.rule_code} className={`rounded-lg px-3 py-2.5 text-sm border ${
                r.severity === "BLOCK"
                  ? "bg-[var(--fail-bg,#2d1212)] border-[var(--fail-border)] text-[var(--fail)]"
                  : "bg-[var(--warn-bg)] border-[var(--warn)]/30 text-[var(--warn)]"
              }`}>
                                {/* <div className="font-semibold text-xs mb-0.5">{r.rule_code}</div>
                <div className="leading-snug">{r.fail_reason}</div> */}
                <div className="leading-snug">สินค้าไม่ตรงกับเงื่อนไขของที่อยู่นี้</div>
              </div>
            ))}
          </div>

          {/* Actions */}
          <div className="flex flex-col gap-2">
            {valStatus !== "BLOCK" && (
              <button
                onClick={() => setValModal(false)}
                className="btn btn-primary w-full py-3">
                รับทราบ — ดำเนินการต่อ
              </button>
            )}
            <button
              onClick={() => { setValModal(false); setSelectedLoc(""); /* setLocConfirmScan(""); */ setStep(2); }} // [QR-CONFIRM-DISABLED]
              className="btn btn-secondary w-full py-3">
              เลือกตำแหน่งจัดเก็บใหม่
            </button>
          </div>
        </div>
      </div>
    )}
    </>
  );
}
