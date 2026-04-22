"use client";
import { useState } from "react";
import { Search, Plus, Trash2, MapPin, Shield, ChevronRight, Pencil, Check, X } from "lucide-react";
import { LoadingSkeleton, EmptyState } from "@/components/ui";
import {
  useLocations, useLocationRules, useAllValidationRules,
  useAssignRule, useRemoveRule,
} from "@/hooks/useWMS";
import type { LocationDetail, LocationRuleWithDef, AssignRulePayload } from "@/types";
import { humanizeParams } from "@/lib/conditionSummary";

// ── location info badge ───────────────────────────────────

function InfoBadge({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <div className="flex flex-col">
      <span className="text-[10px] text-[var(--text3)] uppercase tracking-wider">{label}</span>
      <span className="text-xs font-medium text-[var(--text1)]">{value}</span>
    </div>
  );
}

// ── assigned rule card (with inline edit) ────────────────

function AssignedRuleCard({ rule, locationCode, onRemove, onSave }: {
  rule: LocationRuleWithDef;
  locationCode: string;
  onRemove: () => void;
  onSave: (payload: AssignRulePayload) => void;
}) {
  const [editing, setEditing]       = useState(false);
  const [jsonOpen, setJsonOpen]     = useState(false);
  const [severity, setSeverity]     = useState<"BLOCK" | "WARN">(rule.severity as "BLOCK" | "WARN");
  const [applyOn, setApplyOn]       = useState<"ALL" | "PUT" | "PICK">(rule.apply_on as "ALL" | "PUT" | "PICK");
  const human = humanizeParams((rule.params_schema ?? rule.params) as Record<string, unknown> | null);

  const handleSave = () => {
    onSave({ location_code: locationCode, rule_code: rule.rule_code, severity, apply_on: applyOn });
    setEditing(false);
  };

  return (
    <div className={`card overflow-hidden ${!rule.is_active ? "opacity-40" : ""}`}>
      <div className="px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-xs text-[var(--brand)]">{rule.rule_code}</span>
            <span className="text-sm text-[var(--text1)]">{rule.rule_name}</span>
            {!editing && (
              <>
                <span className={`text-[10px] px-1.5 py-0.5 rounded border font-medium ${
                  rule.severity === "BLOCK"
                    ? "bg-red-500/10 text-red-400 border-red-500/20"
                    : "bg-amber-500/10 text-amber-400 border-amber-500/20"
                }`}>{rule.severity}</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded border border-[var(--border)] text-[var(--text3)]">
                  {rule.apply_on}
                </span>
              </>
            )}
          </div>
          {rule.description && !editing && (
            <div className="text-xs text-[var(--text3)] mt-0.5">{rule.description}</div>
          )}
          {human && !editing && (
            <div className="mt-1">
              <div className="text-xs text-[var(--text2)] leading-relaxed">{human}</div>
              <button
                className="text-[10px] text-[var(--text3)] hover:text-[var(--brand)] mt-0.5 transition-colors"
                onClick={() => setJsonOpen(v => !v)}>
                {jsonOpen ? "▲ ซ่อน JSON" : "▼ ดู JSON"}
              </button>
              {jsonOpen && (
                <pre className="mt-1.5 text-[10px] font-mono bg-[var(--surface)] rounded px-3 py-2 text-[var(--text2)] overflow-x-auto border border-[var(--border)]">
                  {JSON.stringify(rule.params_schema ?? rule.params, null, 2)}
                </pre>
              )}
            </div>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {editing ? (
            <>
              <button onClick={handleSave} className="btn btn-ghost p-1.5 text-[var(--ok)] hover:text-[var(--ok)]" title="บันทึก">
                <Check size={14} />
              </button>
              <button onClick={() => { setEditing(false); setSeverity(rule.severity as "BLOCK"|"WARN"); setApplyOn(rule.apply_on as "ALL"|"PUT"|"PICK"); }} className="btn btn-ghost p-1.5" title="ยกเลิก">
                <X size={14} />
              </button>
            </>
          ) : (
            <button onClick={() => setEditing(true)} className="btn btn-ghost p-1.5 text-[var(--text3)] hover:text-[var(--text1)]" title="แก้ไข">
              <Pencil size={13} />
            </button>
          )}
          <button onClick={onRemove} className="btn btn-ghost p-1.5 hover:text-rose-400" title="Remove rule">
            <Trash2 size={14} />
          </button>
        </div>
      </div>

      {/* Inline edit form */}
      {editing && (
        <div className="border-t border-[var(--border)] px-4 py-3 grid grid-cols-2 gap-3 bg-[var(--surface)]">
          <div>
            <label className="label text-[10px]">Severity</label>
            <select className="inp text-sm" value={severity} onChange={e => setSeverity(e.target.value as "BLOCK"|"WARN")}>
              <option value="BLOCK">BLOCK — ห้ามผ่าน</option>
              <option value="WARN">WARN — เตือนเท่านั้น</option>
            </select>
          </div>
          <div>
            <label className="label text-[10px]">Apply On</label>
            <select className="inp text-sm" value={applyOn} onChange={e => setApplyOn(e.target.value as "ALL"|"PUT"|"PICK")}>
              <option value="ALL">ALL</option>
              <option value="PUT">PUT (Putaway)</option>
              <option value="PICK">PICK (Picking)</option>
            </select>
          </div>
        </div>
      )}
    </div>
  );
}

// ── rules panel for selected location ────────────────────

function LocationRulesPanel({ loc }: { loc: LocationDetail }) {
  const { data: rules = [], isLoading } = useLocationRules(loc.location_code);
  const { data: allRules = [] }          = useAllValidationRules();
  const assign = useAssignRule();
  const remove  = useRemoveRule();

  const [showAdd, setShowAdd]       = useState(false);
  const [ruleCode, setRuleCode]     = useState("");
  const [severity, setSeverity]     = useState<"BLOCK" | "WARN">("BLOCK");
  const [applyOn, setApplyOn]       = useState<"ALL" | "PUT" | "PICK">("ALL");

  const activeRuleCodes = new Set((rules as LocationRuleWithDef[]).filter(r => r.is_active).map(r => r.rule_code));
  const availableRules  = allRules.filter(r => r.is_active && !activeRuleCodes.has(r.rule_code));

  const handleAssign = async () => {
    if (!ruleCode) return;
    const payload: AssignRulePayload = {
      location_code: loc.location_code,
      rule_code:     ruleCode,
      severity,
      apply_on:      applyOn,
    };
    const { error } = await assign.mutateAsync(payload);
    if (!error) { setShowAdd(false); setRuleCode(""); }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Location detail card */}
      <div className="card p-4 space-y-3">
        <div className="flex items-center gap-2">
          <MapPin size={14} className="text-[var(--brand)]" />
          <span className="font-bold font-mono text-[var(--text1)] text-lg">{loc.location_code}</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2 text-sm">
          <InfoBadge label="Plant"    value={loc.plant} />
          <InfoBadge label="Sloc"     value={loc.sloc} />
          <InfoBadge label="Zone"     value={loc.location_zone_desc} />
          <InfoBadge label="Type"     value={loc.location_type_desc} />
          <InfoBadge label="Row"      value={loc.row} />
          <InfoBadge label="Column"   value={loc.column} />
          <InfoBadge label="Bin"      value={loc.bin} />
          <InfoBadge label="Layers"   value={loc.stack_layer?.toString()} />
          <InfoBadge label="Mat Policy" value={loc.material_code_policy} />
        </div>
        {/* context hints */}
        {/* <div className="flex flex-wrap gap-2 pt-1 border-t border-[var(--border)]">
          {loc.material_code_policy && (
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20">
              💡 มี Material Policy → ควรเปิด MATERIAL_POLICY
            </span>
          )}
          {loc.location_type_desc && (
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20">
              💡 มี Location Type → ควรเปิด LOCATION_TYPE_MATCH
            </span>
          )}
          {loc.location_zone_desc && (
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-400 border border-purple-500/20">
              💡 มี Zone → ควรเปิด ZONE_MATCH
            </span>
          )}
        </div> */}
      </div>

      {/* Assigned rules */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <Shield size={14} className="text-[var(--text3)]" />
            <span className="text-sm font-semibold text-[var(--text1)]">Rules ที่ผูกอยู่</span>
          </div>
          <button className="btn btn-primary text-xs" onClick={() => setShowAdd(v => !v)}>
            <Plus size={12} /> Add Rule
          </button>
        </div>

        {/* Add rule form */}
        {showAdd && (
          <div className="card p-3 mb-3 space-y-3 border-[var(--brand-30)]">
            <div className="text-xs font-semibold text-[var(--brand)]">เพิ่ม Rule ใหม่</div>
            <div>
              <label className="label">Rule Code</label>
              <select className="inp" value={ruleCode} onChange={e => setRuleCode(e.target.value)}>
                <option value="">— เลือก rule —</option>
                {availableRules.map(r => (
                  <option key={r.rule_code} value={r.rule_code}>
                    {r.rule_code} — {r.rule_name}
                  </option>
                ))}
              </select>
              {ruleCode && (() => {
                const selected = availableRules.find(r => r.rule_code === ruleCode);
                if (!selected) return null;
                const summary = humanizeParams(selected.params_schema as Record<string, unknown> | null);
                return (
                  <div className="mt-2 rounded-lg bg-[var(--surface)] border border-[var(--border)] px-3 py-2 space-y-0.5">
                    {selected.description && (
                      <div className="text-xs text-[var(--text3)]">{selected.description}</div>
                    )}
                    {summary && (
                      <div className="text-xs text-[var(--text2)] leading-relaxed">{summary}</div>
                    )}
                  </div>
                );
              })()}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Severity</label>
                <select className="inp" value={severity} onChange={e => setSeverity(e.target.value as "BLOCK" | "WARN")}>
                  <option value="BLOCK">BLOCK — ห้ามผ่าน</option>
                  <option value="WARN">WARN — เตือนเท่านั้น</option>
                </select>
              </div>
              <div>
                <label className="label">Apply On</label>
                <select className="inp" value={applyOn} onChange={e => setApplyOn(e.target.value as "ALL" | "PUT" | "PICK")}>
                  <option value="ALL">ALL</option>
                  <option value="PUT">PUT (Putaway)</option>
                  <option value="PICK">PICK (Picking)</option>
                </select>
              </div>
            </div>
            <div className="flex gap-2">
              <button className="btn btn-secondary flex-1" onClick={() => setShowAdd(false)}>Cancel</button>
              <button className="btn btn-primary flex-1" disabled={!ruleCode || assign.isPending} onClick={handleAssign}>
                {assign.isPending ? "Saving…" : "Assign"}
              </button>
            </div>
          </div>
        )}

        {isLoading ? <LoadingSkeleton rows={2} /> : (rules as LocationRuleWithDef[]).length === 0 ? (
          <div className="text-center py-6 text-[var(--text3)] text-sm">ยังไม่มี rule ผูกกับ location นี้</div>
        ) : (
          <div className="space-y-2">
            {(rules as LocationRuleWithDef[]).map(r => (
              <AssignedRuleCard
                key={r.id}
                rule={r}
                locationCode={loc.location_code}
                onRemove={() => remove.mutate({ locationCode: loc.location_code, ruleCode: r.rule_code })}
                onSave={(payload) => assign.mutate(payload)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ── main tab ──────────────────────────────────────────────

export function TabLocations() {
  const { data: locations = [], isLoading } = useLocations();
  const [search, setSearch]       = useState("");
  const [selected, setSelected]   = useState<LocationDetail | null>(null);
  const [page, setPage]           = useState(1);
  const PAGE_SIZE = 6;

  const filtered = (locations as LocationDetail[]).filter(l => {
    if (!search) return true;
    const s = search.toLowerCase();
    return (
      l.location_code.toLowerCase().includes(s) ||
      (l.location_type_desc ?? "").toLowerCase().includes(s) ||
      (l.location_zone_desc ?? "").toLowerCase().includes(s) ||
      (l.sloc ?? "").toLowerCase().includes(s)
    );
  });

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  const paginated  = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="grid grid-cols-1 md:grid-cols-[300px_1fr] gap-4 items-start">
      {/* Left: location list */}
      <div className="space-y-2">
        <div className="relative">
          {!search && <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text3)]" />}
          <input
            className={`inp w-full text-sm ${!search ? "pl-8" : ""}`}
            placeholder="     ค้นหา location, zone, type…"
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1); }}
          />
        </div>
        <div className="text-[11px] text-[var(--text3)] font-semibold uppercase tracking-wider">
          {filtered.length} locations
        </div>

        {isLoading ? <LoadingSkeleton rows={5} /> : filtered.length === 0 ? (
          <EmptyState icon={<MapPin size={28} />} title="ไม่พบ Location" subtitle="ลองค้นหาด้วยคำอื่น" />
        ) : (
          <div className="space-y-1">
            {paginated.map(l => (
              <button
                key={l.location_code}
                onClick={() => setSelected(l)}
                className={`w-full text-left px-3 py-2.5 rounded-xl border transition-all ${
                  selected?.location_code === l.location_code
                    ? "bg-[var(--brand-15)] border-[var(--brand-30)] text-[var(--brand)]"
                    : "bg-[var(--card)] border-[var(--border)] hover:border-[var(--borderhi)]"
                }`}>
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-mono text-sm font-bold">{l.location_code}</div>
                    <div className="text-[11px] text-[var(--text3)] mt-0.5 leading-tight">
                      {[l.location_type_desc, l.location_zone_desc, l.sloc].filter(Boolean).join(" · ")}
                    </div>
                    {l.material_code_policy && (
                      <div className="text-[10px] text-amber-400 mt-0.5">Policy: {l.material_code_policy}</div>
                    )}
                  </div>
                  <ChevronRight size={13} className="text-[var(--text3)] shrink-0" />
                </div>
              </button>
            ))}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between pt-1">
            <button
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page === 1}
              className="btn btn-ghost text-xs px-2 py-1 disabled:opacity-30">
              ← ก่อน
            </button>
            <span className="text-[11px] text-[var(--text3)]">{page} / {totalPages}</span>
            <button
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              className="btn btn-ghost text-xs px-2 py-1 disabled:opacity-30">
              ถัดไป →
            </button>
          </div>
        )}
      </div>

      {/* Right: rules panel */}
      <div>
        {selected ? (
          <LocationRulesPanel loc={selected} />
        ) : (
          <div className="flex flex-col items-center justify-center py-20 text-center text-[var(--text3)]">
            <MapPin size={32} className="mb-3 opacity-30" />
            <p className="text-sm">เลือก Location ทางซ้ายเพื่อดูและจัดการ Rules</p>
          </div>
        )}
      </div>
    </div>
  );
}
