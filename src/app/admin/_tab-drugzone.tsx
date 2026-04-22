"use client";
import { useState } from "react";
import { Plus, Trash2, ShieldAlert } from "lucide-react";
import { LoadingSkeleton, EmptyState } from "@/components/ui";
import {
  useDrugZonePolicies, useFdaCategoryList, useLocationZones,
  useAddDrugZonePolicy, useRemoveDrugZonePolicy,
} from "@/hooks/useWMS";
import type { LocationZone } from "@/types";
import type { DrugZonePolicy } from "@/lib/api";

const BLANK = { fda_category_code: "", fda_category_desc: "", allowed_zone_code: "", severity: "BLOCK" as "BLOCK" | "WARN" };

export function TabDrugZone() {
  const { data: policies = [], isLoading } = useDrugZonePolicies();
  const { data: fdaList  = [] }            = useFdaCategoryList();
  const { data: zones    = [] }            = useLocationZones();
  const add    = useAddDrugZonePolicy();
  const remove = useRemoveDrugZonePolicy();

  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm]       = useState(BLANK);

  const handleFdaChange = (code: string) => {
    const found = (fdaList as Array<{ fda_category_code: string; fda_category_desc: string | null }>).find(f => f.fda_category_code === code);
    setForm(f => ({ ...f, fda_category_code: code, fda_category_desc: found?.fda_category_desc ?? "" }));
  };

  const handleAdd = async () => {
    if (!form.fda_category_code || !form.allowed_zone_code) return;
    const { error } = await add.mutateAsync({
      fda_category_code: form.fda_category_code,
      fda_category_desc: form.fda_category_desc || null,
      allowed_zone_code: form.allowed_zone_code,
      severity:          form.severity,
    });
    if (!error) { setShowAdd(false); setForm(BLANK); }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-semibold text-[var(--text1)]">Drug Zone Policy</h2>
          <p className="text-xs text-[var(--text3)] mt-0.5">กำหนดว่า FDA category ไหนต้องอยู่ใน Zone ไหน</p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowAdd(v => !v)}>
          <Plus size={14} /> Add Policy
        </button>
      </div>

      {/* Add form */}
      {showAdd && (
        <div className="card p-4 space-y-4 border-[var(--brand-30)]">
          <div className="text-sm font-semibold text-[var(--brand)]">เพิ่ม Zone Policy ใหม่</div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* FDA Category */}
            <div>
              <label className="label">
                FDA Category <span className="text-[var(--fail)]">*</span>
              </label>
              <select className="inp" value={form.fda_category_code} onChange={e => handleFdaChange(e.target.value)}>
                <option value="">— เลือก FDA Category —</option>
                {(fdaList as Array<{ fda_category_code: string; fda_category_desc: string | null }>).map(f => (
                  <option key={f.fda_category_code} value={f.fda_category_code}>
                    {f.fda_category_code} — {f.fda_category_desc ?? ""}
                  </option>
                ))}
              </select>
              {form.fda_category_desc && (
                <p className="text-xs text-[var(--text3)] mt-1">{form.fda_category_desc}</p>
              )}
            </div>

            {/* Allowed Zone */}
            <div>
              <label className="label">
                Allowed Zone <span className="text-[var(--fail)]">*</span>
              </label>
              <select className="inp" value={form.allowed_zone_code} onChange={e => setForm(f => ({ ...f, allowed_zone_code: e.target.value }))}>
                <option value="">— เลือก Zone —</option>
                {(zones as LocationZone[]).map(z => (
                  <option key={z.location_zone_code} value={z.location_zone_code}>
                    {z.location_zone_code} — {z.location_zone_desc ?? ""}
                  </option>
                ))}
              </select>
            </div>

            {/* Severity */}
            <div>
              <label className="label">Severity</label>
              <select className="inp" value={form.severity} onChange={e => setForm(f => ({ ...f, severity: e.target.value as "BLOCK" | "WARN" }))}>
                <option value="BLOCK">BLOCK — ห้ามผ่าน</option>
                <option value="WARN">WARN — เตือนเท่านั้น</option>
              </select>
            </div>
          </div>

          {/* Preview */}
          {form.fda_category_code && form.allowed_zone_code && (
            <div className="text-xs font-mono bg-[var(--brand-5)] border border-[var(--brand-20)] rounded px-3 py-2 text-[var(--brand)]">
              [{form.severity}] {form.fda_category_code} ({form.fda_category_desc}) → ต้องอยู่ใน Zone {form.allowed_zone_code}
            </div>
          )}

          <div className="flex gap-2">
            <button className="btn btn-secondary flex-1" onClick={() => { setShowAdd(false); setForm(BLANK); }}>Cancel</button>
            <button className="btn btn-primary flex-1"
              disabled={!form.fda_category_code || !form.allowed_zone_code || add.isPending}
              onClick={handleAdd}>
              {add.isPending ? "Saving…" : "Save Policy"}
            </button>
          </div>
        </div>
      )}

      {/* Policy table */}
      {isLoading ? <LoadingSkeleton rows={4} /> : (policies as DrugZonePolicy[]).length === 0 ? (
        <EmptyState icon={<ShieldAlert size={32} />} title="ยังไม่มี Zone Policy" subtitle="กด Add Policy เพื่อเพิ่มกฏ zone สำหรับประเภทยา" />
      ) : (
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--surface)]">
                <th className="text-left px-4 py-2.5 text-xs font-semibold text-[var(--text3)] uppercase tracking-wider">FDA Category</th>
                <th className="text-left px-4 py-2.5 text-xs font-semibold text-[var(--text3)] uppercase tracking-wider">Description</th>
                <th className="text-left px-4 py-2.5 text-xs font-semibold text-[var(--text3)] uppercase tracking-wider">Allowed Zone</th>
                <th className="text-left px-4 py-2.5 text-xs font-semibold text-[var(--text3)] uppercase tracking-wider">Severity</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {(policies as DrugZonePolicy[]).map((p, i) => (
                <tr key={p.id} className={`border-b border-[var(--border)] last:border-0 ${i % 2 === 1 ? "bg-[var(--surface)]" : ""}`}>
                  <td className="px-4 py-3 font-mono text-xs font-bold text-[var(--brand)]">{p.fda_category_code}</td>
                  <td className="px-4 py-3 text-xs text-[var(--text2)]">{p.fda_category_desc ?? "—"}</td>
                  <td className="px-4 py-3">
                    <span className="font-mono text-xs px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-400 border border-purple-500/20">
                      {p.allowed_zone_code}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`text-[10px] px-1.5 py-0.5 rounded border font-medium ${
                      p.severity === "BLOCK"
                        ? "bg-red-500/10 text-red-400 border-red-500/20"
                        : "bg-amber-500/10 text-amber-400 border-amber-500/20"
                    }`}>{p.severity}</span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button className="btn btn-ghost hover:text-rose-400"
                      onClick={() => remove.mutate(p.id)}>
                      <Trash2 size={13} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
