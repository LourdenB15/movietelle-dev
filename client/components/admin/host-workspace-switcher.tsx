"use client";

import { useWorkspaceMembership } from "@/hooks/use-workspace-membership";
import { formatOrganizationRole } from "@/lib/organization-role";
import { Shield } from "lucide-react";
import { usePathname } from "next/navigation";

export function HostWorkspaceSwitcher() {
  const pathname = usePathname() ?? "/";
  const isPlatformConsole =
    pathname === "/platform" || pathname.startsWith("/platform/");
  const { membership } = useWorkspaceMembership({
    enabled: !isPlatformConsole,
  });

  if (isPlatformConsole) {
    return (
      <div className="flex min-w-0 items-center gap-2.5 px-1.5 py-1.5">
        <span
          aria-hidden
          className="flex size-8 shrink-0 select-none items-center justify-center rounded-control bg-ink text-surface"
        >
          <Shield className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-semibold text-ink">
            Movietelle
          </span>
          <span className="block truncate text-[11px] font-normal text-muted">
            Platform admin
          </span>
        </span>
      </div>
    );
  }

  if (!membership) {
    return null;
  }

  return (
    <div className="flex min-w-0 items-center gap-2.5 px-1.5 py-1.5">
      <span
        aria-hidden
        className="flex size-8 shrink-0 select-none items-center justify-center rounded-control bg-ink font-heading text-sm font-medium leading-none text-surface"
      >
        {(membership.name.match(/[a-z0-9]/i)?.[0] ?? "H").toUpperCase()}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-semibold text-ink">
          {membership.name}
        </span>
        <span className="block truncate text-[11px] font-normal text-muted">
          {formatOrganizationRole(membership.role)}
        </span>
      </span>
    </div>
  );
}
