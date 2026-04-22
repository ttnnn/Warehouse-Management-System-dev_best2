"use client";
import { useQuery } from "@tanstack/react-query";
import type { WarehouseUser } from "@/types";

export type AuthStatus = "loading" | "unauthenticated" | "authenticated";

export interface CurrentUser {
  status: AuthStatus;
  user: WarehouseUser | null;
  can: {
    admin:       boolean;
    putaway:     boolean;
    pick:        boolean;
    transfer:    boolean;
    manageUsers: boolean;
  };
}

async function fetchMe(): Promise<WarehouseUser | null> {
  const res = await fetch("/api/auth/me", { credentials: "include" });
  if (!res.ok) return null;
  const data = await res.json();
  if (!data || data.user === null || data.error) return null;
  return data as WarehouseUser;
}

export function useCurrentUser(): CurrentUser {
  const { data: user = null, isLoading } = useQuery<WarehouseUser | null>({
    queryKey: ["me"],
    queryFn:  fetchMe,
    retry:    false,
    staleTime: 60_000,
  });

  const status: AuthStatus = isLoading ? "loading" : user ? "authenticated" : "unauthenticated";

  return {
    status,
    user,
    can: {
      admin:       user?.can_admin        ?? false,
      putaway:     user?.can_putaway      ?? false,
      pick:        user?.can_pick         ?? false,
      transfer:    user?.can_transfer     ?? false,
      manageUsers: user?.can_manage_users ?? false,
    },
  };
}
