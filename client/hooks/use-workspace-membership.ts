"use client";

import {
  listHostMemberships,
  type HostMembership,
} from "@/controllers/memberships-controller";
import { authClient } from "@/lib/auth/client";
import { useQuery } from "@tanstack/react-query";

/**
 * The signed-in account's workspace. The API picks the same one from the
 * account, so requests don't need to name it.
 *
 * Wait for `isPending` before loading workspace data: this request is also
 * what accepts a pending team invite.
 */
export function useWorkspaceMembership({
  enabled = true,
}: {
  enabled?: boolean;
} = {}): {
  membership: HostMembership | null;
  isPending: boolean;
  isError: boolean;
} {
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const userId = session?.user?.id ?? null;
  const query = useQuery({
    queryKey: ["host-memberships", userId],
    queryFn: listHostMemberships,
    enabled: enabled && Boolean(userId),
    staleTime: 60_000,
  });

  return {
    membership: query.data?.[0] ?? null,
    isPending:
      enabled && (sessionPending || (Boolean(userId) && query.isPending)),
    isError: query.isError,
  };
}
