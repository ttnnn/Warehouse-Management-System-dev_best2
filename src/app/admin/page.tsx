"use client";
import { useState } from "react";
import { Settings, MapPin, FlaskConical, PackageOpen, Package, ShieldCheck, ChevronRight } from "lucide-react";
import AppLayout from "@/components/layout/AppLayout";
import { PageHeader } from "@/components/ui";
import Link from "next/link";
import { TabRules }    from "./_tab-rules";
import { TabLocations } from "./_tab-locations";
import { TabTest }      from "./_tab-test";

const TABS = [
  { key: "rules",     label: "Rules",          icon: Settings,     desc: "สร้างและจัดการ Rule types" },
  { key: "locations", label: "Location Rules",  icon: MapPin,       desc: "ผูก Rule กับ Location" },
  { key: "test",      label: "Test",            icon: FlaskConical, desc: "ทดสอบ Rule ก่อนใช้งานจริง" },
] as const;

type TabKey = typeof TABS[number]["key"];

export default function AdminPage() {
  // TODO: re-enable RoleGuard when done configuring
  // return <RoleGuard require="admin"><AdminContent /></RoleGuard>;
  return <AdminContent />;
}

function AdminContent() {
  const [tab, setTab] = useState<TabKey>("rules");

  return (
    <AppLayout>
      <div className="animate-in">
        <PageHeader title="Admin" subtitle="ตั้งค่าและจัดการกฎการตรวจสอบ" />

        {/* Quick links */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
          {[
            { href: "/receiving",  icon: PackageOpen, label: "GR / Docs",  desc: "Goods Receipt & PO tracking",           color: "text-[var(--brand)]", bg: "bg-[var(--brand-10)]" },
            { href: "/inventory",  icon: Package,     label: "Inventory",  desc: "Current stock balance across locations", color: "text-emerald-400",    bg: "bg-emerald-500/10"    },
            { href: "/validation", icon: ShieldCheck, label: "Val. Logs",  desc: "Full audit trail of move validations",  color: "text-amber-400",      bg: "bg-amber-500/10"      },
          ].map(({ href, icon: Icon, label, desc, color, bg }) => (
            <Link key={href} href={href}
              className="card px-4 py-3 flex items-center gap-3 hover:border-[var(--borderhi)] active:scale-[0.98] transition-all">
              <div className={`w-9 h-9 rounded-lg ${bg} flex items-center justify-center shrink-0`}>
                <Icon size={18} className={color} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold text-[var(--text1)]">{label}</div>
                <div className="text-[11px] text-[var(--text3)] truncate">{desc}</div>
              </div>
              <ChevronRight size={14} className="text-[var(--text3)] shrink-0" />
            </Link>
          ))}
        </div>

        {/* Tab bar */}
        <div className="flex gap-1 mb-6 bg-[var(--surface)] p-1 rounded-xl border border-[var(--border)] overflow-x-auto">
          {TABS.map(t => {
            const Icon = t.icon;
            const active = tab === t.key;
            return (
              <button key={t.key}
                onClick={() => setTab(t.key)}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-all flex-1 justify-center ${
                  active
                    ? "bg-[var(--card)] text-[var(--text1)] shadow-sm border border-[var(--border)]"
                    : "text-[var(--text3)] hover:text-[var(--text2)]"
                }`}>
                <Icon size={14} />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Tab content */}
        {tab === "rules"     && <TabRules />}
        {tab === "locations" && <TabLocations />}
        {tab === "test"      && <TabTest />}
      </div>
    </AppLayout>
  );
}
