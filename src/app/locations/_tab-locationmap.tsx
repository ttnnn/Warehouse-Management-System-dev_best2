"use client";
import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Warehouse } from "lucide-react";
import { LoadingSkeleton, EmptyState } from "@/components/ui";
import { usePlants, useLocations, useAllBalance } from "@/hooks/useWMS";
import { useQuery } from "@tanstack/react-query";
import { getInventorySnapshotByPlant, getCartonPerLayerBulk, type SnapshotItem } from "@/lib/api";
import { encodeId } from "@/lib/obfuscate";
import { calcCapacity } from "@/components/ui/WizardUI";
import type { LocationDetail, InventoryBalanceDetail } from "@/types";

// ─── Dropdown helper ──────────────────────────────────────────
function Sel({ label, value, onChange, options, placeholder = "ทั้งหมด" }: {
  label: string; value: string; onChange: (v: string) => void; options: string[]; placeholder?: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs text-[var(--text3)]">{label}</label>
      <div className="relative">
        <select className="inp w-full appearance-none pr-8" value={value} onChange={e => onChange(e.target.value)}>
          <option value="">{placeholder}</option>
          {options.map(o => <option key={o} value={o}>{o}</option>)}
        </select>
        <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text3)] pointer-events-none" />
      </div>
    </div>
  );
}

// ─── Card: plant 3100 (Inventory_Balance) ────────────────────
function LocationCard3100({ loc, balance, capacity, onClick }: {
  loc: LocationDetail;
  balance: InventoryBalanceDetail[];
  capacity: number;
  onClick: () => void;
}) {
  const totalQty = balance.reduce((s, b) => s + (b.qty_carton ?? 0), 0);
  const cap      = capacity;
  const isEmpty  = totalQty === 0;
  const isFull   = cap > 0 && totalQty >= cap;
  const first    = balance[0];

  const cardCls = isEmpty
    ? "card"
    : isFull
      ? "card !border-orange-300 !bg-orange-50 dark:!border-orange-700 dark:!bg-orange-950/40"
      : "card !border-teal-300 !bg-teal-50 dark:!border-teal-700 dark:!bg-teal-950/40";

  const qtyColor = isEmpty ? "text-[var(--text3)]" : isFull ? "text-orange-500" : "text-teal-600";

  return (
    <button onClick={onClick} className={`${cardCls} p-3 flex flex-col gap-1 text-left w-full active:scale-95 transition-transform`}>
      <span className="text-xs font-mono text-[var(--text3)]">{loc.location_code}</span>
      {!isEmpty && first ? (
        <>
          <span className="text-sm font-semibold text-[var(--text1)] leading-snug line-clamp-2">
            {first.material_desc ?? first.material_code ?? "—"}
          </span>
          <span className="text-xs text-[var(--text3)] font-mono">{first.batch_no ?? "—"}</span>
        </>
      ) : (
        <span className="text-xs text-[var(--text3)]">ว่าง</span>
      )}
      <span className={`text-sm font-bold mt-1 ${qtyColor}`}>
        {totalQty}{cap > 0 ? ` / ${cap}` : ""} <span className="font-normal text-xs">ลัง</span>
      </span>
    </button>
  );
}


