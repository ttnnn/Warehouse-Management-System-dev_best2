"use client";
import { useState } from "react";
import { Settings, Plus, Filter, ToggleLeft, ToggleRight, Trash2, ChevronDown, ChevronUp, Pencil, X } from "lucide-react";
import { EmptyState, LoadingSkeleton, Modal, Field } from "@/components/ui";
import {
  useAllValidationRules, useCreateCustomRule, useToggleValidationRule, useUpdateCustomRule, useDeleteCustomRule,
  useFdaCategoryList,
  useDistinctBrands, useDistinctBrandCodes,
  useDistinctMaterialGroups, useDistinctMaterialGroupDescs, useDistinctMaterialGatherPacks,
  useDistinctCombineBrands,
} from "@/hooks/useWMS";
import type { ConditionField, ConditionOp, ConditionItem, ConditionGroup, ConditionNode, CreateCustomRulePayload, ValidationRule } from "@/types";
import { CONDITION_FIELDS, CONDITION_OPS } from "@/types";
import { humanizeParams } from "@/lib/conditionSummary";

// ─── Helpers ──────────────────────────────────────────────

function ruleConditionSummary(params: Record<string, unknown> | null): string {
  return humanizeParams(params) ?? "";
}

// ─── Draft types (UI-only, carry tagInput) ────────────────

interface ItemDraft {
  type:       "item";
  field:      ConditionField;
  op:         ConditionOp;
  values:     string[];
  tagInput:   string;
  connector?: "AND" | "OR"; // connector before this node in parent group
}

interface GroupDraft {
  type:       "group";
  logic:      "AND" | "OR";
  items:      NodeDraft[];
  connector?: "AND" | "OR"; // connector before this group in parent group
}

type NodeDraft = ItemDraft | GroupDraft;

function blankItem(): ItemDraft {
  return { type: "item", field: "fda_category_code", op: "in", values: [], tagInput: "" };
}
function blankGroup(): GroupDraft {
  return { type: "group", logic: "AND", items: [blankItem()] };
}

interface FormState {
  rule_name:   string;
  description: string;
  root:        GroupDraft;
}

const BLANK: FormState = { rule_name: "", description: "", root: blankGroup() };

// ─── Convert to/from saved format ────────────────────────

function draftToNode(n: NodeDraft): ConditionNode {
  if (n.type === "item") {
    const node: ConditionNode = { type: "condition", field: n.field, op: n.op, values: n.values };
    if (n.connector) (node as ConditionItem).connector = n.connector;
    return node;
  }
  const node: ConditionNode = { type: "group", logic: n.logic, items: n.items.map(draftToNode) };
  if (n.connector) (node as ConditionGroup).connector = n.connector;
  return node;
}

function nodeToDraft(n: ConditionNode | Record<string, unknown>): NodeDraft {
  const node = n as Record<string, unknown>;
  if (node.type === "condition") {
    return { type: "item", field: node.field as ConditionField, op: node.op as ConditionOp, values: (node.values as string[]) ?? [], tagInput: "", connector: node.connector as "AND" | "OR" | undefined };
  }
  if (node.type === "group") {
    return { type: "group", logic: (node.logic as "AND" | "OR") ?? "AND", items: ((node.items as ConditionNode[]) ?? []).map(nodeToDraft), connector: node.connector as "AND" | "OR" | undefined };
  }
  // legacy flat array format
  if (Array.isArray(node.conditions)) {
    const items: NodeDraft[] = (node.conditions as Array<Record<string, unknown>>).map((c, i) => ({
      type: "item" as const, field: c.field as ConditionField, op: (c.op as ConditionOp) ?? "in", values: (c.values as string[]) ?? [], tagInput: "",
      connector: i > 0 ? ((c.logic as "AND" | "OR") ?? "AND") : undefined,
    }));
    return { type: "group", logic: "AND", items };
  }
  // legacy single flat
  if (node.field) {
    return { type: "group", logic: "AND", items: [{ type: "item", field: node.field as ConditionField, op: (node.op as ConditionOp) ?? "in", values: (node.values as string[]) ?? [], tagInput: "" }] };
  }
  return blankGroup();
}

