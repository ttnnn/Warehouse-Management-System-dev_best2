"use client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "react-hot-toast";
import { useState } from "react";
import { ThemeProvider } from "@/context/ThemeContext";
import ThemePicker from "./ThemePicker";

export default function Providers({ children }: { children: React.ReactNode }) {
  const [qc] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } }));
  return (
    <ThemeProvider>
      <QueryClientProvider client={qc}>
        {children}
        {/* <ThemePicker /> */}
        <Toaster position="bottom-right" toastOptions={{
          style: { background:"var(--card)", color:"var(--text1)", border:"1px solid var(--borderhi)", borderRadius:"10px", fontSize:".875rem" },
          success: { iconTheme:{ primary:"var(--brand)", secondary:"#052e16" } },
        }} />
      </QueryClientProvider>
    </ThemeProvider>
  );
}
