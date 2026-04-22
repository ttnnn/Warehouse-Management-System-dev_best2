"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Package, Search } from "lucide-react";
import AppLayout from "@/components/layout/AppLayout";
import { PageHeader, EmptyState, LoadingSkeleton } from "@/components/ui";
import { useAllBalance } from "@/hooks/useWMS";
import { formatDateTime } from "@/lib/utils";
import { encodeId } from "@/lib/obfuscate";

export default function InventoryPage() {
  const router = useRouter();
  const { data: balance = [], isLoading } = useAllBalance();
  const [search, setSearch] = useState("");

  const filtered = balance.filter(b =>
    (b.material_code ?? "").toLowerCase().includes(search.toLowerCase()) ||
    (b.location_code ?? "").toLowerCase().includes(search.toLowerCase()) ||
    (b.batch_no ?? "").toLowerCase().includes(search.toLowerCase())
  );

  const totalCartons = balance.reduce((s, b) => s + (b.qty_carton ?? 0), 0);
  const totalUnits   = balance.reduce((s, b) => s + (b.qty_total_units ?? 0), 0);

  return (
    <AppLayout>
      <div className="animate-in">
        <PageHeader title="Inventory" subtitle="ยอดคงเหลือสินค้าทุก Location"/>

        <div className="grid grid-cols-3 gap-4 mb-6">
          {[
            { label:"Total Lines", value: balance.length },
            { label:"Total Cartons", value: totalCartons },
            { label:"Total Units", value: totalUnits.toLocaleString() },
          ].map(({ label, value }) => (
            <div key={label} className="card p-4">
              <div className="text-xs text-[var(--text2)] mb-1">{label}</div>
              <div className="font-display text-xl font-700 text-[var(--text1)]">{value}</div>
            </div>
          ))}
        </div>

        <div className="relative mb-4 max-w-xs">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text3)]"/>
          <input className="inp pl-8" placeholder="Search material, location…" value={search} onChange={e => setSearch(e.target.value)}/>
        </div>

        {isLoading ? <LoadingSkeleton rows={8}/> : filtered.length === 0 ? (
          <EmptyState icon={<Package size={36}/>} title="No inventory found"/>
        ) : (
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[var(--surface)]">
                  <tr className="text-xs text-[var(--text3)] border-b border-[var(--border)]">
                    <th className="text-left px-4 py-3 font-medium">Location</th>
                    <th className="text-left px-4 py-3 font-medium">Material</th>
                    <th className="text-left px-4 py-3 font-medium hidden sm:table-cell">Batch</th>
                    <th className="text-left px-4 py-3 font-medium hidden md:table-cell">Carton Type</th>
                    <th className="text-right px-4 py-3 font-medium">Cartons</th>
                    <th className="text-right px-4 py-3 font-medium hidden sm:table-cell">Partial</th>
                    <th className="text-right px-4 py-3 font-medium">Total Units</th>
                    <th className="text-right px-4 py-3 font-medium hidden lg:table-cell">Updated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {filtered.map(b => (
                    <tr key={b.id} className="hover:bg-[var(--surface)] transition-colors cursor-pointer"
                      onClick={() => router.push(`/locations/${encodeId(b.location_code ?? "")}`)}>
                      <td className="px-4 py-3 font-mono text-xs text-[var(--brand)]">{b.location_code}</td>
                      <td className="px-4 py-3 font-mono text-xs text-[var(--text1)]">{b.material_code}</td>
                      <td className="px-4 py-3 font-mono text-xs text-[var(--text2)] hidden sm:table-cell">{b.batch_no ?? "—"}</td>
                      <td className="px-4 py-3 text-xs text-[var(--text2)] hidden md:table-cell">
                        {b.carton_size_code ?? "—"} {b.carton_size_type ? `(${b.carton_size_type})` : ""}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[var(--text1)]">{b.qty_carton}</td>
                      <td className="px-4 py-3 text-right font-mono text-[var(--text2)] hidden sm:table-cell">{b.qty_partial}</td>
                      <td className="px-4 py-3 text-right font-mono text-[var(--brand)] font-medium">{b.qty_total_units?.toLocaleString() ?? "—"}</td>
                      <td className="px-4 py-3 text-right text-xs text-[var(--text3)] hidden lg:table-cell">{formatDateTime(b.updated_date)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
