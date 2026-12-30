"use client";

import { useAppData } from "@/components/providers/app-data-provider";
import { DropdownMenu } from "@/components/ui/dropdown";
import { authClient } from "@/lib/auth/client";
import { hostDeskHref } from "@/lib/host-desk-path";
import { useMounted } from "@/lib/use-mounted";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, LogOut, Settings2 } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  clearAdminSessionCache,
  fetchStaffProfile,
} from "@/controllers/staff-profile-controller";

export function AdminUserMenu({ collapsed = false }: { collapsed?: boolean }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data } = useAppData();
  const { data: session } = authClient.useSession();
  const mounted = useMounted();
  const userId = session?.user?.id;
  const email = session?.user?.email;
  const profileQuery = useQuery({
    queryKey: ["staff-profile", userId],
    queryFn: fetchStaffProfile,
    enabled: Boolean(userId),
  });

  const profileName = profileQuery.data
    ? `${profileQuery.data.firstName} ${profileQuery.data.lastName}`
    : null;
  const workspaceName = data.settings.propertyName;
  const primaryLabel =
    mounted && profileName
      ? profileName
      : mounted && email
        ? email
        : workspaceName;
  const secondaryLabel = mounted && email ? email : "Workspace";

  return (
    <DropdownMenu
      ariaLabel="Account and workspace menu"
      variant="ghost"
      size={collapsed ? "icon" : "sm"}
      side="top"
      align="left"
      matchTriggerWidth={!collapsed}
      triggerClassName={
        collapsed
          ? "size-9 p-0"
          : "h-auto w-full justify-between px-1.5 py-1.5 text-left"
      }
      menuClassName={collapsed ? "min-w-48" : "min-w-0"}
      icon={
        collapsed ? (
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ink text-xs font-medium text-surface">
            {(primaryLabel || "M").trim().charAt(0).toUpperCase()}
          </span>
        ) : undefined
      }
      label={
        collapsed ? undefined : (
          <span className="flex min-w-0 flex-1 items-center gap-2.5">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ink text-xs font-medium text-surface">
              {(primaryLabel || "M").trim().charAt(0).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-medium text-ink">
                {primaryLabel}
              </span>
              {secondaryLabel !== primaryLabel ? (
                <span className="block truncate text-[11px] font-normal text-muted">
                  {secondaryLabel}
                </span>
              ) : null}
            </span>
          </span>
        )
      }
      items={[
        {
          label: "Settings",
          icon: <Settings2 className="size-3.5" aria-hidden />,
          onSelect: () => router.push(hostDeskHref("/settings")),
        },
        {
          label: "Guest portal",
          icon: <ArrowUpRight className="size-3.5" aria-hidden />,
          onSelect: () => router.push("/check-in"),
        },
        {
          label: "Sign out",
          icon: <LogOut className="size-3.5" aria-hidden />,
          dividerBefore: true,
          tone: "danger",
          onSelect: async () => {
            clearAdminSessionCache();
            await authClient.signOut();
            clearAdminSessionCache();
            queryClient.clear();
            window.location.assign("/auth/sign-in");
          },
        },
      ]}
    />
  );
}