// ─── Option map ───────────────────────────────────────────

type OptionMap = Partial<Record<ConditionField, Array<{ value: string; label: string }>>>;

function useOptionMap(): OptionMap {
  const { data: fdaCategories = [] }              = useFdaCategoryList();
  const { data: distinctBrands = [] }             = useDistinctBrands();
  const { data: distinctBrandCodes = [] }         = useDistinctBrandCodes();
  const { data: distinctMaterialGroups = [] }     = useDistinctMaterialGroups();
  const { data: distinctMaterialGroupDescs = [] } = useDistinctMaterialGroupDescs();
  const { data: distinctMaterialGatherPacks = [] }= useDistinctMaterialGatherPacks();
  const { data: distinctCombineBrands = [] }      = useDistinctCombineBrands();
  return {
    fda_category_code:    fdaCategories.map(f => ({ value: f.fda_category_code, label: `${f.fda_category_code}${f.fda_category_desc ? ` — ${f.fda_category_desc}` : ""}` })),
    brand:                distinctBrands.map(b => ({ value: b.brand, label: b.brand })),
    brand_code:           distinctBrandCodes.map(b => ({ value: b.brand_code, label: b.brand_code })),
    material_group:       distinctMaterialGroups.map(g => ({ value: g.material_group, label: g.material_group })),
    material_group_desc:  distinctMaterialGroupDescs.map(g => ({ value: g.material_group_desc, label: g.material_group_desc })),
    material_gather_pack: distinctMaterialGatherPacks.map(g => ({ value: g.material_gather_pack, label: g.material_gather_pack })),
    combine_brand:        distinctCombineBrands.map(c => ({ value: c.combine_brand, label: c.combine_brand })),
  };
}

// ─── Item row editor ──────────────────────────────────────