// ─── Plant 3100 View ──────────────────────────────────────────
function Plant3100View({ plant, plantOptions, onPlantChange, selSloc, setSelSloc, selRow, setSelRow, selCol, setSelCol }: {
  plant: string;
  plantOptions: { value: string; label: string }[];
  onPlantChange: (v: string) => void;
  selSloc: string; setSelSloc: (v: string) => void;
  selRow:  string; setSelRow:  (v: string) => void;
  selCol:  string; setSelCol:  (v: string) => void;
}) {
  const router = useRouter();
  const { data: locations = [], isLoading: locLoading } = useLocations();
  const { data: allBalance = [], isLoading: balLoading } = useAllBalance();

  const locs = useMemo(() =>
    (locations as LocationDetail[]).filter(l => l.plant === plant),
    [locations, plant]
  );

  // filter options derived client-side
  const slocs   = useMemo(() => Array.from(new Set(locs.map(l => l.sloc).filter(Boolean))).sort() as string[], [locs]);
  const rows    = useMemo(() => Array.from(new Set(locs.map(l => l.row).filter(Boolean))).sort()  as string[], [locs]);
  const columns = useMemo(() => Array.from(new Set(locs.map(l => l.column).filter(Boolean))).sort() as string[], [locs]);

  const filtered = useMemo(() =>
    locs.filter(l =>
      (!selSloc || l.sloc   === selSloc) &&
      (!selRow  || l.row    === selRow)  &&
      (!selCol  || l.column === selCol)
    ),
    [locs, selSloc, selRow, selCol]
  );

  const balMap = useMemo(() => {
    const m = new Map<string, InventoryBalanceDetail[]>();
    for (const b of allBalance as InventoryBalanceDetail[]) {
      if (!b.location_code) continue;
      const arr = m.get(b.location_code) ?? [];
      arr.push(b);
      m.set(b.location_code, arr);
    }
    return m;
  }, [allBalance]);

  // carton_per_layer bulk fetch
  const matCodes = useMemo(() =>
    Array.from(new Set((allBalance as InventoryBalanceDetail[]).map(b => b.material_code).filter(Boolean))) as string[],
    [allBalance]
  );
  const { data: cplMap = new Map<string, number>() } = useQuery({
    queryKey: ["cartonPerLayerBulk", matCodes],
    queryFn:  () => getCartonPerLayerBulk(matCodes),
    enabled:  matCodes.length > 0,
    staleTime: 5 * 60_000,
  });

  const getCapacity = (loc: LocationDetail, bal: InventoryBalanceDetail[]) => {
    if (!loc.stack_layer) return 0;
    const matCode = bal[0]?.material_code;
    const cpl = matCode ? (cplMap.get(matCode) ?? 1) : 1;
    return calcCapacity(loc.stack_layer, cpl);
  };

  const stats = useMemo(() => {
    let filled = 0, full = 0, empty = 0;
    for (const loc of filtered) {
      const bal = balMap.get(loc.location_code) ?? [];
      const qty = bal.reduce((s, b) => s + (b.qty_carton ?? 0), 0);
      const cap = getCapacity(loc, bal);
      if (qty === 0)               empty++;
      else if (cap > 0 && qty >= cap) full++;
      else                         filled++;
    }
    return { filled, full, empty };
  }, [filtered, balMap]);

  if (locLoading || balLoading) return <LoadingSkeleton rows={4} />;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        {/* โรงงาน — rendered here so all 4 filters form a 2×2 grid */}
        <div className="flex flex-col gap-1">
          <label className="text-xs text-[var(--text3)]">โรงงาน</label>
          <div className="relative">
            <select className="inp w-full appearance-none pr-8" value={plant}
              onChange={e => onPlantChange(e.target.value)}>
              {plantOptions.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
            <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text3)] pointer-events-none" />
          </div>
        </div>
        <Sel label="คลัง"    value={selSloc} onChange={setSelSloc} options={slocs} />
        <Sel label="แถว (A)" value={selRow}  onChange={setSelRow}  options={rows} />
        <Sel label="ชั้น (B)" value={selCol} onChange={setSelCol}  options={columns} />
      </div>
      {filtered.length === 0
        ? <EmptyState icon={<Warehouse size={28} />} title="ไม่พบ Location" />
        : (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs text-[var(--text3)]">{filtered.length} ตำแหน่ง</span>
              <div className="flex items-center gap-3 text-xs">
                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[var(--ok)] inline-block" />{stats.filled}</span>
                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[var(--warn)] inline-block" />{stats.full}</span>
                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[var(--border)] inline-block" />{stats.empty}</span>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {filtered.map(loc => {
                const bal = balMap.get(loc.location_code) ?? [];
                const cap = getCapacity(loc, bal);
                return <LocationCard3100 key={loc.location_code} loc={loc} balance={bal} capacity={cap}
                  onClick={() => router.push(`/locations/${encodeId(loc.location_code)}`)} />;
              })}
            </div>
          </div>
        )
      }
    </div>
  );
}

// ─── Non-3100 View (Inventory_Snapshot) ──────────────────────
function SnapshotView({ plant }: { plant: string }) {
  const { data: items = [], isLoading } = useQuery({
    queryKey: ["snapshotItems", plant],
    queryFn: () => getInventorySnapshotByPlant(plant),
    enabled: !!plant,
    staleTime: 60_000,
  });

  if (isLoading) return <LoadingSkeleton rows={3} />;
  if ((items as SnapshotItem[]).length === 0) return <EmptyState icon={<Warehouse size={28} />} title="ไม่มีสินค้า" />;

  return (
    <div className="space-y-3">
      <p className="text-xs text-[var(--text3)]">{(items as SnapshotItem[]).length} รายการ</p>
      <div className="grid grid-cols-3 gap-2">
        {(items as SnapshotItem[]).map(item => (
          <div key={item.id} className="card p-3 flex flex-col gap-1">
            <span className="text-sm font-semibold text-[var(--text1)] leading-snug line-clamp-2">
              {item.material_desc ?? item.material_code ?? "—"}
            </span>
            <span className="text-xs text-[var(--text3)] font-mono">{item.batch_no ?? "—"}</span>
            <span className="text-sm font-bold mt-1 text-[var(--ok)]">
              {item.qty_unit != null ? item.qty_unit.toLocaleString() : "—"}
              <span className="font-normal text-xs ml-1">{item.base_unit_code ?? "กล่อง"}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Main Tab ─────────────────────────────────────────────────
export function TabLocationMap() {
  const { data: plants = [] } = usePlants();
  const [plant,   setPlant]   = useState("");
  const [selSloc, setSelSloc] = useState("");
  const [selRow,  setSelRow]  = useState("");
  const [selCol,  setSelCol]  = useState("");
  const activePlant = plant || plants[0]?.plant_code || "";
  const plantOptions = plants.map(p => ({
    value: p.plant_code,
    label: p.plant_code + (p.plant && p.plant !== p.plant_code ? ` — ${p.plant}` : ""),
  }));

  return (
    <div className="space-y-4">
      {activePlant === "3100"
        ? <Plant3100View key={activePlant} plant={activePlant}
            plantOptions={plantOptions}
            onPlantChange={v => { setPlant(v); setSelSloc(""); setSelRow(""); setSelCol(""); }}
            selSloc={selSloc} setSelSloc={v => { setSelSloc(v); setSelRow(""); setSelCol(""); }}
            selRow={selRow}   setSelRow={v => { setSelRow(v); setSelCol(""); }}
            selCol={selCol}   setSelCol={setSelCol}
          />
        : (
          <>
            <div className="flex flex-col gap-1 w-1/2 pr-1.5">
              <label className="text-xs text-[var(--text3)]">โรงงาน</label>
              <div className="relative">
                <select className="inp w-full appearance-none pr-8" value={activePlant}
                  onChange={e => setPlant(e.target.value)}>
                  {plantOptions.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
                </select>
                <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text3)] pointer-events-none" />
              </div>
            </div>
            {activePlant && <SnapshotView key={activePlant} plant={activePlant} />}
          </>
        )
      }
    </div>
  );
}
