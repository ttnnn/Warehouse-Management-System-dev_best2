"use client";
import { useParams,useRouter } from "next/navigation";
import { ArrowLeft, ArrowLeftRight } from "lucide-react";
import Link from "next/link";
import AppLayout from "@/components/layout/AppLayout";
import { ValidationBadge, SeverityBadge, MovementBadge, LoadingSkeleton } from "@/components/ui";
import { useMovement, useMovementLogs } from "@/hooks/useWMS";
import { useQuery } from "@tanstack/react-query";
import * as api from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import { decodeId, encodeId } from "@/lib/obfuscate";

export default function MovementDetailPage() {
  const { id: encodedId } = useParams<{ id: string }>();
  const id = decodeId(encodedId);
  const router   = useRouter();

  const { data: mv,   isLoading } = useMovement(id);
  const { data: logs = []       } = useMovementLogs(id);
  const { data: matProduct } = useQuery({
    queryKey: ["masterProduct", mv?.material_code],
    queryFn:  () => api.getMasterProductByCode(mv!.material_code!),
    enabled:  !!mv?.material_code,
    staleTime: 5 * 60_000,
  });

  if (isLoading) return <AppLayout><LoadingSkeleton rows={6}/></AppLayout>;
  if (!mv) return (
    <AppLayout>
      <div className="text-[var(--text3)] text-sm">Movement not found</div>
    </AppLayout>
  );


  return (
    <AppLayout>
      <div className="animate-in space-y-6">
        {/* Header */}
        <div>
          {/* <Link href="/movement" className="btn btn-ghost text-xs mb-3 -ml-1">
            <ArrowLeft size={14}/> Back
          </Link> */}
          <button
            onClick={() => router.back()}
            className="btn btn-ghost text-xs mb-3 -ml-1 flex items-center gap-1">
            <ArrowLeft size={14} />Back
          </button>
          <div className="flex items-center gap-3 mb-1">
            <MovementBadge type={mv.movement_type}/>
            <h1 className="font-display text-xl font-800 text-[var(--text1)] font-mono">{mv.id.slice(0, 8)}…</h1>
            {/* <span className={`text-xs px-2 py-0.5 rounded border font-medium ${mv.status ? "bg-[var(--ok-bg)] text-[var(--ok)] border-[var(--ok-border)]" : "bg-[var(--fail-bg,#2d1212)] text-[var(--fail)] border-[var(--fail-border)]"}`}>
              {mv.status ? "SUCCESS" : "FAILED"}
            </span> */}
          </div>
          {/* <p className="text-sm text-[var(--text2)]">{formatDateTime(mv.created_date)}{mv.created_by ? ` · by ${mv.created_by}` : ""}</p> */}
            {/* Dates */}
            <div className="text-xs text-[var(--text3)] space-x-0.5">
              <div>Created: {formatDateTime(mv.created_date)} / Updated: {formatDateTime(mv.updated_date)} </div>
              {/* <div>Updated: {formatDateTime(mv.updated_date)}</div> */}
            </div>
        </div>

        {/* Info cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: "Material",  value: mv.material_code,    mono: true  },
            { label: "Batch",     value: mv.batch_no ?? "—",  mono: true  },
            { label: "From",      value: mv.location_from ?? "—", mono: true },
            { label: "To",        value: mv.location_to,      mono: true  },
          ].map(({ label, value, mono }) => (
            <div key={label} className="card2 p-3">
              <div className="text-xs text-[var(--text3)] mb-1">{label}</div>
              <div className={`font-medium text-[var(--text1)] ${mono ? "font-mono text-sm" : ""}`}>{value}</div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="card2 p-3">
            <div className="text-xs text-[var(--text3)] mb-1">Qty (Cartons)</div>
            <div className="font-display text-xl font-700 text-[var(--text1)]">{mv.qty_carton}</div>
            {mv.partial && mv.qty_partial != null && (
              <div className="text-xs text-[var(--text3)] mt-0.5">+ {mv.qty_partial} units partial</div>
            )}
          </div>
          <div className="card2 p-3">
            <div className="text-xs text-[var(--text3)] mb-1">ชื่อสินค้า</div>
            <div className="text-sm text-[var(--text1)] leading-snug">{matProduct?.material_desc ?? "—"}</div>
          </div>
          <div className="card2 p-3">
            <div className="text-xs text-[var(--text3)] mb-1">Created By</div>
            <div className="font-medium text-sm text-[var(--text1)] truncate">{mv.created_by ?? "—"}</div>
          </div>
          <div className="card2 p-3">
            <div className="text-xs text-[var(--text3)] mb-1">Status</div>
            <div className="mt-1">
              <span className={`text-xs px-2 py-0.5 rounded border font-medium ${mv.status ? "bg-[var(--ok-bg)] text-[var(--ok)] border-[var(--ok-border)]" : "bg-[var(--fail-bg,#2d1212)] text-[var(--fail)] border-[var(--fail-border)]"}`}>
                {mv.status ? "SUCCESS" : "FAILED"}
              </span>
            </div>
          </div>
        </div>

        {/* Quick links */}
        <div className="flex gap-3 flex-wrap">
          {mv.location_from && !mv.location_from.startsWith("490") && (
            <Link href={`/locations/${encodeId(mv.location_from)}`} className="btn btn-secondary text-xs">
              From: {mv.location_from}
            </Link>
          )}
          <Link href={`/locations/${encodeId(mv.location_to ?? "")}`} className="btn btn-secondary text-xs">
            <ArrowLeftRight size={13}/> Location To: {mv.location_to}
          </Link>
          {mv.location_from && mv.location_from.startsWith("490") && (
            <Link href={`/receiving`} className="btn btn-secondary text-xs">
              GR Doc: {mv.location_from}
            </Link>
          )}
        </div>

        {/* Validation Logs — แสดงเฉพาะมีข้อมูล */}
        {logs.length > 0 && (
          <div>
            <h2 className="font-display font-700 text-[var(--text1)] mb-3">Validation Log</h2>
            <div className="card overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-[var(--surface)]">
                  <tr className="text-xs text-[var(--text3)] border-b border-[var(--border)]">
                    <th className="text-left px-4 py-3 font-medium">Rule</th>
                    <th className="text-left px-4 py-3 font-medium">Result</th>
                    <th className="text-left px-4 py-3 font-medium">Severity</th>
                    <th className="text-left px-4 py-3 font-medium hidden md:table-cell">Reason</th>
                    <th className="text-right px-4 py-3 font-medium hidden lg:table-cell">Checked At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {logs.map(log => (
                    <tr key={log.id} className={log.result === "FAIL" ? "bg-red-500/[0.03]" : ""}>
                      <td className="px-4 py-3 font-mono text-xs text-[var(--text1)]">{log.rule_code}</td>
                      <td className="px-4 py-3"><ValidationBadge status={log.result}/></td>
                      <td className="px-4 py-3"><SeverityBadge severity={log.severity}/></td>
                      <td className="px-4 py-3 text-xs text-[var(--text2)] hidden md:table-cell max-w-xs">
                        <span className="block truncate">{log.fail_reason ?? "—"}</span>
                      </td>
                      <td className="px-4 py-3 text-right text-xs text-[var(--text3)] hidden lg:table-cell whitespace-nowrap">
                        {formatDateTime(log.checked_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Params snapshot */}
        {logs.some(l => l.params_used && Object.keys(l.params_used).length > 0) && (
          <div>
            <h2 className="font-display font-700 text-[var(--text1)] mb-3 text-sm">Params Snapshot</h2>
            <div className="space-y-2">
              {logs.filter(l => l.params_used && Object.keys(l.params_used).length > 0).map(log => (
                <div key={log.id} className="card2 px-4 py-2">
                  <div className="text-xs text-[var(--text3)] mb-1 font-mono">{log.rule_code}</div>
                  <pre className="text-xs font-mono text-[var(--text2)] overflow-x-auto">
                    {JSON.stringify(log.params_used, null, 2)}
                  </pre>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Dates
        <div className="text-xs text-[var(--text3)] space-y-0.5">
          <div>Created: {formatDateTime(mv.created_date)}</div>
          <div>Updated: {formatDateTime(mv.updated_date)}</div>
        </div> */}
      </div>
    </AppLayout>
  );
}
