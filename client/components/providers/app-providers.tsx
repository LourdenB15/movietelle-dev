"use client";

import { ToastProvider } from "@/components/ui/toast";
import { TodayProvider } from "@/hooks/use-today";
import { authClient } from "@/lib/auth/client";
import { clearAdminAccessTokenCache } from "@/services/repositories/admin-fetch";
import {
  QueryClient,
  QueryClientProvider,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

function AuthSessionSync() {
  const queryClient = useQueryClient();
  const { data: session, isPending } = authClient.useSession();
  const userId = session?.user?.id ?? null;
  const previousUserIdRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    if (isPending) {
      return;
    }
    if (
      previousUserIdRef.current !== undefined &&
      previousUserIdRef.current !== userId
    ) {
      clearAdminAccessTokenCache();
      queryClient.clear();
    }
    previousUserIdRef.current = userId;
  }, [isPending, queryClient, userId]);

  return null;
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: false, staleTime: 30_000 },
          mutations: { retry: false },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <AuthSessionSync />
      <ToastProvider>
        <TodayProvider>{children}</TodayProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}
