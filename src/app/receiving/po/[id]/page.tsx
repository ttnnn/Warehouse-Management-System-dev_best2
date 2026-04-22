"use client";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import AppLayout from "@/components/layout/AppLayout";
import { LoadingSkeleton, FdaTag } from "@/components/ui";
import { usePOsByPoNo, useReceivingCheck } from "@/hooks/useWMS";
import { formatDate } from "@/lib/utils";
import { decodeId } from "@/lib/obfuscate";
import type { ReceivingStatus } from "@/lib/api";

const STATUS_CONFIG: Record<ReceivingStatus, { label: string; cls: string }> = {
  "Complete":     { label: "Complete",      cls: "bg-[var(--ok-bg)] text-[var(--ok)] border-[var(--ok-border)]" },
  "Incomplete":   { label: "Incomplete",    cls: "bg-amber-500/10 text-amber-400 border-amber-500/20" },
  "Not Received": { label: "Not Received",  cls: "bg-[var(--surface)] text-[var(--text3)] border-[var(--border)]" },
  "Over Received":{ label: "Over Received", cls: "bg-[var(--fail-bg)] text-[var(--fail)] border-[var(--fail-border)]" },
};

export default function PODetailPage() {
  const { id: encodedId } = useParams<{ id: string }>();
  const poNo    = decodeId(encodedId);
  const router  = useRouter();
  const params   = useSearchParams();
  const delivery = params.get("delivery") ?? "";
  const from     = params.get("from");

  const { data: lines = [], isLoading } = usePOsByPoNo(poNo);
  const { data: rcRows = [], isLoading: rcLoading } = useReceivingCheck(poNo);

  if (isLoading) return <AppLayout><LoadingSkeleton rows={6}/></AppLayout>;
  if (lines.length === 0) return (
    <AppLayout>
      <div className="text-[var(--text3)] text-sm">PO not found</div>
    </AppLayout>
  );

  const first    = lines[0];
  const totalQty = lines.reduce((s, l) => s + (l.qty_carton ?? 0), 0);

  // Join lines + rcRows by material_code
  const rcMap = new Map(rcRows.map(r => [r.material_code, r]));
  const merged = lines.map(line => ({ line, rc: rcMap.get(line.material_code ?? "") ?? null }));

  return (
    <AppLayout>
      <div className="animate-in space-y-4 sm:space-y-6">
        {/* Header */}
        <div>
          <button
            onClick={() => router.push(
              from === "home"      ? `/${delivery ? `?delivery=${delivery}` : ""}` :
              from === "dashboard" ? "/dashboard" :
              `/receiving?tab=po${delivery ? `&delivery=${delivery}` : ""}`
            )}
            className="btn btn-ghost text-xs mb-3 -ml-1 flex items-center gap-1">
            <ArrowLeft size={14} />Back
          </button>
          <h1 className="font-display text-lg sm:text-xl font-800 text-[var(--text1)] font-mono mb-1 break-all">{poNo}</h1>
          <div className="text-xs sm:text-sm text-[var(--text2)] space-y-0.5">
            <div>วันที่สั่งซื้อ · {formatDate(first.po_date)}</div>
            {first.supplier_name && <div className="truncate">{first.supplier_name}</div>}
          </div>
        </div>

        {/* Summary */}
        <div className="grid grid-cols-2 gap-2 sm:gap-3">
          <div className="card2 p-2 sm:p-3">
            <div className="text-xs text-[var(--text3)] mb-1">จำนวนรายการ</div>
            <div className="font-display text-lg sm:text-xl font-700 text-[var(--text1)]">{lines.length}</div>
          </div>
          <div className="card2 p-2 sm:p-3 min-w-0">
            <div className="text-xs text-[var(--text3)] mb-1">จำนวนรวม (ลัง)</div>
            <div className="font-display font-700 text-[var(--text1)] leading-tight break-all text-base sm:text-xl">
              {totalQty.toLocaleString()}
            </div>
          </div>
        </div>

        {/* รายการ PO + Receiving Check (merged) */}
        <div>
          <h2 className="font-display font-700 text-[var(--text1)] mb-3">รายการ PO</h2>

          {/* Mobile: card list */}
          <div className="md:hidden space-y-2">
            {merged.map(({ line, rc }) => {
              const cfg = rc ? STATUS_CONFIG[rc.receiving_status] : null;
              return (
                <div key={line.id} className="card2 p-3 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <div className="font-mono text-xs text-[var(--text1)]">{line.material_code}</div>
                        <FdaTag category={line.fda_category_desc} />
                      </div>
                      {line.material_desc && (
                        <div className="text-xs text-[var(--text3)] mt-0.5 line-clamp-2">{line.material_desc}</div>
                      )}
                    </div>
                    {cfg && (
                      <span className={`shrink-0 inline-flex items-center px-2 py-0.5 rounded border text-[10px] font-semibold ${cfg.cls}`}>
                        {cfg.label}
                      </span>
                    )}
                  </div>
                  {line.batch_no && (
                    <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-[var(--text3)]">
                      <span>Batch: <span className="font-mono">{line.batch_no}</span></span>
                    </div>
                  )}
                  <div className="grid grid-cols-3 gap-1 pt-1 border-t border-[var(--border)] text-center">
                    <div>
                      <div className="text-[10px] text-[var(--text3)]">PO (ลัง)</div>
                      <div className="font-mono text-xs font-semibold text-[var(--text1)]">{rc?.qty_carton ?? line.qty_carton ?? "—"}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[var(--text3)]">รับแล้ว</div>
                      <div className="font-mono text-xs font-semibold text-[var(--text1)]">{rc?.received_carton ?? "—"}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[var(--text3)]">คงเหลือ</div>
                      {rc ? (
                        <div className={`font-mono text-xs font-semibold ${rc.carton_diff < 0 ? "text-[var(--fail)]" : rc.carton_diff === 0 ? "text-[var(--ok)]" : "text-amber-400"}`}>
                          {rc.carton_diff > 0 ? `+${rc.carton_diff}` : rc.carton_diff}
                        </div>
                      ) : <div className="text-[var(--text3)] text-xs">—</div>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop: table */}
          {rcLoading ? (
            <div className="hidden md:block card2 p-4 text-xs text-[var(--text3)]">กำลังโหลด...</div>
          ) : (
            <div className="hidden md:block card overflow-x-auto">
              <table className="w-full text-sm min-w-[640px]">
                <thead className="bg-[var(--surface)]">
                  <tr className="text-xs text-[var(--text3)] border-b border-[var(--border)]">
                    <th className="text-left px-4 py-3 font-medium">Material</th>
                    <th className="text-left px-4 py-3 font-medium">Batch</th>
                    <th className="text-left px-4 py-3 font-medium">FDA Cat.</th>
                    <th className="text-right px-4 py-3 font-medium">PO (ลัง)</th>
                    <th className="text-right px-4 py-3 font-medium">รับแล้ว</th>
                    <th className="text-right px-4 py-3 font-medium">คงเหลือ</th>
                    <th className="text-center px-4 py-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {merged.map(({ line, rc }) => {
                    const cfg = rc ? STATUS_CONFIG[rc.receiving_status] : null;
                    return (
                      <tr key={line.id} className="hover:bg-[var(--surface)] transition-colors">
                        <td className="px-4 py-3">
                          <div className="font-mono text-xs text-[var(--text1)]">{line.material_code}</div>
                          {line.material_desc && (
                            <div className="text-xs text-[var(--text3)] truncate max-w-[160px]">{line.material_desc}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-[var(--text2)]">{line.batch_no ?? "—"}</td>
                        <td className="px-4 py-3"><FdaTag category={line.fda_category_desc} /></td>
                        <td className="px-4 py-3 text-right font-mono text-xs text-[var(--text1)]">
                          {rc?.qty_carton ?? line.qty_carton ?? "—"}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs text-[var(--text1)]">
                          {rc?.received_carton ?? "—"}
                        </td>
                        <td className={`px-4 py-3 text-right font-mono text-xs font-semibold ${rc ? (rc.carton_diff < 0 ? "text-[var(--fail)]" : rc.carton_diff === 0 ? "text-[var(--ok)]" : "text-amber-400") : "text-[var(--text3)]"}`}>
                          {rc ? (rc.carton_diff > 0 ? `+${rc.carton_diff}` : rc.carton_diff) : "—"}
                        </td>
                        <td className="px-4 py-3 text-center">
                          {cfg && (
                            <span className={`inline-flex items-center px-2 py-0.5 rounded border text-[10px] font-semibold ${cfg.cls}`}>
                              {cfg.label}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Invoice info */}
        {(first.invoice_no || first.inv_date) && (
          <div className="card2 p-3 sm:p-4 space-y-1 text-sm">
            <div className="text-xs text-[var(--text3)] font-medium mb-2">Invoice</div>
            {first.invoice_no && <div className="text-[var(--text1)] font-mono text-sm break-all">{first.invoice_no}</div>}
            {first.inv_date   && <div className="text-[var(--text2)] text-xs sm:text-sm">{formatDate(first.inv_date)}</div>}
          </div>
        )}
      </div>
    </AppLayout>
  );
}