function ItemEditor({ item, onChange, onRemove, optionMap }: {
  item:      ItemDraft;
  onChange:  (updated: ItemDraft) => void;
  onRemove:  () => void;
  optionMap: OptionMap;
}) {
  const set = (patch: Partial<ItemDraft>) => onChange({ ...item, ...patch });
  const optionList = optionMap[item.field] ?? [];

  const addTag = () => {
    const t = item.tagInput.trim();
    if (t && !item.values.includes(t)) set({ values: [...item.values, t], tagInput: "" });
    else set({ tagInput: "" });
  };

  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] overflow-hidden">
      {/* Row 1: field | op | picker | × */}
      <div className="flex items-center gap-1.5 px-2 py-1.5">
        <select
          className="bg-transparent text-sm text-[var(--text1)] outline-none cursor-pointer flex-[2] min-w-0"
          value={item.field}
          onChange={e => set({ field: e.target.value as ConditionField, values: [], tagInput: "" })}
        >
          {CONDITION_FIELDS.map(cf => <option key={cf.value} value={cf.value}>{cf.label}</option>)}
        </select>

        <select
          className="bg-transparent text-xs text-[var(--brand)] font-semibold outline-none cursor-pointer shrink-0"
          value={item.op}
          onChange={e => set({ op: e.target.value as ConditionOp })}
        >
          {CONDITION_OPS.map(co => <option key={co.value} value={co.value}>{co.label}</option>)}
        </select>

        {optionList.length > 0 && (
          <div className="flex items-center gap-1 shrink-0">
            <select
              className="bg-transparent text-xs text-[var(--text3)] outline-none cursor-pointer"
              value={item.tagInput}
              onChange={e => set({ tagInput: e.target.value })}
            >
              <option value="">+ เลือก…</option>
              {optionList.filter(o => !item.values.includes(o.value)).map(o =>
                <option key={o.value} value={o.value}>{o.label}</option>
              )}
            </select>
            {item.tagInput && (
              <button onClick={addTag} className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--brand-20)] text-[var(--brand)] border border-[var(--brand-30)] hover:bg-[var(--brand-30)]">
                Add
              </button>
            )}
          </div>
        )}

        <button onClick={onRemove} className="text-[var(--text3)] hover:text-rose-400 shrink-0 p-0.5 ml-auto">
          <X size={13} />
        </button>
      </div>

      {/* Row 2: tags */}
      {item.values.length > 0 && (
        <div className="flex flex-wrap gap-1.5 px-2 pb-1.5 pt-0.5 border-t border-[var(--border)]">
          {item.values.map(v => (
            <span key={v} className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-[var(--brand-15)] text-[var(--brand)] text-[11px] border border-[var(--brand-25)]">
              {v}
              <button onClick={() => set({ values: item.values.filter(x => x !== v) })} className="hover:text-rose-400 leading-none">×</button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Group editor (recursive) ─────────────────────────────

function GroupEditor({ group, onChange, onRemove, depth = 0, optionMap }: {
  group:     GroupDraft;
  onChange:  (updated: GroupDraft) => void;
  onRemove?: () => void;
  depth?:    number;
  optionMap: OptionMap;
}) {
  const set = (patch: Partial<GroupDraft>) => onChange({ ...group, ...patch });

  const updateItem = (idx: number, updated: NodeDraft) =>
    set({ items: group.items.map((it, i) => i === idx ? updated : it) });
  const removeItem = (idx: number) =>
    set({ items: group.items.filter((_, i) => i !== idx) });
  const addItem = () =>
    set({ items: [...group.items, { ...blankItem(), connector: "AND" }] });
  const addGroup = () =>
    set({ items: [...group.items, { ...blankGroup(), connector: "AND" }] });
  const toggleConnector = (idx: number) => {
    const cur = group.items[idx].connector ?? group.logic;
    set({ items: group.items.map((it, i) => i === idx ? { ...it, connector: cur === "AND" ? "OR" : "AND" } : it) });
  };

  const borderColor = depth === 0 ? "border-[var(--brand-30)]" : depth === 1 ? "border-amber-500/40" : "border-emerald-500/40";
  const headerBg    = depth === 0 ? "bg-[var(--brand-5)]"      : depth === 1 ? "bg-amber-500/5"      : "bg-emerald-500/5";

  return (
    <div className={`rounded-xl border-2 ${borderColor} overflow-hidden`}>
      {/* Group header */}
      <div className={`flex items-center justify-between px-3 py-1.5 ${headerBg}`}>
        <span className="text-[10px] text-[var(--text3)] font-semibold uppercase">กลุ่ม ( )</span>
        {onRemove && (
          <button onClick={onRemove} className="text-[var(--text3)] hover:text-rose-400 p-0.5">
            <X size={13} />
          </button>
        )}
      </div>

      {/* Items */}
      <div className="p-2 space-y-1">
        {group.items.map((node, idx) => (
          <div key={idx}>
            {idx > 0 && (
              <div className="flex items-center gap-1.5 py-0.5">
                <div className="flex-1 h-px bg-[var(--border)]" />
                <button
                  onClick={() => toggleConnector(idx)}
                  title="คลิกเพื่อเปลี่ยน AND/OR"
                  className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded border transition-colors cursor-pointer ${
                    (node.connector ?? group.logic) === "AND"
                      ? "text-[var(--brand)] border-[var(--brand-30)] bg-[var(--brand-10)] hover:bg-[var(--brand-20)]"
                      : "text-amber-500 border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20"
                  }`}
                >{node.connector ?? group.logic}</button>
                <div className="flex-1 h-px bg-[var(--border)]" />
              </div>
            )}
            {node.type === "item" ? (
              <ItemEditor
                item={node}
                onChange={updated => updateItem(idx, updated)}
                onRemove={() => removeItem(idx)}
                optionMap={optionMap}
              />
            ) : (
              <GroupEditor
                group={node}
                onChange={updated => updateItem(idx, updated)}
                onRemove={() => removeItem(idx)}
                depth={depth + 1}
                optionMap={optionMap}
              />
            )}
          </div>
        ))}

        {/* Add buttons */}
        <div className="flex gap-1.5 pt-1">
          <button className="btn btn-secondary flex-1 text-xs gap-1 py-1" onClick={addItem}>
            <Plus size={11} /> เพิ่มเงื่อนไข
          </button>
          <button className="btn btn-secondary flex-1 text-xs gap-1 py-1" onClick={addGroup}>
            <Plus size={11} /> เพิ่มกลุ่ม ( )
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Interactive summary ──────────────────────────────────
// Renders tree inline as editable chips — field/op/values แก้ได้เลย

function SummaryItem({ item, onChange, optionMap }: {
  item:      ItemDraft;
  onChange:  (updated: ItemDraft) => void;
  optionMap: OptionMap;
}) {
  const set = (patch: Partial<ItemDraft>) => onChange({ ...item, ...patch });
  const optionList = optionMap[item.field] ?? [];
  const addTag = () => {
    const t = item.tagInput.trim();
    if (t && !item.values.includes(t)) set({ values: [...item.values, t], tagInput: "" });
    else set({ tagInput: "" });
  };

  return (
    <span className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-1">
      {/* field */}
      <select
        className="bg-transparent text-xs text-[var(--text1)] font-medium outline-none cursor-pointer"
        value={item.field}
        onChange={e => set({ field: e.target.value as ConditionField, values: [], tagInput: "" })}
      >
        {CONDITION_FIELDS.map(cf => <option key={cf.value} value={cf.value}>{cf.label}</option>)}
      </select>
      {/* op */}
      <select
        className="bg-transparent text-xs text-[var(--brand)] font-semibold outline-none cursor-pointer"
        value={item.op}
        onChange={e => set({ op: e.target.value as ConditionOp })}
      >
        {CONDITION_OPS.map(co => <option key={co.value} value={co.value}>{co.label}</option>)}
      </select>
      {/* value tags */}
      {item.values.map(v => (
        <span key={v} className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-[var(--brand-15)] text-[var(--brand)] text-[10px] border border-[var(--brand-25)]">
          {v}
          <button onClick={() => set({ values: item.values.filter(x => x !== v) })} className="hover:text-rose-400 leading-none">×</button>
        </span>
      ))}
      {/* inline picker */}
      {optionList.length > 0 && (
        <>
          <select
            className="bg-transparent text-[10px] text-[var(--text3)] outline-none cursor-pointer"
            value={item.tagInput}
            onChange={e => set({ tagInput: e.target.value })}
          >
            <option value="">+…</option>
            {optionList.filter(o => !item.values.includes(o.value)).map(o =>
              <option key={o.value} value={o.value}>{o.label}</option>
            )}
          </select>
          {item.tagInput && (
            <button onClick={addTag} className="text-[9px] px-1 py-0.5 rounded bg-[var(--brand-20)] text-[var(--brand)] border border-[var(--brand-30)]">Add</button>
          )}
        </>
      )}
    </span>
  );
}

function SummaryGroup({ group, onChange, depth = 0, optionMap }: {
  group:     GroupDraft;
  onChange:  (updated: GroupDraft) => void;
  depth?:    number;
  optionMap: OptionMap;
}) {
  const set = (patch: Partial<GroupDraft>) => onChange({ ...group, ...patch });
  const updateItem = (idx: number, n: NodeDraft) =>
    set({ items: group.items.map((it, i) => i === idx ? n : it) });
  const toggleConnector = (idx: number) => {
    const cur = group.items[idx].connector ?? group.logic;
    set({ items: group.items.map((it, i) => i === idx ? { ...it, connector: cur === "AND" ? "OR" : "AND" } : it) });
  };

  const isRoot = depth === 0;

  return (
    <span className={`inline-flex flex-wrap items-center gap-1 ${!isRoot ? "rounded-xl border-2 border-dashed border-[var(--border)] px-2 py-1" : ""}`}>
      {!isRoot && <span className="text-[var(--text3)] text-xs">(</span>}
      {group.items.map((node, idx) => (
        <span key={idx} className="inline-flex flex-wrap items-center gap-1">
          {idx > 0 && (() => {
            const connector = node.connector ?? group.logic;
            return (
              <button
                onClick={() => toggleConnector(idx)}
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded border transition-colors cursor-pointer ${
                  connector === "AND"
                    ? "text-[var(--brand)] border-[var(--brand-30)] bg-[var(--brand-10)] hover:bg-[var(--brand-20)]"
                    : "text-amber-500 border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20"
                }`}
                title="คลิกเพื่อเปลี่ยน AND/OR"
              >
                {connector}
              </button>
            );
          })()}
          {node.type === "item" ? (
            <SummaryItem
              item={node}
              onChange={updated => updateItem(idx, updated)}
              optionMap={optionMap}
            />
          ) : (
            <SummaryGroup
              group={node}
              onChange={updated => updateItem(idx, updated)}
              depth={depth + 1}
              optionMap={optionMap}
            />
          )}
        </span>
      ))}
      {!isRoot && <span className="text-[var(--text3)] text-xs">)</span>}
    </span>
  );
}

function InteractiveSummary({ root, onChange, optionMap }: {
  root:      GroupDraft;
  onChange:  (updated: GroupDraft) => void;
  optionMap: OptionMap;
}) {
  const hasContent = root.items.some(n => n.type === "item" ? n.values.length > 0 : true);
  if (!hasContent) return null;
  return (
    <div className="rounded-lg border border-[var(--brand-25)] bg-[var(--brand-5)] px-3 py-2.5">
      <div className="text-[10px] text-[var(--text3)] uppercase tracking-wider font-bold mb-2">
        สรุปเงื่อนไข <span className="normal-case font-normal">(แก้ไขได้)</span>
      </div>
      <div className="flex flex-wrap gap-1 leading-loose">
        <SummaryGroup group={root} onChange={onChange} depth={0} optionMap={optionMap} />
      </div>
    </div>
  );
}

// ─── Shared form fields ───────────────────────────────────

function RuleFormFields({ form, setForm }: {
  form:    FormState;
  setForm: (fn: (f: FormState) => FormState) => void;
}) {
  const optionMap = useOptionMap();
  return (
    <>
      <Field label="ชื่อ Rule" required>
        <input className="inp" placeholder="เช่น ห้ามยาอันตราย" value={form.rule_name}
          onChange={e => setForm(f => ({ ...f, rule_name: e.target.value }))} />
      </Field>
      <Field label="คำอธิบาย (optional)">
        <input className="inp" placeholder="อธิบายเงื่อนไขโดยย่อ" value={form.description}
          onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
      </Field>
      <GroupEditor
        group={form.root}
        onChange={root => setForm(f => ({ ...f, root }))}
        depth={0}
        optionMap={optionMap}
      />
      <InteractiveSummary root={form.root} onChange={root => setForm(f => ({ ...f, root }))} optionMap={optionMap} />
    </>
  );
}

// ─── Validation ───────────────────────────────────────────

function isGroupValid(group: GroupDraft): boolean {
  if (group.items.length === 0) return false;
  return group.items.every(n => {
    if (n.type === "item") return n.values.length > 0;
    return isGroupValid(n);
  });
}

// ─── Create modal ─────────────────────────────────────────

function CreateRuleModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const create = useCreateCustomRule();
  const [form, setForm] = useState<FormState>(BLANK);

  const valid = form.rule_name.trim() && isGroupValid(form.root);

  const handleSubmit = async () => {
    if (!valid) return;
    const payload: CreateCustomRulePayload = {
      rule_name:   form.rule_name.trim(),
      description: form.description.trim() || undefined,
      root:        draftToNode(form.root) as ConditionGroup,
    };
    const { error } = await create.mutateAsync(payload);
    if (!error) { onClose(); setForm(BLANK); }
  };

  return (
    <Modal open={open} onClose={onClose} title="สร้าง Condition Rule ใหม่" size="lg">
      <div className="space-y-4">
        <RuleFormFields form={form} setForm={setForm} />
        <div className="flex gap-2 pt-1">
          <button className="btn btn-secondary flex-1" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary flex-1" disabled={create.isPending || !valid} onClick={handleSubmit}>
            {create.isPending ? "Saving…" : "Create Rule"}
          </button>
        </div>
      </div>
    </Modal>
  );
}

