"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import AppLayout from "@/components/layout/AppLayout";
import { PageHeader, EmptyState, ValidationBadge, SeverityBadge, LoadingSkeleton } from "@/components/ui";
import { useValidationLogs } from "@/hooks/useWMS";
import { formatDateTime } from "@/lib/utils";
import { encodeId } from "@/lib/obfuscate";

export default function ValidationPage() {
  const router = useRouter();
  const { data: logs = [], isLoading } = useValidationLogs();
  const [filter, setFilter] = useState<"ALL"|"FAIL"|"PASS">("ALL");
  const [ruleFilter, setRuleFilter] = useState("");

  const rules = Array.from(new Set(logs.map(l => l.rule_code)));

  const filtered = logs.filter(l => {
    const matchResult = filter === "ALL" || l.result === filter;
    const matchRule   = !ruleFilter || l.rule_code === ruleFilter;
    return matchResult && matchRule;
  });

  const blockCount = logs.filter(l => l.result === "FAIL" && l.severity === "BLOCK").length;
  const warnCount  = logs.filter(l => l.result === "FAIL" && l.severity === "WARN").length;

  return (
    <AppLayout>
      <div className="animate-in">
        <PageHeader title="Validation Logs" subtitle="บันทึกการตรวจสอบการเคลื่อนย้ายสินค้า"/>

        <div className="grid grid-cols-3 gap-4 mb-6">
          <div className="card p-4"><div className="text-xs text-[var(--text3)] mb-1">Total Checks</div><div className="font-display text-xl font-700 text-[var(--text1)]">{logs.length}</div></div>
          <div className="card p-4 border-red-500/20"><div className="text-xs text-[var(--text3)] mb-1">Blocked</div><div className="font-display text-xl font-700 text-red-400">{blockCount}</div></div>
          <div className="card p-4 border-amber-500/20"><div className="text-xs text-[var(--text3)] mb-1">Warnings</div><div className="font-display text-xl font-700 text-amber-400">{warnCount}</div></div>
        </div>

        <div className="flex flex-wrap gap-3 mb-4">
          <div className="flex gap-1 bg-[var(--surface)] p-1 rounded-lg border border-[var(--border)]">
            {(["ALL","FAIL","PASS"] as const).map(f => (
              <button key={f} onClick={() => setFilter(f)} className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${filter === f ? "bg-[var(--brand-20)] text-[var(--brand)]" : "text-[var(--text3)] hover:text-[var(--text1)]"}`}>
                {f}
              </button>
            ))}
          </div>
          {rules.length > 0 && (
            <select className="inp w-auto text-xs" value={ruleFilter} onChange={e => setRuleFilter(e.target.value)}>
              <option value="">All rules</option>
              {rules.map(r => <option key={r} value={r}>{r}</option>)}
            </select>
          )}
        </div>

        {isLoading ? <LoadingSkeleton rows={8}/> : filtered.length === 0 ? (
          <EmptyState icon={<ShieldCheck size={36}/>} title="No validation logs found"/>
        ) : (
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[var(--surface)]">
                  <tr className="text-xs text-[var(--text3)] border-b border-[var(--border)]">
                    <th className="text-left px-4 py-3 font-medium">Rule</th>
                    <th className="text-left px-4 py-3 font-medium hidden sm:table-cell">Location</th>
                    <th className="text-left px-4 py-3 font-medium">Result</th>
                    <th className="text-left px-4 py-3 font-medium hidden sm:table-cell">Severity</th>
                    <th className="text-left px-4 py-3 font-medium hidden md:table-cell">Reason</th>
                    <th className="text-right px-4 py-3 font-medium hidden lg:table-cell">By</th>
                    <th className="text-right px-4 py-3 font-medium">When</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {filtered.map(log => (
                    <tr key={log.id}
                      className="hover:bg-[var(--surface)] transition-colors cursor-pointer"
                      onClick={() => log.movement_id
                        ? router.push(`/movement/${encodeId(log.movement_id)}`)
                        : router.push(`/locations/${encodeId(log.location_code)}`)
                      }>
                      <td className="px-4 py-3 font-mono text-xs text-[var(--text1)]">{log.rule_code}</td>
                      <td className="px-4 py-3 font-mono text-xs text-[var(--brand)] hidden sm:table-cell">{log.location_code}</td>
                      <td className="px-4 py-3"><ValidationBadge status={log.result}/></td>
                      <td className="px-4 py-3 hidden sm:table-cell"><SeverityBadge severity={log.severity}/></td>
                      <td className="px-4 py-3 text-xs text-[var(--text3)] hidden md:table-cell max-w-xs">
                        <span className="truncate block">{log.fail_reason ?? "—"}</span>
                      </td>
                      <td className="px-4 py-3 text-right text-xs text-[var(--text3)] hidden lg:table-cell">{log.checked_by ?? "system"}</td>
                      <td className="px-4 py-3 text-right text-xs text-[var(--text3)] whitespace-nowrap">{formatDateTime(log.checked_at)}</td>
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
