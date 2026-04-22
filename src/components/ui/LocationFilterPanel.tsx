"use client";

export interface LocationFilterPanelProps {
  uniqueZones: string[];
  uniqueRows: string[];
  uniqueCols: string[];
  uniqueLocTypes: string[];
  showStatus?: boolean;
  hideBlocked?: boolean;
  excludeStatuses?: Array<"active" | "empty" | "has" | "full" | "blocked">;
  filterStatus: "all" | "active" | "empty" | "has" | "full" | "blocked";
  onFilterStatus: (v: "all" | "active" | "empty" | "has" | "full" | "blocked") => void;
  filterZone: string;
  onFilterZone: (v: string) => void;
  filterRows: Set<string>;
  onFilterRows: (s: Set<string>) => void;
  filterCols: Set<string>;
  onFilterCols: (s: Set<string>) => void;
  filterLocType: string;
  onFilterLocType: (v: string) => void;
  activeFilterCount: number;
  onClear: () => void;
}

const PILL_ACTIVE   = "bg-[var(--brand-30)] border-[var(--brand-50)] text-[var(--brand)]";
const PILL_INACTIVE = "border-[var(--border)] text-[var(--text2)] hover:border-[var(--borderhi)]";

function pill(active: boolean) {
  return `px-3 py-1 rounded-full text-xs border transition-colors ${active ? PILL_ACTIVE : PILL_INACTIVE}`;
}

function toggle(set: Set<string>, val: string): Set<string> {
  const next = new Set(set);
  next.has(val) ? next.delete(val) : next.add(val);
  return next;
}

export default function LocationFilterPanel({
  uniqueZones, uniqueRows, uniqueCols, uniqueLocTypes = [],
  showStatus = true,
  hideBlocked = false,
  excludeStatuses = [],
  filterStatus, onFilterStatus,
  filterZone,  onFilterZone,
  filterRows,  onFilterRows,
  filterCols,  onFilterCols,
  filterLocType, onFilterLocType,
  activeFilterCount, onClear,
}: LocationFilterPanelProps) {
  return (
    <div className="card p-4 space-y-4 text-sm">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-[var(--text2)] uppercase tracking-wider">ตัวกรอง</span>
        {activeFilterCount > 0 && (
          <button onClick={onClear} className="text-xs text-[var(--brand)]">ล้างทั้งหมด</button>
        )}
      </div>

      {showStatus && (
        <div>
          <div className="text-xs text-[var(--text3)] mb-2">สถานะ</div>
          <div className="flex flex-wrap gap-2">
            {(["all", "active", "empty", "has", "full", "blocked"] as const).filter(v => !(hideBlocked && v === "blocked") && !excludeStatuses.includes(v as never)).map(v => (
              <button key={v} onClick={() => onFilterStatus(v)} className={pill(filterStatus === v)}>
                {v === "all" ? "ทั้งหมด" : v === "active" ? "Active" : v === "empty" ? "ว่าง" : v === "has" ? "มีสินค้า" : v === "full" ? "เต็ม" : "Blocked"}
              </button>
            ))}
          </div>
        </div>
      )}

      {uniqueZones.length > 0 && (
        <div>
          <div className="text-xs text-[var(--text3)] mb-2">Zone</div>
          <div className="flex flex-wrap gap-2">
            {["all", ...uniqueZones].map(z => (
              <button key={z} onClick={() => onFilterZone(z)} className={pill(filterZone === z)}>
                {z === "all" ? "ทั้งหมด" : z}
              </button>
            ))}
          </div>
        </div>
      )}

      {uniqueLocTypes.length > 0 && (
        <div>
          <div className="text-xs text-[var(--text3)] mb-2">Location Type</div>
          <div className="flex flex-wrap gap-2">
            {["all", ...uniqueLocTypes].map(t => (
              <button key={t} onClick={() => onFilterLocType(t)} className={pill(filterLocType === t)}>
                {t === "all" ? "ทั้งหมด" : t}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-4">
        {uniqueRows.length > 0 && (
          <div>
            <div className="text-xs text-[var(--text3)] mb-2">แถว (Rack)</div>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => onFilterRows(new Set())} className={pill(filterRows.size === 0)}>
                ทั้งหมด
              </button>
              {uniqueRows.map(r => (
                <button key={r} onClick={() => onFilterRows(toggle(filterRows, r))}
                  className={pill(filterRows.has(r))}>
                  แถว {r}
                </button>
              ))}
            </div>
          </div>
        )}
        {uniqueCols.length > 0 && (
          <div>
            <div className="text-xs text-[var(--text3)] mb-2">ชั้น (Column)</div>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => onFilterCols(new Set())} className={pill(filterCols.size === 0)}>
                ทั้งหมด
              </button>
              {uniqueCols.map(c => (
                <button key={c} onClick={() => onFilterCols(toggle(filterCols, c))}
                  className={pill(filterCols.has(c))}>
                  ชั้น {c}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