// ─── Edit modal ───────────────────────────────────────────

function EditRuleModal({ rule, onClose }: { rule: ValidationRule; onClose: () => void }) {
  const update = useUpdateCustomRule();
  const params = rule.params_schema as Record<string, unknown> | null;

  const [form, setForm] = useState<FormState>({
    rule_name:   rule.rule_name,
    description: rule.description ?? "",
    root:        nodeToDraft(params ?? {}) as GroupDraft,
  });

  const valid = form.rule_name.trim() && isGroupValid(form.root);

  const handleSubmit = async () => {
    if (!valid) return;
    const { error } = await update.mutateAsync({
      ruleCode:    rule.rule_code,
      rule_name:   form.rule_name.trim(),
      description: form.description.trim() || undefined,
      root:        draftToNode(form.root) as ConditionGroup,
    });
    if (!error) onClose();
  };

  return (
    <Modal open onClose={onClose} title={`แก้ไข Rule: ${rule.rule_code}`} size="lg">
      <div className="space-y-4">
        <RuleFormFields form={form} setForm={setForm} />
        <div className="flex gap-2 pt-1">
          <button className="btn btn-secondary flex-1" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary flex-1" disabled={update.isPending || !valid} onClick={handleSubmit}>
            {update.isPending ? "Saving…" : "Save Changes"}
          </button>
        </div>
      </div>
    </Modal>
  );
}

