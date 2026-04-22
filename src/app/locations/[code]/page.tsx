"use client";
import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Plus, ShieldCheck, Package, ArrowLeftRight, Trash2, Filter, Pencil } from "lucide-react";
import AppLayout from "@/components/layout/AppLayout";
import { Modal, EmptyState, Field, StatusBadge, SeverityBadge, ValidationBadge, MovementBadge, LoadingSkeleton } from "@/components/ui";
import { encodeId, decodeId } from "@/lib/obfuscate";
import {
  useLocation, useBalanceByLocation, useLocationRules,
  useValidationRules, useAssignRule, useRemoveRule,
  useLocationMovements, useValidationLogs,
  useCreateAndAssignConditionRule,
  useLocationTypes, useLocationZones, useUpdateLocation,
  useInventoryPOs,
} from "@/hooks/useWMS";
import { formatDateTime } from "@/lib/utils";
import type { ConditionField, ConditionOp } from "@/types";
import { FDA_CATEGORY_OPTIONS, CONDITION_FIELDS, CONDITION_OPS } from "@/types";
import { humanizeParams } from "@/lib/conditionSummary";
import { AgingTag } from "@/components/ui/AgingTag";

export default function LocationDetailPage() {
  const { code: encodedCode } = useParams<{ code: string }>();
  const code = decodeId(encodedCode);
  const router = useRouter();

  const { data: location, isLoading } = useLocation(code);
  const { data: balance   = [] }      = useBalanceByLocation(code);
  const { data: allPOs    = [] }      = useInventoryPOs();

  const matName = new Map<string, string>();
  for (const po of allPOs) {
    if (po.material_code && po.material_desc) matName.set(po.material_code, po.material_desc);
  }
  const { data: rules     = [] }      = useLocationRules(code);
  const { data: allRules  = [] }      = useValidationRules();
  const { data: movements = [] }      = useLocationMovements(code);
  const { data: valLogs   = [] }      = useValidationLogs(code);
  const { data: types = [] } = useLocationTypes();
  const { data: zones = [] } = useLocationZones();
  const updateLocation = useUpdateLocation();
  const assignRule  = useAssignRule();
  const removeRule  = useRemoveRule();
  const createCond  = useCreateAndAssignConditionRule(code);

  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    location_type_code: "", location_zone_code: "",
    plant: "", sloc: "", row: "", column: "", bin: "",
    stack_layer: 1, status: "Active" as "Active" | "Inactive" | "Blocked",
  });

  const openEdit = () => {
    if (!location) return;
    // normalise to title-case to match DB values ("Active", "Blocked", "Inactive")
    const rawStatus = (location.status ?? "Active").toLowerCase();
    const normStatus = (rawStatus === "blocked" ? "Blocked" : rawStatus === "inactive" ? "Inactive" : "Active") as "Active" | "Inactive" | "Blocked";
    setEditForm({
      location_type_code: location.location_type_code ?? "",
      location_zone_code: location.location_zone_code ?? "",
      plant:       location.plant  ?? "",
      sloc:        location.sloc   ?? "",
      row:         location.row    ?? "",
      column:      location.column ?? "",
      bin:         location.bin    ?? "",
      stack_layer: location.stack_layer ?? 1,
      status:      normStatus,
    });
    setEditOpen(true);
  };

  const handleEdit = async () => {
    const { error } = await updateLocation.mutateAsync({ code, payload: editForm });
    if (!error) setEditOpen(false);
  };

  const [ruleOpen, setRuleOpen] = useState(false);
  const [ruleForm, setRuleForm] = useState({
    rule_code: "", severity: "BLOCK" as "BLOCK"|"WARN",
    apply_on: "ALL" as "PUT"|"PICK"|"ALL", priority: 1,
    params: "{}"
  });

  const BLANK_COND = {
    rule_name: "", description: "",
    field: "fda_category_code" as ConditionField,
    op: "in" as ConditionOp,
    values: [] as string[],
    tagInput: "",
    severity: "BLOCK" as "BLOCK"|"WARN",
    apply_on: "ALL" as "PUT"|"PICK"|"ALL",
    priority: 10,
  };
  const [condOpen, setCondOpen] = useState(false);
  const [condForm, setCondForm] = useState(BLANK_COND);

  const toggleCondValue = (v: string) =>
    setCondForm(f => ({
      ...f,
      values: f.values.includes(v) ? f.values.filter(x => x !== v) : [...f.values, v],
    }));

  const addCondTag = () => {
    const t = condForm.tagInput.trim();
    if (t && !condForm.values.includes(t))
      setCondForm(f => ({ ...f, values: [...f.values, t], tagInput: "" }));
    else setCondForm(f => ({ ...f, tagInput: "" }));
  };

  const handleCreateCond = async () => {
    if (!condForm.rule_name.trim() || condForm.values.length === 0) return;
    const { error } = await createCond.mutateAsync({
      rule_name:   condForm.rule_name.trim(),
      description: condForm.description.trim() || undefined,
      root: { type: "group" as const, logic: "AND" as const, items: [{ type: "condition" as const, field: condForm.field, op: condForm.op, values: condForm.values }] },
      severity:    condForm.severity,
      apply_on:    condForm.apply_on,
      priority:    condForm.priority,
    });
    if (!error) { setCondOpen(false); setCondForm(BLANK_COND); }
  };

  const [activeTab, setActiveTab]       = useState<"balance"|"rules"|"movements"|"logs">("balance");
  const [expandedJson, setExpandedJson] = useState<string | null>(null);


  const availableRules = allRules.filter(r => !rules.find(lr => lr.rule_code === r.rule_code));

  const handleAssign = async () => {
    if (!ruleForm.rule_code) return;
    let params: Record<string, unknown> | undefined;
    try { params = JSON.parse(ruleForm.params); } catch { params = {}; }
    const { error } = await assignRule.mutateAsync({
      location_code: code,
      rule_code: ruleForm.rule_code,
      severity: ruleForm.severity,
      apply_on: ruleForm.apply_on,
      priority: ruleForm.priority,
      params: Object.keys(params ?? {}).length ? params : undefined,
    });
    if (!error) { setRuleOpen(false); setRuleForm({ rule_code:"", severity:"BLOCK", apply_on:"ALL", priority:1, params:"{}" }); }
  };

  const TABS = [
    { key:"balance",   label:"Inventory",   count:balance.length },
    { key:"rules",     label:"Rules",       count:rules.length },
    { key:"movements", label:"Movements",   count:movements.length },
    // { key:"logs",      label:"Val. Logs",   count:valLogs.filter(l => l.result === "FAIL").length },
  ];

  if (isLoading) return <AppLayout><LoadingSkeleton rows={6}/></AppLayout>;

  return (
    <AppLayout>
      <div className="animate-in space-y-6">
        {/* Header */}
        <div>
          {/* <button className="btn btn-ghost text-xs mb-3 -ml-1" onClick={() => router.push("/locations")}> */}
          <button className="btn btn-ghost text-xs mb-3 -ml-1" onClick={() => router.back()}>
            <ArrowLeft size={14}/> Back
          </button>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="font-display text-2xl font-800 text-[var(--text1)] font-mono">{code}</h1>
                {location && <StatusBadge status={location.status}/>}
              </div>
              <p className="text-sm text-[var(--text2)] mt-0.5 flex flex-wrap gap-x-1">
                <span>{location?.location_type_desc ?? "—"}</span>
                <span>·</span>
                <span>{location?.location_zone_desc ?? "—"}</span>
                <span>·</span>
                <span>Plant {location?.plant ?? "—"} / {location?.sloc ?? "—"}</span>
              </p>
            </div>
            {location && (
              <button className="btn btn-secondary shrink-0" onClick={openEdit}>
                <Pencil size={14}/> Edit
              </button>
            )}
          </div>

          {/* Info cards */}
          {location && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
              {[
                { label:"Stack Layers", value: location.stack_layer },
                { label:"ลัง", value: location.total_qty_carton },
                { label:"Materials", value: location.material_count },
                { label:"Rules", value: rules.length },
              ].map(({ label, value }) => (
                <div key={label} className="card2 p-3">
                  <div className="text-xs text-[var(--text3)] mb-1">{label}</div>
                  <div className="font-display text-xl font-700 text-[var(--text1)]">{value}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Tabs */}
        <div className="overflow-x-auto">
          <div className="flex gap-1 bg-[var(--surface)] p-1 rounded-lg border border-[var(--border)] w-fit">
            {TABS.map(t => (
              <button key={t.key} onClick={() => setActiveTab(t.key as typeof activeTab)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                  activeTab === t.key ? "bg-[var(--brand-20)] text-[var(--brand)]" : "text-[var(--text2)] hover:text-[var(--text1)]"
                }`}>
                {t.label}
                {t.count > 0 && <span className="bg-[var(--surface-hi)] px-1.5 rounded-full text-[10px]">{t.count}</span>}
              </button>
            ))}
          </div>
        </div>

        {/* Tab: Balance */}
        {activeTab === "balance" && (
          balance.length === 0 ? (
            <EmptyState icon={<Package size={32}/>} title="No stock in this location"/>
          ) : (
            <div className="card">
              <table className="w-full text-sm">
                <thead className="bg-[var(--surface)]">
                  <tr className="text-xs text-[var(--text3)] border-b border-[var(--border)]">
                    <th className="text-left px-4 py-3 font-medium">Material</th>
                    <th className="text-left px-4 py-3 font-medium hidden sm:table-cell">Batch</th>
                    <th className="text-right px-4 py-3 font-medium">ลัง</th>
                    <th className="text-right px-4 py-3 font-medium hidden md:table-cell">Partial</th>
                    <th className="text-right px-4 py-3 font-medium sm:table-cell">Aging</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {balance.map(b => (
                    <tr key={b.id} className="hover:bg-[var(--surface)]">
                      <td className="px-4 py-3 font-mono text-xs">
                        <div className="text-[var(--text1)]">{b.material_code}</div>
                        {matName.get(b.material_code ?? "") && (
                          <div className="text-[var(--text3)] text-[10px] font-sans truncate max-w-[160px]">{matName.get(b.material_code ?? "")}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-[var(--text2)] hidden sm:table-cell">{b.batch_no ?? "—"}</td>
                      <td className="px-4 py-3 text-right font-mono text-[var(--text1)]">{b.qty_carton}</td>
                      <td className="px-4 py-3 text-right font-mono text-[var(--text2)] hidden md:table-cell">{b.qty_partial}</td>
                      <td className="px-4 py-3 text-right sm:table-cell">
                        <AgingTag createdDate={b.created_date} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}

        {/* Tab: Rules */}
        {activeTab === "rules" && (
          <div className="space-y-3">
            <div className="flex flex-wrap justify-end gap-2">
              {/* <button className="btn btn-secondary" onClick={() => setCondOpen(true)}>
                <Filter size={14}/> Add Condition Rule
              </button> */}
              <button className="btn btn-primary" onClick={() => setRuleOpen(true)} disabled={availableRules.length === 0}>
                <Plus size={15}/> Assign Rule
              </button>
            </div>
            {rules.length === 0 ? (
              <EmptyState icon={<ShieldCheck size={32}/>} title="No rules assigned"
                subtitle="Location accepts any material. Assign rules to restrict access."/>
            ) : (
              <div className="space-y-2">
                {rules.map(r => (
                  <div key={r.rule_code} className="card2 p-4 flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <span className="font-mono text-sm text-[var(--text1)]">{r.rule_name}</span>
                        <SeverityBadge severity={r.severity}/>
                        <span className="badge bg-sky-500/15 text-sky-400 border-sky-500/25">{r.apply_on}</span>
                        <span className="text-xs text-[var(--text3)]">priority {r.priority}</span>
                      </div>
                      {(() => {
                        const src   = (r.params_schema ?? r.params) as Record<string, unknown> | null;
                        const human = src ? humanizeParams(src) : null;
                        return human ? (
                          <div className="text-xs text-[var(--text2)] mt-1.5 leading-relaxed">{human}</div>
                        ) : (
                          <div className="text-xs text-[var(--text3)] mt-0.5 font-mono">{r.rule_code}</div>
                        );
                      })()}
                    </div>
                    <button className="btn btn-ghost hover:text-rose-400 shrink-0"
                      onClick={() => removeRule.mutate({ locationCode: code, ruleCode: r.rule_code })}>
                      <Trash2 size={14}/>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab: Movements */}
        {activeTab === "movements" && (
          movements.length === 0 ? (
            <EmptyState icon={<ArrowLeftRight size={32}/>} title="No movements for this location"/>
          ) : (
            <div className="card">
              <table className="w-full text-sm">
                <thead className="bg-[var(--surface)]">
                  <tr className="text-xs text-[var(--text3)] border-b border-[var(--border)]">
                    <th className="text-left px-4 py-3 font-medium">Type</th>
                    <th className="text-left px-4 py-3 font-medium">Material</th>
                    <th className="text-right px-4 py-3 font-medium">Qty</th>
                    <th className="text-right px-4 py-3 font-medium hidden sm:table-cell">Status</th>
                    <th className="text-left px-4 py-3 font-medium hidden md:table-cell">From</th>
                    <th className="text-left px-4 py-3 font-medium hidden md:table-cell">To</th>
                    <th className="text-right px-4 py-3 font-medium hidden lg:table-cell">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {movements.map(m => (
                    <tr key={m.id} className="hover:bg-[var(--surface)] cursor-pointer"
                      onClick={() => router.push(`/movement/${encodeId(m.id)}`)}>
                      <td className="px-4 py-3"><MovementBadge type={m.movement_type}/></td>
                      <td className="px-4 py-3 font-mono text-xs">
                        <div className="text-[var(--text1)]">{m.material_code}</div>
                        {matName.get(m.material_code ?? "") && (
                          <div className="text-[var(--text3)] text-[10px] font-sans truncate max-w-[140px]">{matName.get(m.material_code ?? "")}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[var(--text1)]">{m.qty_carton}</td>
                      <td className="px-4 py-3 text-right hidden sm:table-cell text-xs text-[var(--text3)] ">{m.status ? "SUCCESS" : "FAILED"}</td>
                      <td className="px-4 py-3 font-mono text-xs text-[var(--text2)] hidden md:table-cell">{m.location_from ?? "—"}</td>
                      <td className="px-4 py-3 font-mono text-xs text-[var(--text2)] hidden md:table-cell">{m.location_to ?? "—"}</td>
                      <td className="px-4 py-3 text-right text-xs text-[var(--text3)] hidden lg:table-cell">{formatDateTime(m.created_date)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}

        {/* Tab: Validation Logs */}
        {activeTab === "logs" && (
          valLogs.length === 0 ? (
            <EmptyState icon={<ShieldCheck size={32}/>} title="No validation logs"/>
          ) : (
            <div className="card">
              <table className="w-full text-sm">
                <thead className="bg-[var(--surface)]">
                  <tr className="text-xs text-[var(--text3)] border-b border-[var(--border)]">
                    <th className="text-left px-4 py-3 font-medium">Rule</th>
                    <th className="text-left px-4 py-3 font-medium">Result</th>
                    <th className="text-left px-4 py-3 font-medium hidden sm:table-cell">Severity</th>
                    <th className="text-left px-4 py-3 font-medium hidden md:table-cell">Reason</th>
                    <th className="text-right px-4 py-3 font-medium hidden lg:table-cell">When</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {valLogs.map(log => (
                    <tr key={log.id} className="hover:bg-[var(--surface)] cursor-pointer"
                      onClick={() => log.movement_id && router.push(`/movement/${encodeId(log.movement_id)}`)}>
                      <td className="px-4 py-3 font-mono text-xs text-[var(--text1)]">{log.rule_code}</td>
                      <td className="px-4 py-3"><ValidationBadge status={log.result}/></td>
                      <td className="px-4 py-3 hidden sm:table-cell"><SeverityBadge severity={log.severity}/></td>
                      <td className="px-4 py-3 text-xs text-[var(--text2)] hidden md:table-cell max-w-xs truncate">{log.fail_reason ?? "—"}</td>
                      <td className="px-4 py-3 text-right text-xs text-[var(--text3)] hidden lg:table-cell">{formatDateTime(log.checked_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}
      </div>

      {/* Edit Location Modal */}
      <Modal open={editOpen} onClose={() => setEditOpen(false)} title={`Edit Location — ${code}`} size="md">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Type">
            <select className="inp" value={editForm.location_type_code}
              onChange={e => setEditForm(f => ({ ...f, location_type_code: e.target.value }))}>
              <option value="">— select —</option>
              {(types as { location_type_code: string; location_type_desc: string }[]).map(t => (
                <option key={t.location_type_code} value={t.location_type_code}>
                  {t.location_type_code} — {t.location_type_desc}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Zone">
            <select className="inp" value={editForm.location_zone_code}
              onChange={e => setEditForm(f => ({ ...f, location_zone_code: e.target.value }))}>
              <option value="">— select —</option>
              {(zones as { location_zone_code: string; location_zone_desc: string }[]).map(z => (
                <option key={z.location_zone_code} value={z.location_zone_code}>
                  {z.location_zone_code} — {z.location_zone_desc}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Plant">
            <input className="inp font-mono" placeholder="1000" value={editForm.plant}
              onChange={e => setEditForm(f => ({ ...f, plant: e.target.value }))}/>
          </Field>
          <Field label="SLoc">
            <input className="inp font-mono" placeholder="W100" value={editForm.sloc}
              onChange={e => setEditForm(f => ({ ...f, sloc: e.target.value }))}/>
          </Field>
          <Field label="Row">
            <input className="inp" placeholder="A" value={editForm.row}
              onChange={e => setEditForm(f => ({ ...f, row: e.target.value }))}/>
          </Field>
          <Field label="Column">
            <input className="inp" placeholder="01" value={editForm.column}
              onChange={e => setEditForm(f => ({ ...f, column: e.target.value }))}/>
          </Field>
          <Field label="Bin">
            <input className="inp" placeholder="01" value={editForm.bin}
              onChange={e => setEditForm(f => ({ ...f, bin: e.target.value }))}/>
          </Field>
          <Field label="Stack Layers" hint="จำนวนชั้นสูงสุด">
            <input className="inp" type="number" min={1} value={editForm.stack_layer}
              onChange={e => setEditForm(f => ({ ...f, stack_layer: +e.target.value }))}/>
          </Field>
          <div className="col-span-2">
            <Field label="Status">
              <select className="inp" value={editForm.status}
                onChange={e => setEditForm(f => ({ ...f, status: e.target.value as typeof editForm.status }))}>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
                <option value="Blocked">Blocked</option>
              </select>
            </Field>
          </div>
          <div className="col-span-2 flex gap-2 pt-1">
            <button className="btn btn-secondary flex-1" onClick={() => setEditOpen(false)}>Cancel</button>
            <button className="btn btn-primary flex-1" disabled={updateLocation.isPending} onClick={handleEdit}>
              {updateLocation.isPending ? "Saving…" : "Save Changes"}
            </button>
          </div>
        </div>
      </Modal>

      {/* Add Condition Rule Modal */}
      <Modal open={condOpen} onClose={() => setCondOpen(false)} title={`Add Condition Rule — ${code}`}>
        <div className="space-y-4">
          <Field label="ชื่อ Rule" required>
            <input className="inp" placeholder="เช่น ห้ามยาอันตราย" value={condForm.rule_name}
              onChange={e => setCondForm(f => ({ ...f, rule_name: e.target.value }))}/>
          </Field>

          <Field label="คำอธิบาย (optional)">
            <input className="inp" placeholder="อธิบายเงื่อนไขโดยย่อ" value={condForm.description}
              onChange={e => setCondForm(f => ({ ...f, description: e.target.value }))}/>
          </Field>

          {/* Condition Builder */}
          <div className="bg-[var(--surface)] border border-[var(--surface-hi)] rounded-lg p-4 space-y-3">
            <div className="text-xs text-[var(--text2)] font-medium">เงื่อนไข</div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Field">
                <select className="inp" value={condForm.field}
                  onChange={e => setCondForm(f => ({ ...f, field: e.target.value as ConditionField, values: [] }))}>
                  {CONDITION_FIELDS.map(cf => <option key={cf.value} value={cf.value}>{cf.label}</option>)}
                </select>
              </Field>
              <Field label="Operator">
                <select className="inp" value={condForm.op}
                  onChange={e => setCondForm(f => ({ ...f, op: e.target.value as ConditionOp }))}>
                  {CONDITION_OPS.map(co => <option key={co.value} value={co.value}>{co.label}</option>)}
                </select>
              </Field>
            </div>

            <Field label="Values" required>
              {condForm.field === "fda_category_code" ? (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  {FDA_CATEGORY_OPTIONS.map(dt => (
                    <label key={dt.value}
                      className={`flex items-center gap-2 px-3 py-2 rounded-lg border cursor-pointer transition-colors ${
                        condForm.values.includes(dt.value)
                          ? "border-[var(--brand-50)] bg-[var(--brand-10)] text-[var(--brand)]"
                          : "border-[var(--surface-hi)] text-[var(--text2)] hover:border-[var(--borderhi)]"
                      }`}>
                      <input type="checkbox" className="hidden"
                        checked={condForm.values.includes(dt.value)}
                        onChange={() => toggleCondValue(dt.value)}/>
                      <span className={`w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 ${
                        condForm.values.includes(dt.value) ? "bg-[var(--brand)] border-[var(--brand)]" : "border-[var(--text3)]"
                      }`}>
                        {condForm.values.includes(dt.value) && (
                          <svg className="w-2 h-2 text-[var(--text1)]" fill="none" viewBox="0 0 8 8">
                            <path d="M1 4l2 2 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                          </svg>
                        )}
                      </span>
                      <span className="text-xs">{dt.label}</span>
                    </label>
                  ))}
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex gap-2">
                    <input className="inp flex-1" placeholder="พิมพ์ค่า แล้วกด Enter"
                      value={condForm.tagInput}
                      onChange={e => setCondForm(f => ({ ...f, tagInput: e.target.value }))}
                      onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addCondTag(); }}}/>
                    <button className="btn btn-secondary" onClick={addCondTag}>Add</button>
                  </div>
                  {condForm.values.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {condForm.values.map(v => (
                        <span key={v} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--brand-15)] text-[var(--brand)] text-xs border border-[var(--brand-25)]">
                          {v}
                          <button onClick={() => setCondForm(f => ({ ...f, values: f.values.filter(x => x !== v) }))}
                            className="hover:text-rose-400">×</button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </Field>
          </div>

          {/* Severity / Apply On / Priority */}
          <div className="grid grid-cols-3 gap-3">
            <Field label="Severity">
              <select className="inp" value={condForm.severity}
                onChange={e => setCondForm(f => ({ ...f, severity: e.target.value as "BLOCK"|"WARN" }))}>
                <option value="BLOCK">BLOCK</option>
                <option value="WARN">WARN</option>
              </select>
            </Field>
            <Field label="Apply On">
              <select className="inp" value={condForm.apply_on}
                onChange={e => setCondForm(f => ({ ...f, apply_on: e.target.value as "PUT"|"PICK"|"ALL" }))}>
                <option value="ALL">ALL</option>
                <option value="PUT">PUT only</option>
                <option value="PICK">PICK only</option>
              </select>
            </Field>
            <Field label="Priority">
              <input className="inp" type="number" min={1} value={condForm.priority}
                onChange={e => setCondForm(f => ({ ...f, priority: +e.target.value }))}/>
            </Field>
          </div>

          <div className="flex gap-2 pt-1">
            <button className="btn btn-secondary flex-1" onClick={() => setCondOpen(false)}>Cancel</button>
            <button className="btn btn-primary flex-1"
              disabled={createCond.isPending || !condForm.rule_name.trim() || condForm.values.length === 0}
              onClick={handleCreateCond}>
              {createCond.isPending ? "Saving…" : "Add Rule"}
            </button>
          </div>
        </div>
      </Modal>

      {/* Assign Rule Modal */}
      <Modal open={ruleOpen} onClose={() => setRuleOpen(false)} title="Assign Validation Rule">
        <div className="space-y-4">
          <Field label="Rule" required>
            <select className="inp" value={ruleForm.rule_code} onChange={e => {
              const code = e.target.value;
              const def = allRules.find(r => r.rule_code === code);
              // Auto-populate params for COND_* rules from their params_schema
              const autoParams = code.startsWith("COND_") && def?.params_schema
                ? JSON.stringify(def.params_schema, null, 2)
                : "{}";
              setRuleForm(f => ({ ...f, rule_code: code, params: autoParams }));
            }}>
              <option value="">— select rule —</option>
              {availableRules.map(r => (
                <option key={r.rule_code} value={r.rule_code}>{r.rule_code} — {r.rule_name}</option>
              ))}
            </select>
          </Field>

          {ruleForm.rule_code && (
            <div className="text-xs text-[var(--text3)] bg-[var(--surface)] rounded-lg px-3 py-2">
              {allRules.find(r => r.rule_code === ruleForm.rule_code)?.description}
            </div>
          )}

          {/* <div className="grid grid-cols-3 gap-3"> */}
          <div className="grid grid-cols-2 gap-2">
            <Field label="Severity">
              <select className="inp" value={ruleForm.severity} onChange={e => setRuleForm(f => ({ ...f, severity: e.target.value as "BLOCK"|"WARN" }))}>
                <option value="BLOCK">BLOCK</option>
                <option value="WARN">WARN</option>
              </select>
            </Field>
            <Field label="Apply On">
              <select className="inp" value={ruleForm.apply_on} onChange={e => setRuleForm(f => ({ ...f, apply_on: e.target.value as "PUT"|"PICK"|"ALL" }))}>
                <option value="ALL">ALL</option>
                <option value="PUT">PUT only</option>
                <option value="PICK">PICK only</option>
              </select>
            </Field>
            {/* <Field label="Priority">
              <input className="inp" type="number" min={1} value={ruleForm.priority} onChange={e => setRuleForm(f => ({ ...f, priority: +e.target.value }))}/>
            </Field> */}
          </div>

          {/* <Field label="Params (JSON)" hint='เช่น {"allowed_drug_types":["DANGER","CONTROLLED"]} หรือ {"min_days":90}'>
            <textarea className="inp font-mono text-xs resize-none" rows={3} value={ruleForm.params}
              onChange={e => setRuleForm(f => ({ ...f, params: e.target.value }))}/>
          </Field> */}

          <div className="flex gap-2 pt-1">
            <button className="btn btn-secondary flex-1" onClick={() => setRuleOpen(false)}>Cancel</button>
            <button className="btn btn-primary flex-1" disabled={assignRule.isPending || !ruleForm.rule_code} onClick={handleAssign}>
              {assignRule.isPending ? "Assigning…" : "Assign Rule"}
            </button>
          </div>
        </div>
      </Modal>
    </AppLayout>
  );
}
