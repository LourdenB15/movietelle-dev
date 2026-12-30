"use client";

import { useWorkspaceMembership } from "@/hooks/use-workspace-membership";

export type ActiveWorkspaceRole = "owner" | "admin" | "staff";

export function useActiveOrganizationRole(): {
  role: ActiveWorkspaceRole | null;
  isLoading: boolean;
  isOwner: boolean;
  isAdminOrOwner: boolean;
  isStaffOnly: boolean;
} {
  const { membership, isPending } = useWorkspaceMembership();
  const rawRole = membership?.role;
  const role: ActiveWorkspaceRole | null =
    rawRole === "owner" || rawRole === "admin" || rawRole === "staff"
      ? rawRole
      : null;

  return {
    role,
    isLoading: isPending,
    isOwner: role === "owner",
    isAdminOrOwner: role === "owner" || role === "admin",
    isStaffOnly: role === "staff",
  };
}
