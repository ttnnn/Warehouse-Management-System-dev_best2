"use client";
import { useState } from "react";
import Sidebar from "./Sidebar";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className="flex min-h-dvh">
      <Sidebar collapsed={collapsed} onToggle={() => setCollapsed(c => !c)} />

      {/* Desktop: margin matches sidebar width | Mobile: bottom padding for bottom nav */}
      <main className={cn(
        "flex-1 transition-all duration-300",
        "pb-20 md:pb-0",           // mobile: space for bottom nav
        collapsed ? "md:ml-[64px]" : "md:ml-[210px]"
      )}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
          {children}
        </div>
      </main>
    </div>
  );
}

function cn(...classes: (string | boolean | undefined)[]) {
  return classes.filter(Boolean).join(" ");
}
