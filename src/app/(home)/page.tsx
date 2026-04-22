"use client";
import { useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  PackageOpen, ArrowLeftRight, LayoutDashboard,
  Warehouse, RefreshCw, ChevronDown, ClipboardCheck,
  Calendar, ChevronRight, FileText,
} from "lucide-react";
import { useMobileDashboard, useInventoryPOs, useReceivingCheck } from "@/hooks/useWMS";
import { DatePicker, FdaTag } from "@/components/ui";
import { formatDate } from "@/lib/utils";
import { encodeId } from "@/lib/obfuscate";
import type { InventoryPO } from "@/types";
import type { ReceivingStatus } from "@/lib/api";

interface POGroup {
  po_no: string;
  supplier: string | null;
  po_date: string | null;
  delivery_date: string | null;
  lines: InventoryPO[];
}

function groupPOs(pos: InventoryPO[]): POGroup[] {
  const map = new Map<string, POGroup>();
  for (const p of pos) {
    if (!p.po_no) continue;
    if (!map.has(p.po_no)) {
      map.set(p.po_no, { po_no: p.po_no, supplier: p.supplier_name ?? null, po_date: p.po_date ?? null, delivery_date: p.delivery_date ?? null, lines: [] });
    }
    map.get(p.po_no!)!.lines.push(p);
  }
  return Array.from(map.values());
}


const STATUS_CFG: Record<ReceivingStatus, { label: string; cls: string }> = {
  "Complete":      { label: "Complete",      cls: "bg-[var(--ok-bg)] text-[var(--ok)] border-[var(--ok-border)]" },
  "Incomplete":    { label: "Incomplete",    cls: "bg-amber-500/10 text-amber-400 border-amber-500/20" },
  "Not Received":  { label: "Not Received",  cls: "bg-[var(--surface)] text-[var(--text3)] border-[var(--border)]" },
  "Over Received": { label: "Over Received", cls: "bg-[var(--fail-bg)] text-[var(--fail)] border-[var(--fail-border)]" },
};

