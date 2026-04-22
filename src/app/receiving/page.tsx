"use client";
import { useState, useMemo, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { PackageOpen, Search, ChevronRight, Calendar } from "lucide-react";

import AppLayout from "@/components/layout/AppLayout";
import { PageHeader, EmptyState, LoadingSkeleton, DatePicker } from "@/components/ui";
import { useGoodsReceipts, useInventoryPOs } from "@/hooks/useWMS";
import { formatDate } from "@/lib/utils";
import { encodeId } from "@/lib/obfuscate";
import { ArrowLeft } from "lucide-react";
import type { InventoryPO } from "@/types";

interface POSummary {
  po_date: string | null;
  po_no: string;
  supplier_name: string | null;
  item_count: number;
  delivery_date: string | null;
  items: InventoryPO[];
}

function groupByPO(pos: InventoryPO[]): POSummary[] {
  const map = new Map<string, POSummary>();
  for (const p of pos) {
    if (!p.po_no) continue;
    if (!map.has(p.po_no)) {
      map.set(p.po_no, {
        po_date:       p.po_date ?? null,
        po_no:         p.po_no,
        supplier_name: p.supplier_name ?? null,
        item_count:    0,
        delivery_date: p.delivery_date ?? null,
        items:         [],
      });
    }
    const g = map.get(p.po_no)!;
    g.items.push(p);
    // count distinct material_code+batch_no
    const unique = new Set(g.items.map(i => `${i.material_code ?? ""}|${i.batch_no ?? ""}`));
    g.item_count = unique.size;
  }
  return Array.from(map.values());
}

function ReceivingInner() {
  const router = useRouter();
  const params = useSearchParams();

  const todayISO = new Date().toLocaleDateString("en-CA");
  const [deliveryFilter, setDeliveryFilter] = useState(params.get("delivery") ?? todayISO);
  const [grDateFilter, setGrDateFilter]     = useState("");
  const [search, setSearch]   = useState("");
  const [tab, setTab]         = useState<"gr" | "po">((params.get("tab") as "gr" | "po") ?? "po");

  const { data: goodsReceipts = [], isLoading } = useGoodsReceipts();
  const { data: pos = [], isLoading: posLoading } = useInventoryPOs();

  // Filter by delivery_date then optional search
  const filteredByDate = useMemo(() =>
    pos.filter(p => p.delivery_date?.startsWith(deliveryFilter)),
    [pos, deliveryFilter]
  );

  const poGroups = useMemo(() => {
    const groups = groupByPO(filteredByDate);
    if (!search) return groups;
    const s = search.toLowerCase();
    return groups.filter(g =>
      g.po_no.toLowerCase().includes(s) ||
      (g.supplier_name ?? "").toLowerCase().includes(s)
    );
  }, [filteredByDate, search]);

  const filteredGRs = goodsReceipts.filter(m => {
    if (grDateFilter && !m.posting_date?.startsWith(grDateFilter)) return false;
    if (search) {
      const s = search.toUpperCase();
      const matchCode = s.startsWith("G") && (m.material_code ?? "").toUpperCase().includes(s);
      const matchDoc  = (m.material_doc ?? "").includes(s);
      if (!matchCode && !matchDoc) return false;
    }
    return true;
  });


  return (
    <AppLayout>
      <div className="animate-in">
        <button
          onClick={() => router.push(params.get("from") === "dashboard" ? "/dashboard" : "/")}
          className="btn btn-ghost text-xs mb-3 -ml-1 flex items-center gap-1">
          <ArrowLeft size={14} />Back
        </button>
        <PageHeader title="Receiving" subtitle="รับสินค้าเข้าคลังและติดตาม PO" />

        {/* Tabs + Search */}
        <div className="flex flex-wrap gap-3 mb-4">
          <div className="flex gap-1 bg-[var(--surface)] p-1 rounded-lg border border-[var(--border)]">
            <button onClick={() => setTab("po")}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${tab === "po" ? "bg-[var(--ok-bg)] text-[var(--ok)] border border-[var(--ok-border)]" : "text-[var(--text2)] hover:text-[var(--text1)]"}`}>
              PO ({poGroups.length})
            </button>
            <button onClick={() => setTab("gr")}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${tab === "gr" ? "bg-[var(--ok-bg)] text-[var(--ok)] border border-[var(--ok-border)]" : "text-[var(--text2)] hover:text-[var(--text1)]"}`}>
              GR Records ({goodsReceipts.length})
            </button>
          </div>
          {/* <div className="relative">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text3)]" />
            <input className="inp pl-8 w-48" placeholder="Search…" value={search} onChange={e => setSearch(e.target.value)} />
          </div> */}
        </div>

        {/* ── PO Tab ── */}
        {tab === "po" && (
          <>
            {/* Delivery date filter */}
            <div className="flex flex-col gap-1.5 mb-4">
              <label className="text-xs text-[var(--text3)]">กำหนดส่งของ</label>
              <DatePicker value={deliveryFilter} onChange={setDeliveryFilter} placeholder="วัน/เดือน/ปี" />
            </div>

            {posLoading ? (
              <LoadingSkeleton rows={5} />
            ) : poGroups.length === 0 ? (
              <EmptyState icon={<PackageOpen size={36} />} title="ไม่มี PO"
                subtitle={`ไม่พบ PO ที่มาถึงในวันที่ ${formatDate(deliveryFilter)}`} />
            ) : (
              <div className="flex flex-col gap-3">
                {poGroups.map(g => (
                  <button
                    key={g.po_no}
                    onClick={() => router.push(`/receiving/po/${encodeId(g.po_no)}?delivery=${deliveryFilter}`)}
                    className="card px-4 py-3 text-left w-full hover:bg-[var(--surface-hi)] active:scale-[0.99] transition-all"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="font-mono font-bold text-[var(--brand)] text-base leading-tight">{g.po_no}</div>
                        <div className="text-sm text-[var(--text2)] mt-0.5 truncate">{g.supplier_name ?? "—"}</div>
                        <div className="flex items-center gap-3 mt-1.5 text-xs text-[var(--text3)]">
                          <span className="flex items-center gap-1">
                            <Calendar size={11} />
                            วันที่สั่งซื้อ {formatDate(g.po_date)}
                          </span>
                          <span className="flex items-center gap-1">
                            <ChevronRight size={11} />
                            {g.item_count} รายการ
                          </span>
                        </div>
                        {g.delivery_date && (
                          <div className="flex items-center gap-1.5 mt-1.5 text-xs font-medium text-[var(--brand)]">
                            <span className="w-1.5 h-1.5 rounded-full bg-[var(--brand)] shrink-0" />
                            กำหนดส่งของ {formatDate(g.delivery_date)}
                          </div>
                        )}
                      </div>
                      <ChevronRight size={16} className="text-[var(--text3)] shrink-0 mt-1" />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        {/* ── GR Tab ── */}
        {tab === "gr" && (
          <>
            {/* Stats */}
            <div className="grid grid-cols-3 gap-2 mb-4">
              <div className="card p-3">
                <div className="text-xs text-[var(--text3)] mb-1">รายการทั้งหมด</div>
                <div className="text-2xl font-bold font-mono text-[var(--text1)]">{goodsReceipts.length}</div>
              </div>
              <div className="card p-3">
                <div className="text-xs text-[var(--text3)] mb-1">ยังไม่ได้ทำ</div>
                <div className="text-2xl font-bold font-mono text-orange-400">{goodsReceipts.filter(r => r.cleaned === false).length}</div>
              </div>
              <div className="card p-3">
                <div className="text-xs text-[var(--text3)] mb-1">เสร็จแล้ว</div>
                <div className="text-2xl font-bold font-mono text-[var(--ok)]">{goodsReceipts.filter(r => r.cleaned === true).length}</div>
              </div>
            </div>

            {/* Date + Search filter */}
            <div className="flex items-center gap-2 mb-4">
              <div className="flex-1">
                <DatePicker value={grDateFilter} onChange={setGrDateFilter} placeholder="วัน/เดือน/ปี" />
              </div>
              <div className="relative flex-1">
                <input
                  className="inp text-sm w-full pr-8"
                  placeholder="กรอกเลขที่การรับเข้า..."
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                />
                <Search size={13} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text3)] pointer-events-none" />
              </div>
            </div>
          </>
        )}
        {tab === "gr" && (
          isLoading ? <LoadingSkeleton rows={5} /> : filteredGRs.length === 0 ? (
            <EmptyState icon={<PackageOpen size={36} />} title="No GR records" />
          ) : (
            <div className="card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-[var(--surface)]">
                    <tr className="text-xs text-[var(--text3)] border-b border-[var(--border)]">
                      <th className="text-left px-4 py-3 font-medium">เลขที่การรับเข้า</th>
                      <th className="text-left px-4 py-3 font-medium">รหัสสินค้า</th>
                      <th className="text-left px-4 py-3 font-medium hidden sm:table-cell">ผู้จัดหา</th>
                      <th className="text-left px-4 py-3 font-medium hidden md:table-cell">Batch</th>
                      <th className="text-left px-4 py-3 font-medium hidden lg:table-cell">วันหมดอายุ</th>
                      <th className="text-right px-4 py-3 font-medium hidden sm:table-cell">ความสะอาด</th>
                      <th className="text-right px-4 py-3 font-medium">วัน/เดือน/ปี</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {filteredGRs.map(m => (
                      <tr key={m.id} className="hover:bg-[var(--surface)] cursor-pointer"
                        onClick={() => router.push(`/receiving/gr/${encodeId(m.id)}`)}>
                        <td className="px-4 py-3 font-mono text-xs text-[var(--brand)]">{m.material_doc}</td>
                        <td className="px-4 py-3 font-mono text-xs text-[var(--text1)]">{m.material_code}</td>
                        <td className="px-4 py-3 text-[var(--text2)] text-xs hidden sm:table-cell">{m.supplier_name ?? "—"}</td>
                        <td className="px-4 py-3 font-mono text-xs text-[var(--text2)] hidden md:table-cell">{m.batch_no ?? "—"}</td>
                        <td className="px-4 py-3 text-xs text-[var(--text2)] hidden lg:table-cell">{formatDate(m.shelf_life)}</td>
                        <td className="px-4 py-3 text-right hidden sm:table-cell">
                          <span className={`badge text-xs ${m.cleaned ? "badge-ok" : "bg-[var(--surface-hi)] text-[var(--text2)] border-[var(--borderhi)]"}`}>
                            {m.cleaned ? "สะอาด" : "ยังไม่ได้ทำ"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right text-xs text-[var(--text3)]">{formatDate(m.posting_date)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )
        )}
      </div>
    </AppLayout>
  );
}

export default function ReceivingPage() {
  return (
    <Suspense>
      <ReceivingInner />
    </Suspense>
  );
}
