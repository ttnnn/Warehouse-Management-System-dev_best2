"use client";
import AppLayout from "@/components/layout/AppLayout";
import { StatCard, EmptyState, MovementBadge } from "@/components/ui";
import { useLocations, useAllBalance, useMovements, useInventoryPOs } from "@/hooks/useWMS";
import { MapPin, Package, ArrowLeftRight, ShieldCheck, ArrowLeft, ClipboardList } from "lucide-react";
import { formatRelative } from "@/lib/utils";
import { encodeId } from "@/lib/obfuscate";
import Link from "next/link";
import { useRouter } from "next/navigation"

export default function DashboardPage() {
  const { data: locations = [] } = useLocations();
  const { data: balance   = [] } = useAllBalance();
  const { data: movements = [] } = useMovements();
  const { data: pos       = [] } = useInventoryPOs();
  const router = useRouter()
  const activeLocations = locations.filter(l => l.status?.toUpperCase() === "ACTIVE");
  const blockedMoves    = movements.filter(m => m.status === false).length;
  const warnMoves       = 0;
  const totalCartons    = balance.reduce((s, b) => s + (b.qty_carton ?? 0), 0);
  const recentPOs       = pos.slice(0, 6);

  const matName = new Map<string, string>();
  for (const po of pos) {
    if (po.material_code && po.material_desc) matName.set(po.material_code, po.material_desc);
  }

  return (
    <AppLayout>
      <div className="animate-in space-y-6">
        <div>
    <button
      onClick={() => router.push("/")}
      className="btn btn-ghost text-xs mb-3 -ml-1 inline-flex items-center gap-1 md:hidden"
    >
      <ArrowLeft size={14} /> Back
    </button>
          <h1 className="font-display text-2xl font-800 text-[var(--text1)]">Dashboard</h1>
          <p className="text-sm text-[var(--text2)] mt-0.5">ภาพรวมคลังสินค้า</p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <StatCard label="Locations พร้อมใช้งาน" value={activeLocations.length}
            icon={<MapPin size={18} className="text-[var(--brand)]"/>} accent="bg-[var(--brand-15)]"/>
          <StatCard label="จำนวนทั้งหมด(ลัง)" value={totalCartons}
            icon={<Package size={18} className="text-[var(--secondary)]"/>} accent="bg-[color-mix(in_srgb,var(--secondary)_15%,transparent)]"/>
          <StatCard label="จำนวนการ หยิบ/ย้าย" value={movements.length}
            icon={<ArrowLeftRight size={18} className="text-[var(--warn)]"/>} accent="bg-[var(--warn-bg)]"/>
          <StatCard label="หยิบ/ย้าย ล้มเหลว" value={blockedMoves + warnMoves}
            sub={`${blockedMoves} blocked · ${warnMoves} warnings`}
            icon={<ShieldCheck size={18} className="text-[var(--fail)]"/>} accent="bg-[var(--fail-bg)]"/>
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          {/* Location summary */}
          <div className="card p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display font-700 text-[var(--text1)]">Locations</h2>
              <Link href="/locations" className="text-xs text-[var(--brand)] hover:underline">View all →</Link>
            </div>
            {locations.length === 0 ? (
              <EmptyState icon={<MapPin size={28}/>} title="No locations yet"/>
            ) : (
              <div className="space-y-2">
                {locations.slice(0, 8).map(l => {
                  return (
                    <Link key={l.location_code} href={`/locations/${encodeId(l.location_code)}`}
                      className="flex items-center gap-3 card2 px-3 py-2 hover:border-[var(--borderhi)] transition-colors">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-[var(--text1)] font-mono">{l.location_code}</span>
                          {l.location_type_desc && (
                            <span className="text-xs text-[var(--text3)]">{l.location_type_desc}</span>
                          )}
                        </div>
                        <div className="text-xs text-[var(--text3)]">{l.total_qty_carton} ลัง · {l.material_count} รายการ</div>
                      </div>
                      <div className={`badge text-xs ${
                        l.status?.toUpperCase() === "ACTIVE"  ? "badge-ok"   :
                        l.status?.toUpperCase() === "BLOCKED" ? "badge-fail" :
                        "bg-[var(--surface-hi)] text-[var(--text2)] border-[var(--borderhi)]"
                      }`}>{
                        l.status?.toUpperCase() === "ACTIVE"  ? "ใช้งาน" :
                        l.status?.toUpperCase() === "BLOCKED" ? "ระงับ"  : "ปิดใช้"
                      }</div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>

          {/* Recent POs */}
          <div className="card p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display font-700 text-[var(--text1)]">Recent POs</h2>
              <Link href="/receiving?from=dashboard" className="text-xs text-[var(--brand)] hover:underline">View all →</Link>
            </div>
            {recentPOs.length === 0 ? (
              <EmptyState icon={<ClipboardList size={28}/>} title="No POs yet"/>
            ) : (
              <div className="space-y-2">
                {recentPOs.map(po => (
                  <Link key={po.id} href={`/receiving/po/${encodeId(po.po_no ?? "")}?from=dashboard`} className="card2 px-3 py-2 block">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="font-mono text-xs text-[var(--text1)]">{po.po_no}</span>
                      <span className={`badge text-xs ${po.gr_date ? "badge-ok" : "badge-warn"}`}>
                        {po.gr_date ? "รับแล้ว" : "รอรับ"}
                      </span>
                      <span className="text-xs text-[var(--text3)] ml-auto font-mono">{po.material_code}</span>
                    </div>
                    <div className="text-xs text-[var(--text3)] truncate">
                      {po.material_desc ?? po.supplier_name ?? "—"}
                      {po.qty_unit != null && <span className="ml-2 text-[var(--text2)]">{po.qty_unit} {po.base_unit}</span>}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Recent movements */}
        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display font-700 text-[var(--text1)]">Recent Movements</h2>
            <Link href="/movement" className="text-xs text-[var(--brand)] hover:underline">View all →</Link>
          </div>
          {movements.length === 0 ? (
            <EmptyState icon={<ArrowLeftRight size={28}/>} title="No movements yet"/>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-xs text-[var(--text3)] border-b border-[var(--border)]">
                    <th className="text-left pb-2 font-medium">Type</th>
                    <th className="text-left pb-2 font-medium">Material</th>
                    <th className="text-left pb-2 font-medium hidden sm:table-cell">Location To</th>
                    <th className="text-right pb-2 font-medium">Qty</th>
                    <th className="text-right pb-2 font-medium hidden md:table-cell">Status</th>
                    <th className="text-right pb-2 font-medium hidden lg:table-cell">When</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {movements.slice(0, 10).map(m => (
                    <tr key={m.id} className="hover:bg-[var(--surface)]">
                      <td className="py-2"><MovementBadge type={m.movement_type}/></td>
                      <td className="py-2 font-mono text-xs">
                        <div className="text-[var(--text1)]">{m.material_code}</div>
                        {matName.get(m.material_code ?? "") && (
                          <div className="text-[var(--text3)] text-[10px] truncate max-w-[120px] font-sans">{matName.get(m.material_code ?? "")}</div>
                        )}
                      </td>
                      <td className="py-2 text-[var(--text2)] hidden sm:table-cell font-mono text-xs">{m.location_to}</td>
                      <td className="py-2 text-right font-mono text-[var(--text1)]">{m.qty_carton}</td>
                      <td className="py-2 text-right hidden md:table-cell">
                        <span className={`badge text-xs ${m.status ? "badge-ok" : "badge-fail"}`}>
                          {m.status ? "สำเร็จ" : "ล้มเหลว"}
                        </span>
                      </td>
                      <td className="py-2 text-right text-xs text-[var(--text3)] hidden lg:table-cell">
                        {formatRelative(m.created_date)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
