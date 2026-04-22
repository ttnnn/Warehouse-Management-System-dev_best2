"use client";
import { useRouter } from "next/navigation";
import { Lock } from "lucide-react";
import AppLayout from "@/components/layout/AppLayout";
import { LoadingSkeleton } from "@/components/ui";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import type { CurrentUser } from "@/hooks/useCurrentUser";

type Permission = keyof CurrentUser["can"];

interface RoleGuardProps {
  require: Permission;
  children: React.ReactNode;
}

/**
 * ครอบ component ที่ต้องการ permission
 *
 * @example
 * <RoleGuard require="admin">
 *   <AdminPage />
 * </RoleGuard>
 */
export function RoleGuard({ require, children }: RoleGuardProps) {
  const { status, can } = useCurrentUser();
  const router = useRouter();

  if (status === "loading") {
    return <AppLayout><LoadingSkeleton rows={4} /></AppLayout>;
  }

  if (status === "unauthenticated") {
    router.push("/login");
    return null;
  }

  if (!can[require]) {
    return (
      <AppLayout>
        <div className="flex flex-col items-center justify-center py-24 gap-4 text-center">
          <div className="w-16 h-16 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center">
            <Lock size={28} className="text-red-400" />
          </div>
          <div>
            <h2 className="text-[var(--text1)] font-bold text-lg">Access Denied</h2>
            <p className="text-[var(--text2)] text-sm mt-1">คุณไม่มีสิทธิ์เข้าถึงหน้านี้</p>
          </div>
          <button onClick={() => router.push("/")} className="btn btn-secondary mt-2">
            กลับหน้าหลัก
          </button>
        </div>
      </AppLayout>
    );
  }

  return <>{children}</>;
}
