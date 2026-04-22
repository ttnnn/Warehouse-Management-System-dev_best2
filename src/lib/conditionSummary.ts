import { CONDITION_FIELDS, CONDITION_OPS } from "@/types";

export function opLabel(op: string): string {
  return CONDITION_OPS.find(o => o.value === op)?.label ?? op;
}

export function fieldLabel(f: string): string {
  return CONDITION_FIELDS.find(x => x.value === f)?.label ?? f;
}

export function summarizeNode(node: Record<string, unknown>, isRoot = true): string {
  if (node.type === "condition") {
    return `${fieldLabel(node.field as string)} ${opLabel(node.op as string)} [${(node.values as string[])?.join(", ") ?? ""}]`;
  }
  if (node.type === "group") {
    const items = (node.items as Record<string, unknown>[]) ?? [];
    const inner = items.map((item, idx) => {
      const conn = idx === 0 ? "" : ` ${(item.connector as string) ?? (node.logic as string) ?? "AND"} `;
      return conn + summarizeNode(item, false);
    }).join("");
    return (!isRoot && items.length > 1) ? `(${inner})` : inner;
  }
  return "";
}

export function humanizeParams(params: Record<string, unknown> | null | undefined): string | null {
  if (!params || Object.keys(params).length === 0) return null;
  if (params.type === "group")  return summarizeNode(params);
  if (params.field)             return summarizeNode({ type: "condition", ...params });
  return null;
}
