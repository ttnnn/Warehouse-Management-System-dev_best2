"use client";
import { useState } from "react";
import Sidebar from "@/components/layout/Sidebar";

export default function PutawayLayout({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  return (
    <>
      <Sidebar collapsed={collapsed} onToggle={() => setCollapsed(c => !c)} />
      {children}
    </>
  );
}
