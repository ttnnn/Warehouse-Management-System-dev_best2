"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard, MapPin, ArrowLeftRight,
  Settings, Menu, ChevronLeft, Warehouse, PackagePlus,
  LogOut, House, ClipboardCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useCurrentUser } from "@/hooks/useCurrentUser";

export const NAV = [
  { href: "/",               label: "Home",          icon: House           },
  { href: "/putaway",        label: "Putaway",       icon: PackagePlus     },
  { href: "/movement",       label: "Picking",       icon: ArrowLeftRight  },
  { href: "/goods-receipt",  label: "Goods Receipt", icon: ClipboardCheck  },
  { href: "/dashboard",      label: "Dashboard",     icon: LayoutDashboard },
  { href: "/locations",      label: "Locations",     icon: MapPin          },
];

// Bottom nav shows only these 5 on mobile
const BOTTOM_NAV = [
  { href: "/",           label: "Home",      icon: House },
  { href: "/putaway",    label: "Putaway",   icon: PackagePlus     },
  { href: "/movement",   label: "Picking",   icon: ArrowLeftRight  },
  // { href: "/dashboard",  label: "Dashboard", icon: LayoutDashboard },
  // { href: "/locations",  label: "Locations", icon: MapPin          },
  //  { href: "/admin",      label: "Admin",     icon: Settings        },
];

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
  hideMobileNav?: boolean;
}

export default function Sidebar({ collapsed, onToggle, hideMobileNav }: SidebarProps) {
  const pathname  = usePathname();
  const router    = useRouter();
  const { user, can }  = useCurrentUser();
  const userEmail = user?.email ?? null;
  const isAdmin   = can.admin || user?.role_code === "admin";

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  };

  const isActive = (href: string) =>
    href === "/" ? pathname === "/"
    : pathname.startsWith(href);

  return (
    <>
      {/* ── Desktop Sidebar ── */}
      <aside className={cn(
        "hidden md:flex fixed left-0 top-0 h-full z-40 flex-col transition-all duration-300",
        "border-r border-[var(--border)] bg-[var(--bg)]",
        collapsed ? "w-[64px]" : "w-[210px]",
      )}>
        {/* Logo */}
        <div className={cn(
          "flex items-center gap-2.5 px-4 py-5 border-b border-[var(--border)]",
          collapsed && "justify-center px-2"
        )}>
          <div className="w-8 h-8 rounded-lg bg-[var(--brand-20)] border border-[var(--brand-30)] flex items-center justify-center shrink-0">
            <Warehouse size={15} className="text-[var(--brand)]" />
          </div>
          {!collapsed && (
            <div>
              <div className="font-display font-700 text-sm text-[var(--text1)] leading-tight">WMS</div>
              <div className="text-[10px] text-[var(--text3)] font-mono">Warehouse Management</div>
            </div>
          )}
        </div>

        {/* Nav links */}
        <nav className="flex-1 px-2 py-4 flex flex-col gap-0.5 overflow-y-auto">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = isActive(href);
            return (
              <Link key={href} href={href} className={cn(
                "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all",
                active
                  ? "bg-[var(--brand-15)] text-[var(--brand)] border border-[var(--brand-25)]"
                  : "text-[var(--text2)] hover:text-[var(--text1)] hover:bg-[var(--surface)]",
                collapsed && "justify-center"
              )}>
                <Icon size={17} className="shrink-0" />
                {!collapsed && <span>{label}</span>}
              </Link>
            );
          })}
          {isAdmin && (
            <Link href="/admin" className={cn(
              "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all mt-1 border",
              isActive("/admin")
                ? "bg-[var(--brand-15)] text-[var(--brand)] border-[var(--brand-25)]"
                : "text-[var(--text2)] hover:text-[var(--text1)] hover:bg-[var(--surface)] border-transparent",
              collapsed && "justify-center"
            )}>
              <Settings size={17} className="shrink-0" />
              {!collapsed && <span>Admin</span>}
            </Link>
          )}
        </nav>

        {/* User info (desktop) */}
        {userEmail && (
          <div className={cn(
            "border-t border-[var(--border)] px-2 py-3",
            collapsed && "flex justify-center"
          )}>
            {collapsed ? (
              <Link
                href="/profile"
                title={userEmail}
                className="w-8 h-8 rounded-full bg-[var(--brand-20)] border border-[var(--brand-25)] flex items-center justify-center text-[var(--brand)] text-xs font-bold hover:bg-[var(--brand-30)] transition-colors"
              >
                {userEmail[0].toUpperCase()}
              </Link>
            ) : (
              <div className="flex items-center gap-2.5 px-1">
                <Link
                  href="/profile"
                  className="w-8 h-8 rounded-full bg-[var(--brand-20)] border border-[var(--brand-25)] flex items-center justify-center text-[var(--brand)] text-xs font-bold shrink-0 hover:bg-[var(--brand-30)] transition-colors"
                >
                  {userEmail[0].toUpperCase()}
                </Link>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-medium text-[var(--text1)] truncate">{userEmail.split("@")[0]}</div>
                  <div className="text-[10px] text-[var(--text3)] truncate">{userEmail}</div>
                </div>
                <button
                  onClick={handleLogout}
                  title="ออกจากระบบ"
                  className="p-1.5 text-[var(--text3)] hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors"
                >
                  <LogOut size={13} />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Collapse toggle */}
        <button
          className="flex items-center justify-center p-3 border-t border-[var(--border)] text-[var(--text3)] hover:text-[var(--text2)] transition-colors"
          onClick={onToggle}
        >
          {collapsed
            ? <Menu size={15} />
            : <ChevronLeft size={15} />}
        </button>
      </aside>

      {/* ── Mobile Bottom Navigation ── */}
      {!hideMobileNav && (
        <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 flex border-t border-[var(--border)] bg-[var(--bg)]">
          {BOTTOM_NAV.map(({ href, label, icon: Icon }) => {
            const active = isActive(href);
            return (
              <Link key={href} href={href} className={cn(
                "flex-1 flex flex-col items-center justify-center py-2 gap-0.5 text-[10px] font-medium transition-colors",
                active ? "text-[var(--brand)]" : "text-[var(--text3)] hover:text-[var(--text2)]"
              )}>
                <Icon size={20} />
                <span>{label}</span>
              </Link>
            );
          })}
          {isAdmin && (
            <Link href="/admin" className={cn(
              "flex-1 flex flex-col items-center justify-center py-2 gap-0.5 text-[10px] font-medium transition-colors",
              isActive("/admin") ? "text-[var(--brand)]" : "text-[var(--text3)] hover:text-[var(--text2)]"
            )}>
              <Settings size={20} />
              <span>Admin</span>
            </Link>
          )}
          {userEmail && (
            <Link href="/profile" className={cn(
              "flex-1 flex flex-col items-center justify-center py-2 gap-0.5 text-[10px] font-medium transition-colors",
              pathname === "/profile" ? "text-[var(--brand)]" : "text-[var(--text3)] hover:text-[var(--text2)]"
            )}>
              <span className="w-5 h-5 rounded-full bg-[var(--brand-20)] border border-[var(--brand-25)] flex items-center justify-center text-[var(--brand)] text-[9px] font-bold">
                {userEmail[0].toUpperCase()}
              </span>
              <span>{userEmail.split("@")[0]}</span>
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
