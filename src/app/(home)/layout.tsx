"use client";
import { useState } from "react";
import Sidebar from "@/components/layout/Sidebar";

export default function HomeLayout({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  return (
    <>
      <Sidebar collapsed={collapsed} onToggle={() => setCollapsed(c => !c)} />
      <div className={`transition-all duration-300 pb-20 md:pb-0 ${collapsed ? "md:ml-[64px]" : "md:ml-[210px]"}`}>
        {children}
      </div>
    </>
  );
}