function POCard({ g, deliveryFilter }: { g: POGroup; deliveryFilter: string }) {
  const [open, setOpen] = useState(false);
  const { data: rcRows = [] } = useReceivingCheck(open ? g.po_no : "");
  const rcMap = new Map(rcRows.map(r => [r.material_code, r]));

  return (
    <div className="card overflow-hidden">
      {/* Header */}
      <div className="flex items-stretch">
        {/* Content */}
        <div className="flex-1 min-w-0 px-4 py-3">
          <div className="font-mono font-bold text-[var(--brand)] text-base leading-tight">{g.po_no}</div>
          <div className="text-sm text-[var(--text2)] mt-0.5 truncate">{g.supplier ?? "—"}</div>
          <div className="flex items-center gap-3 mt-1.5 text-xs text-[var(--text3)]">
            <span className="flex items-center gap-1">
              <Calendar size={11} />
              วันที่สั่งซื้อ {formatDate(g.po_date)}
            </span>
            <span className="flex items-center gap-1">
              <ChevronRight size={11} />
              {g.lines.length} รายการ
            </span>
          </div>
          {g.delivery_date && (
            <div className="flex items-center gap-1.5 mt-1.5 text-xs font-medium text-[var(--brand)]">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--brand)] shrink-0" />
              กำหนดส่งของ {formatDate(g.delivery_date)}
            </div>
          )}
        </div>
        {/* Right actions */}
        <div className="flex flex-col border-l border-[var(--border)] shrink-0">
          <Link
            href={`/receiving/po/${encodeId(g.po_no)}?from=home&delivery=${deliveryFilter}`}
            onClick={e => e.stopPropagation()}
            className="flex-1 w-12 flex items-center justify-center text-[var(--brand)] hover:bg-[var(--brand-15)] transition-colors border-b border-[var(--border)]"
          >
            <FileText size={15} />
          </Link>
          <button
            className="flex-1 w-12 flex items-center justify-center text-[var(--text3)] hover:bg-[var(--surface-hi)] transition-colors cursor-pointer select-none"
            onClick={() => setOpen(v => !v)}
          >
            <ChevronDown size={15} className={`transition-transform ${open ? "rotate-180" : ""}`} />
          </button>
        </div>
      </div>

      {/* Lines */}
      {open && (
        <div className="border-t border-[var(--border)] divide-y divide-[var(--border)]">
          {g.lines.map(line => {
            const rc  = rcMap.get(line.material_code ?? "");
            const cfg = rc ? STATUS_CFG[rc.receiving_status] : null;
            return (
              <div key={line.id} className="px-4 py-2.5 hover:bg-[var(--surface)]">
                {/* Row 1: รหัสยา + ประเภทยา tag + Status */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                    <span className="font-mono text-xs text-[var(--brand)] shrink-0">{line.material_code}</span>
                    <FdaTag category={line.fda_category_desc} />
                  </div>
                  {cfg && (
                    <span className={`shrink-0 inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-semibold ${cfg.cls}`}>
                      {cfg.label}
                    </span>
                  )}
                </div>
                {/* Row 2: ชื่อยา · จำนวน */}
                <div className="flex items-center gap-2 mt-1 flex-wrap">
                  {line.material_desc && (
                    <span className="text-xs text-[var(--text2)]">{line.material_desc}</span>
                  )}
                  {line.qty_carton != null && (
                    <span className="text-[11px] text-[var(--text3)] shrink-0">
                      · จำนวน <span className="font-mono text-[var(--text1)]">{line.qty_carton.toLocaleString()} ลัง</span>
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

    </div>
  );
}

function HomeInner() {
  const searchParams = useSearchParams();
  const { data, isLoading, refetch, isFetching } = useMobileDashboard();
  const { data: posRaw = [] } = useInventoryPOs();
  const todayISO = new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD
  const [deliveryFilter, setDeliveryFilter] = useState(searchParams.get("delivery") ?? todayISO);

  const poGroups = groupPOs(posRaw);
  const filteredPOs = deliveryFilter
    ? poGroups.filter(g => g.delivery_date?.startsWith(deliveryFilter))
    : poGroups;

  return (
    <div className="min-h-dvh bg-[var(--bg)] flex flex-col">
      {/* Header */}
      {/* <div className="px-4 sm:px-6 pt-6 pb-4 border-b border-white/[0.07]">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-brand-500/20 border border-brand-500/30 flex items-center justify-center shrink-0">
              <Warehouse size={16} className="text-brand-400" />
            </div>
          </div>
          <button
            onClick={() => refetch()}
            className={`p-2 rounded-lg text-slate-500 hover:text-slate-300 hover:bg-white/5 transition-colors ${isFetching ? "animate-spin" : ""}`}
          >
            <RefreshCw size={16} />
          </button>
        </div>
      </div> */}
        <div className="px-4 sm:px-6 pt-6 pb-4 border-b border-[var(--border)]">
          {/* <h1 className="font-display text-2xl font-800 text-white">Warehouse Management System</h1> */}
          {/* <p className="text-sm text-slate-400 mt-0.5">Warehouse overview</p> */}
        </div>


      <div className="flex-1 px-4 sm:px-6 py-5 flex flex-col gap-4 max-w-4xl mx-auto w-full">

        {/* Action cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Link href="/putaway"
            className="card p-5 flex flex-col gap-3 active:scale-95 transition-transform hover:border-[var(--brand-30)]">
            <div className="flex items-start justify-between">
              <div className="w-9 h-9 rounded-lg bg-[var(--brand-15)] flex items-center justify-center">
                <PackageOpen size={18} className="text-[var(--brand)]" />
              </div>
              {/* <span className="bg-[var(--brand-20)] text-[var(--brand)] border border-[var(--brand-30)] text-sm font-bold font-mono px-2 py-0.5 rounded-md min-w-[32px] text-center">
                {isLoading ? "—" : data?.putaway_count ?? 0}
              </span> */}
            </div>
            <div>
              <div className="text-sm font-semibold text-[var(--text1)]">Putaway</div>
              <div className="text-[11px] text-[var(--text2)] mt-0.5">รับสินค้าเข้าคลัง</div>
            </div>
          </Link>

          <Link href="/movement"
            className="card p-5 flex flex-col gap-3 active:scale-95 transition-transform hover:[var(--brand-30)]">
            <div className="flex items-start justify-between">
              <div className="w-9 h-9 rounded-lg bg-[var(--brand-15)] flex items-center justify-center">
                <ArrowLeftRight size={18} className="text-[var(--brand)]" />
              </div>
              {/* <span className="bg-[var(--brand-20)] text-[var(--brand)] border border-[var(--brand-30)] text-sm font-bold font-mono px-2 py-0.5 rounded-md min-w-[32px] text-center">
                {isLoading ? "—" : data?.picking_count ?? 0}
              </span> */}
            </div>
            <div>
              <div className="text-sm font-semibold text-[var(--text1)]">Picking</div>
              <div className="text-[11px] text-[var(--text2)] mt-0.5">หยิบ/ย้ายสินค้า</div>
            </div>
          </Link>

          <Link href="/dashboard"
            className="card p-5 flex flex-col gap-3 active:scale-95 transition-transform hover:border-[var(--borderhi)]">
            <div className="w-9 h-9 rounded-lg bg-[var(--brand-15)] flex items-center justify-center">
              <LayoutDashboard size={18} className="text-[var(--brand)]" />
            </div>
            <div>
              <div className="text-sm font-semibold text-[var(--text1)]">Dashboard</div>
              <div className="text-[11px] text-[var(--text2)] mt-0.5">ภาพรวมคลังสินค้า</div>
            </div>
          </Link>

          <Link href="/goods-receipt"
            className="card p-5 flex flex-col gap-3 active:scale-95 transition-transform hover:border-[var(--brand-30)]">
            <div className="w-9 h-9 rounded-lg bg-[var(--brand-15)] flex items-center justify-center">
              <ClipboardCheck size={18} className="text-[var(--brand)]" />
            </div>
            <div>
              <div className="text-sm font-semibold text-[var(--text1)]">Goods Receipt</div>
              <div className="text-[11px] text-[var(--text2)] mt-0.5">ตรวจรับสินค้า</div>
            </div>
          </Link>
        </div>

        {/* PO รอบส่งวันนี้ */}
        <div className="flex-1 pb-10">
          <div className="flex items-center justify-between mb-3">
            <div className="text-[11px] font-semibold text-[var(--text3)] uppercase tracking-wider">
              PO รอบส่งวันนี้
            </div>
            <Link href={`/receiving?delivery=${deliveryFilter}`} className="text-[11px] text-[var(--brand)] hover:underline">
              View all →
            </Link>
          </div>

          {/* Filter by delivery date */}
          <div className="mb-3 sm:w-48">
            <DatePicker
              value={deliveryFilter}
              onChange={v => setDeliveryFilter(v)}
            />
          </div>

          {isLoading ? (
            <div className="space-y-2">
              {[1, 2, 3].map(i => (
                <div key={i} className="h-[72px] rounded-xl bg-[var(--surface)] animate-pulse" />
              ))}
            </div>
          ) : filteredPOs.length === 0 ? (
            <div className="text-sm text-[var(--text3)] text-center py-10">ไม่มีข้อมูล PO</div>
          ) : (
            <div className="space-y-2">
              {filteredPOs.map(g => <POCard key={g.po_no} g={g} deliveryFilter={deliveryFilter} />)}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense>
      <HomeInner />
    </Suspense>
  );
}
