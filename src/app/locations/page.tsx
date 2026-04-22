"use client";
import { useState, useMemo } from "react";
import { Plus, MapPin, Search, ArrowLeft, ChevronLeft, ChevronRight, SlidersHorizontal, LayoutGrid, List } from "lucide-react";
import type { LocationDetail } from "@/types";
import LocationFilterPanel from "@/components/ui/LocationFilterPanel";
import { useRouter } from "next/navigation"
const PAGE_SIZE = 20;
import AppLayout from "@/components/layout/AppLayout";
import { Modal, PageHeader, EmptyState, Field, StatusBadge, LoadingSkeleton } from "@/components/ui";
import { useLocations, useLocationTypes, useLocationZones, useCreateLocation } from "@/hooks/useWMS";
import { encodeId } from "@/lib/obfuscate";
import { TabLocationMap } from "./_tab-locationmap";

type TabKey = "list" | "map";

const TABS: { key: TabKey; label: string; icon: React.ElementType }[] = [
  { key: "map",  label: "Location Map", icon: LayoutGrid },
  { key: "list", label: "Locations",    icon: List },
];

export default function LocationsPage() {
  const { data: locations = [], isLoading } = useLocations();
  const { data: types = [] } = useLocationTypes();
  const { data: zones = [] } = useLocationZones();
  const createLocation = useCreateLocation();
  const router = useRouter()
  const [tab, setTab]                   = useState<TabKey>("map");
  const [addOpen, setAddOpen]           = useState(false);
  const [search, setSearch]             = useState("");
  const [page, setPage]                 = useState(1);
  const [filterOpen, setFilterOpen]     = useState(false);
  const [filterStatus, setFilterStatus] = useState<"all"|"active"|"empty"|"has"|"full"|"blocked">("all");
  const [filterZone, setFilterZone]     = useState("all");
  const [filterRows, setFilterRows]     = useState<Set<string>>(new Set());
  const [filterCols, setFilterCols]     = useState<Set<string>>(new Set());
  const [filterLocType, setFilterLocType] = useState("all");
  const [form, setForm] = useState({
    location_code: "", location_type_code: "", location_zone_code: "",
    plant: "", sloc: "", row: "", column: "", bin: "", stack_layer: 1,
  });

  const uniqueZones = useMemo(() =>
    Array.from(new Set((locations as LocationDetail[]).map(l => l.location_zone_desc).filter(Boolean))) as string[],
    [locations]);
  const uniqueRows = useMemo(() =>
    Array.from(new Set((locations as LocationDetail[]).map(l => l.row).filter(Boolean))).sort() as string[],
    [locations]);
  const uniqueCols = useMemo(() =>
    Array.from(new Set((locations as LocationDetail[]).map(l => l.column).filter(Boolean))).sort() as string[],
    [locations]);
  const uniqueLocTypes = useMemo(() => {
    const base = filterZone === "all" ? (locations as LocationDetail[]) : (locations as LocationDetail[]).filter(l => l.location_zone_desc === filterZone);
    return Array.from(new Set(base.map(l => l.location_type_desc).filter(Boolean))) as string[];
  }, [locations, filterZone]);


  const activeFilterCount =
    (filterStatus !== "all" ? 1 : 0) + (filterZone !== "all" ? 1 : 0) +
    (filterRows.size > 0 ? 1 : 0) + (filterCols.size > 0 ? 1 : 0) + (filterLocType !== "all" ? 1 : 0);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return (locations as LocationDetail[]).filter(l => {
      if (q && !l.location_code.toLowerCase().includes(q) &&
          !(l.location_zone_desc ?? "").toLowerCase().includes(q) &&
          !(l.location_type_desc ?? "").toLowerCase().includes(q)) return false;
      if (filterStatus === "active"  && (l.status ?? "").toLowerCase() !== "active") return false;
      if (filterStatus === "blocked" && (l.status ?? "").toLowerCase() !== "blocked") return false;
      if (filterStatus === "empty"   && l.total_qty_carton > 0) return false;
      if (filterStatus === "has"     && l.total_qty_carton === 0) return false;
      if (filterStatus === "full"    && l.total_qty_carton < l.stack_layer) return false;
      if (filterZone !== "all" && l.location_zone_desc !== filterZone) return false;
      if (filterRows.size > 0 && !filterRows.has(l.row ?? "")) return false;
      if (filterCols.size > 0 && !filterCols.has(l.column ?? "")) return false;
      if (filterLocType !== "all" && l.location_type_desc !== filterLocType) return false;
      return true;
    });
  }, [locations, search, filterStatus, filterZone, filterRows, filterCols, filterLocType]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage   = Math.min(page, totalPages);
  const paginated  = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const handleSearch = (v: string) => { setSearch(v); setPage(1); };

  const handleCreate = async () => {
    if (!form.location_code.trim()) return;
    const { error } = await createLocation.mutateAsync(form);
    if (!error) { setAddOpen(false); setForm({ location_code:"", location_type_code:"", location_zone_code:"", plant:"", sloc:"", row:"", column:"", bin:"", stack_layer:1 }); }
  };

  return (
    <AppLayout>
      <div className="animate-in">
        <button
          onClick={() => router.back()}
          className="btn btn-ghost text-xs mb-3 -ml-1 inline-flex items-center gap-1 md:hidden"
        >
          <ArrowLeft size={14} /> Back
        </button>
        {/* <Link href="/" className="btn btn-ghost text-xs mb-3 -ml-1 inline-flex items-center gap-1 md:hidden">
            <ArrowLeft size={14}/> Back
          </Link> */}
        <PageHeader
          title="Locations"
          subtitle={`${locations.length} location ที่กำหนดไว้`}
          action={tab === "list" ? <button className="btn btn-primary" onClick={() => setAddOpen(true)}><Plus size={16}/> เพิ่ม Location</button> : undefined}
        />

        {/* Tab bar */}
        <div className="flex gap-1 mb-4 bg-[var(--surface)] p-1 rounded-xl border border-[var(--border)]">
          {TABS.map(t => {
            const Icon = t.icon;
            const active = tab === t.key;
            return (
              <button key={t.key} onClick={() => setTab(t.key)}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium flex-1 justify-center transition-all ${
                  active
                    ? "bg-[var(--card)] text-[var(--text1)] shadow-sm border border-[var(--border)]"
                    : "text-[var(--text3)] hover:text-[var(--text2)]"
                }`}>
                <Icon size={14} />{t.label}
              </button>
            );
          })}
        </div>

        {tab === "map" && <TabLocationMap />}

        {tab === "list" && <>
          <div className="flex gap-2 mb-3">
            <div className="relative flex-1 max-w-xs">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text3)]"/>
              <input className="inp pl-8 w-full" placeholder="     Search location…" value={search} onChange={e => handleSearch(e.target.value)}/>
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

          {filterOpen && (
            <div className="mb-4">
              <LocationFilterPanel
                uniqueZones={uniqueZones}
                uniqueRows={uniqueRows}
                uniqueCols={uniqueCols}
                uniqueLocTypes={uniqueLocTypes}
                filterStatus={filterStatus}
                onFilterStatus={v => { setFilterStatus(v); setPage(1); }}
                filterZone={filterZone}
                onFilterZone={v => { setFilterZone(v); setFilterLocType("all"); setPage(1); }}
                filterRows={filterRows}
                onFilterRows={s => { setFilterRows(s); setPage(1); }}
                filterCols={filterCols}
                onFilterCols={s => { setFilterCols(s); setPage(1); }}
                filterLocType={filterLocType}
                onFilterLocType={v => { setFilterLocType(v); setPage(1); }}
                activeFilterCount={activeFilterCount}
                onClear={() => { setFilterStatus("all"); setFilterZone("all"); setFilterRows(new Set()); setFilterCols(new Set()); setFilterLocType("all"); setPage(1); }}
              />
            </div>
          )}

          {isLoading ? <LoadingSkeleton rows={5}/> : filtered.length === 0 ? (
            <EmptyState icon={<MapPin size={36}/>} title="No locations found"
              action={<button className="btn btn-primary" onClick={() => setAddOpen(true)}><Plus size={16}/> Add Location</button>}/>
          ) : (
            <div className="card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-[var(--surface)]">
                    <tr className="text-xs text-[var(--text3)] border-b border-[var(--border)]">
                      <th className="text-left px-4 py-3 font-medium">รหัส Location</th>
                      <th className="text-left px-4 py-3 font-medium hidden sm:table-cell">ประเภท</th>
                      <th className="text-left px-4 py-3 font-medium hidden md:table-cell">โซน</th>
                      <th className="text-left px-4 py-3 font-medium hidden lg:table-cell">Plant/SLoc</th>
                      <th className="text-right px-4 py-3 font-medium">จำนวนลัง</th>
                      <th className="text-right px-4 py-3 font-medium hidden sm:table-cell">จำนวนสินค้า</th>
                      <th className="text-right px-4 py-3 font-medium">สถานะ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {paginated.map(l => (
                      <tr
                        key={l.location_code}
                        onClick={() => router.push(`/locations/${encodeId(l.location_code)}`)}
                        className="hover:bg-[var(--surface)] transition-colors cursor-pointer"
                      >
                        <td className="px-4 py-3 font-mono font-medium text-[var(--brand)]">{l.location_code}</td>
                        <td className="px-4 py-3 text-[var(--text2)] text-xs hidden sm:table-cell">{l.location_type_desc ?? "—"}</td>
                        <td className="px-4 py-3 text-[var(--text2)] text-xs hidden md:table-cell">{l.location_zone_desc ?? "—"}</td>
                        <td className="px-4 py-3 text-[var(--text2)] font-mono text-xs hidden lg:table-cell">
                          {l.plant}/{l.sloc ?? "—"}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-[var(--text1)]">{l.total_qty_carton}</td>
                        <td className="px-4 py-3 text-right text-[var(--text2)] hidden sm:table-cell">{l.material_count}</td>
                        <td className="px-4 py-3 text-right"><StatusBadge status={l.status}/></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {totalPages > 1 && (
                <div className="flex items-center justify-between px-4 py-3 border-t border-[var(--border)] text-xs text-[var(--text3)]">
                  <span>
                    {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filtered.length)} of {filtered.length}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      className="p-1 rounded hover:bg-[var(--surface-hi)] disabled:opacity-30 disabled:cursor-not-allowed"
                      onClick={() => setPage(p => p - 1)}
                      disabled={safePage === 1}
                    ><ChevronLeft size={14}/></button>
                    <span className="px-2">{safePage} / {totalPages}</span>
                    <button
                      className="p-1 rounded hover:bg-[var(--surface-hi)] disabled:opacity-30 disabled:cursor-not-allowed"
                      onClick={() => setPage(p => p + 1)}
                      disabled={safePage === totalPages}
                    ><ChevronRight size={14}/></button>
                  </div>
                </div>
              )}
            </div>
          )}
        </>}

      </div>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="New Location" size="md">
        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2">
            <Field label="Location Code" required>
              <input className="inp font-mono" placeholder="1101" value={form.location_code}
                onChange={e => setForm(f => ({ ...f, location_code: e.target.value.toUpperCase() }))}/>
            </Field>
          </div>
          <Field label="Type">
            <select className="inp" value={form.location_type_code} onChange={e => setForm(f => ({ ...f, location_type_code: e.target.value }))}>
              <option value="">— select —</option>
              {types.map((t: { location_type_code: string; location_type_desc: string }) => (
                <option key={t.location_type_code} value={t.location_type_code}>{t.location_type_code} — {t.location_type_desc}</option>
              ))}
            </select>
          </Field>
          <Field label="Zone">
            <select className="inp" value={form.location_zone_code} onChange={e => setForm(f => ({ ...f, location_zone_code: e.target.value }))}>
              <option value="">— select —</option>
              {zones.map((z: { location_zone_code: string; location_zone_desc: string }) => (
                <option key={z.location_zone_code} value={z.location_zone_code}>{z.location_zone_code} — {z.location_zone_desc}</option>
              ))}
            </select>
          </Field>
          <Field label="Plant">
            <input className="inp font-mono" placeholder="1000" value={form.plant} onChange={e => setForm(f => ({ ...f, plant: e.target.value }))}/>
          </Field>
          <Field label="SLoc">
            <input className="inp font-mono" placeholder="W100" value={form.sloc} onChange={e => setForm(f => ({ ...f, sloc: e.target.value }))}/>
          </Field>
          <Field label="Row">
            <input className="inp" placeholder="A" value={form.row} onChange={e => setForm(f => ({ ...f, row: e.target.value }))}/>
          </Field>
          <Field label="Column">
            <input className="inp" placeholder="01" value={form.column} onChange={e => setForm(f => ({ ...f, column: e.target.value }))}/>
          </Field>
          <Field label="Bin">
            <input className="inp" placeholder="01" value={form.bin} onChange={e => setForm(f => ({ ...f, bin: e.target.value }))}/>
          </Field>
          <Field label="Stack Layers" hint="จำนวนชั้นสูงสุดที่วางได้">
            <input className="inp" type="number" min={1} value={form.stack_layer} onChange={e => setForm(f => ({ ...f, stack_layer: +e.target.value }))}/>
          </Field>
          <div className="col-span-2 flex gap-2 pt-1">
            <button className="btn btn-secondary flex-1" onClick={() => setAddOpen(false)}>Cancel</button>
            <button className="btn btn-primary flex-1" disabled={createLocation.isPending || !form.location_code.trim()} onClick={handleCreate}>
              {createLocation.isPending ? "Creating…" : "Create Location"}
            </button>
          </div>
        </div>
      </Modal>
    </AppLayout>
  );
}
