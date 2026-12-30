"use client";

import { useAppData } from "@/components/providers/app-data-provider";
import { usePropertyFilter } from "@/components/providers/property-provider";
import { useWorkspaceMembership } from "@/hooks/use-workspace-membership";
import { authClient } from "@/lib/auth/client";
import {
  httpSealAdminQueuesLiveQuery,
  type AdminQueueLiveRow,
} from "@/services/repositories/admin-realtime-api";
import {
  createRealtimeClient,
  type LiveQuerySnapshot,
  type MaterializedLiveQuerySubscription,
  type SealedLiveQuery,
} from "@neon/realtime/client";
import { useEffect, useRef } from "react";

const REALTIME_URL = process.env.NEXT_PUBLIC_NEON_REALTIME_URL?.trim();

let sharedClient: ReturnType<typeof createRealtimeClient> | null = null;

function getRealtimeClient() {
  if (!REALTIME_URL) {
    return null;
  }
  if (!sharedClient) {
    sharedClient = createRealtimeClient({ url: REALTIME_URL });
  }
  return sharedClient;
}

const REFRESH_DEBOUNCE_MS = 400;
const MAX_RETRY_ATTEMPTS = 4;

export function AdminLiveSync() {
  const { refreshSnapshotFromApi } = useAppData();
  const { selectedPropertyId } = usePropertyFilter();
  const { membership } = useWorkspaceMembership();
  const organizationId = membership?.organizationId ?? null;
  const { data: session } = authClient.useSession();
  const sessionUserId = session?.user?.id ?? null;
  const refreshRef = useRef(refreshSnapshotFromApi);

  useEffect(() => {
    refreshRef.current = refreshSnapshotFromApi;
  }, [refreshSnapshotFromApi]);

  useEffect(() => {
    if (!REALTIME_URL || !organizationId || !sessionUserId) {
      return;
    }

    const client = getRealtimeClient();
    if (!client) {
      return;
    }

    let cancelled = false;
    let debounceTimer: number | null = null;
    let retryTimer: number | null = null;
    let retryAttempts = 0;
    let subscription: MaterializedLiveQuerySubscription<AdminQueueLiveRow> | null =
      null;
    let stopListener: (() => void) | null = null;
    let renewing = false;
    let sawBaseline = false;

    const scheduleRefresh = () => {
      if (debounceTimer) {
        window.clearTimeout(debounceTimer);
      }
      debounceTimer = window.setTimeout(() => {
        void refreshRef.current().catch(() => {});
      }, REFRESH_DEBOUNCE_MS);
    };

    const sealForProperty = () =>
      httpSealAdminQueuesLiveQuery(selectedPropertyId);

    const scheduleRestart = () => {
      if (cancelled || retryAttempts >= MAX_RETRY_ATTEMPTS) {
        return;
      }
      retryAttempts += 1;
      const delayMs = Math.min(30_000, 1_500 * 2 ** (retryAttempts - 1));
      if (retryTimer) {
        window.clearTimeout(retryTimer);
      }
      retryTimer = window.setTimeout(() => {
        void start();
      }, delayMs);
    };

    const attachListener = (
      sub: MaterializedLiveQuerySubscription<AdminQueueLiveRow>,
    ) => {
      stopListener?.();
      stopListener = sub.onChange(
        (snapshot: LiveQuerySnapshot<AdminQueueLiveRow>) => {
          if (snapshot.status === "stale" && !renewing && !cancelled) {
            renewing = true;
            void (async () => {
              try {
                const replacement = await sealForProperty();
                if (!cancelled && subscription) {
                  await subscription.renew(replacement);
                  retryAttempts = 0;
                }
              } catch {
                stopListener?.();
                subscription?.unsubscribe();
                subscription = null;
                scheduleRestart();
              } finally {
                renewing = false;
              }
            })();
            return;
          }
          if (
            (snapshot.status === "error" || snapshot.status === "closed") &&
            !cancelled
          ) {
            stopListener?.();
            subscription?.unsubscribe();
            subscription = null;
            scheduleRestart();
            return;
          }
          if (snapshot.status === "live" && snapshot.data) {
            retryAttempts = 0;
            if (!sawBaseline) {
              sawBaseline = true;
              return;
            }
            scheduleRefresh();
          }
        },
      );
    };

    const start = async () => {
      try {
        const sealed: SealedLiveQuery<AdminQueueLiveRow> =
          await sealForProperty();
        if (cancelled) {
          return;
        }
        sawBaseline = false;
        subscription = client.subscribe(sealed);
        attachListener(subscription);
      } catch {
        scheduleRestart();
      }
    };

    void start();

    return () => {
      cancelled = true;
      if (debounceTimer) {
        window.clearTimeout(debounceTimer);
      }
      if (retryTimer) {
        window.clearTimeout(retryTimer);
      }
      stopListener?.();
      subscription?.unsubscribe();
    };
  }, [organizationId, selectedPropertyId, sessionUserId]);

  return null;
}