// ─── Tab ──────────────────────────────────────────────────

export function TabRules() {
  const { data: allRules = [], isLoading } = useAllValidationRules();
  const toggle = useToggleValidationRule();
  const deleteRule = useDeleteCustomRule();
  const [expanded, setExpanded]         = useState<string | null>(null);
  const [expandedJson, setExpandedJson] = useState<string | null>(null);
  const [createOpen, setCreateOpen]     = useState(false);
  const [editingRule, setEditingRule]   = useState<ValidationRule | null>(null);

  const customRules  = allRules.filter(r => r.rule_code.startsWith("COND_"));
  const builtinRules = allRules.filter(r => !r.rule_code.startsWith("COND_"));

  return (
    <div className="space-y-8">
      {/* Custom Condition Rules */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Filter size={16} className="text-[var(--brand)]" />
            <h2 className="font-semibold text-[var(--text1)]">Custom Condition Rules</h2>
          </div>
          <button className="btn btn-primary" onClick={() => setCreateOpen(true)}>
            <Plus size={14} /> Create Rule
          </button>
        </div>

        {isLoading ? <LoadingSkeleton rows={3} /> : customRules.length === 0 ? (
          <EmptyState icon={<Filter size={32} />} title="ยังไม่มี Custom Rule" subtitle="กด Create Rule เพื่อสร้างเงื่อนไขใหม่" />
        ) : (
          <div className="space-y-2">
            {customRules.map(rule => {
              const summary = ruleConditionSummary(rule.params_schema as Record<string, unknown> | null);
              return (
                <div key={rule.rule_code} className={`card overflow-hidden ${!rule.is_active ? "opacity-50" : ""}`}>
                  <div className="px-4 py-3 flex items-center justify-between gap-3">
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs text-[var(--text3)]">{rule.rule_code}</span>
                        <span className="text-sm text-[var(--text1)] font-medium">{rule.rule_name}</span>
                        <span className={`badge border text-xs ${rule.is_active ? "bg-[var(--brand-15)] text-[var(--brand)] border-[var(--brand-25)]" : "bg-slate-500/15 text-slate-400 border-slate-500/25"}`}>
                          {rule.is_active ? "active" : "inactive"}
                        </span>
                      </div>
                      {summary && (
                        <div>
                          <p className="text-xs text-[var(--text2)] break-words leading-relaxed">{summary}</p>
                          <button
                            className="text-[10px] text-[var(--text3)] hover:text-[var(--brand)] mt-1 transition-colors"
                            onClick={e => { e.stopPropagation(); setExpandedJson(expandedJson === rule.rule_code ? null : rule.rule_code); }}>
                            {expandedJson === rule.rule_code ? "▲ ซ่อน JSON" : "▼ ดู JSON"}
                          </button>
                          {expandedJson === rule.rule_code && rule.params_schema && (
                            <pre className="mt-1.5 text-[10px] font-mono bg-[var(--surface)] rounded px-3 py-2 text-[var(--text2)] overflow-x-auto border border-[var(--border)]">
                              {JSON.stringify(rule.params_schema, null, 2)}
                            </pre>
                          )}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button className="btn btn-ghost" title="แก้ไข" onClick={() => setEditingRule(rule)}>
                        <Pencil size={14} className="text-[var(--text3)]" />
                      </button>
                      <button className="btn btn-ghost" onClick={() => toggle.mutate({ ruleCode: rule.rule_code, isActive: !rule.is_active })}>
                        {rule.is_active ? <ToggleRight size={18} className="text-[var(--brand)]" /> : <ToggleLeft size={18} />}
                      </button>
                      <button className="btn btn-ghost hover:text-rose-400" onClick={() => {
                        if (confirm(`ลบ rule "${rule.rule_name}" ออกจากระบบ?\nจะถูกลบออกจาก location ทั้งหมดด้วย`))
                          deleteRule.mutate(rule.rule_code);
                      }}>
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Built-in Rule Registry */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Settings size={16} className="text-[var(--text3)]" />
            <h2 className="font-semibold text-[var(--text1)]">Built-in Rule Registry</h2>
          </div>
          <div className="text-xs text-[var(--text3)]">{builtinRules.length} rules</div>
        </div>

        {isLoading ? <LoadingSkeleton rows={4} /> : builtinRules.length === 0 ? (
          <EmptyState icon={<Settings size={32} />} title="No built-in rules" subtitle="Run the schema SQL to seed built-in rules" />
        ) : (
          <div className="space-y-2">
            {builtinRules.map(rule => (
              <div key={rule.rule_code} className="card overflow-hidden">
                <button className="w-full flex items-center justify-between px-4 py-3 hover:bg-[var(--surface)] transition-colors"
                  onClick={() => setExpanded(expanded === rule.rule_code ? null : rule.rule_code)}>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-sm text-[var(--brand)]">{rule.rule_code}</span>
                    <span className="text-sm text-[var(--text1)]">{rule.rule_name}</span>
                    <span className={`badge border text-xs ${rule.is_active ? "bg-[var(--brand-15)] text-[var(--brand)] border-[var(--brand-25)]" : "bg-slate-500/15 text-slate-400 border-slate-500/25"}`}>
                      {rule.is_active ? "active" : "inactive"}
                    </span>
                  </div>
                  {expanded === rule.rule_code ? <ChevronUp size={15} className="text-[var(--text3)]" /> : <ChevronDown size={15} className="text-[var(--text3)]" />}
                </button>
                {expanded === rule.rule_code && (
                  <div className="px-4 pb-4 border-t border-[var(--border)] pt-3 space-y-2">
                    {rule.description && <p className="text-sm text-[var(--text3)]">{rule.description}</p>}
                    {rule.params_schema && (
                      <pre className="text-xs font-mono bg-[var(--surface)] rounded-lg px-3 py-2 text-[var(--text2)] overflow-x-auto">
                        {JSON.stringify(rule.params_schema, null, 2)}
                      </pre>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <CreateRuleModal open={createOpen} onClose={() => setCreateOpen(false)} />
      {editingRule && <EditRuleModal rule={editingRule} onClose={() => setEditingRule(null)} />}
    </div>
  );
}
