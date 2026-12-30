"use client";

import { adminNavSectionsForBase } from "@/components/layout/nav-config";
import { useQuery } from "@tanstack/react-query";
import { LayoutDashboard, Shield } from "lucide-react";
import { useAppData } from "@/components/providers/app-data-provider";
import { fetchPlatformSession } from "@/controllers/platform-controller";
import { useActiveOrganizationRole } from "@/hooks/use-active-organization-role";
import { authClient } from "@/lib/auth/client";
import { usePropertyFilter } from "@/components/providers/property-provider";
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/cn";
import { filterReservations } from "@/controllers/app-data-queries";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo } from "react";

export function AdminNavigation({
  collapsed = false,
  onNavigate,
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const { isStaffOnly } = useActiveOrganizationRole();
  const { data: session } = authClient.useSession();
  const userId = session?.user?.id ?? null;
  const platformSession = useQuery({
    queryKey: ["platform-session", userId],
    queryFn: fetchPlatformSession,
    enabled: Boolean(userId),
  });
  const navSections = useMemo(() => {
    const overviewHref = "/admin/platform";
    const listingsHref = "/admin/platform/listings";
    const platformSection = {
      label: "Platform",
      items: [
        {
          href: overviewHref,
          label: "Platform overview",
          icon: LayoutDashboard,
        },
        {
          href: listingsHref,
          label: "Listing reviews",
          icon: Shield,
        },
      ],
    };
    const baseSections = adminNavSectionsForBase();
    const sections = isStaffOnly
      ? baseSections
          .map((section) => ({
            ...section,
            items: section.items.filter(
              (item) =>
                !item.href.endsWith("/payments") &&
                !item.href.endsWith("/admin/properties"),
            ),
          }))
          .filter((section) => section.items.length > 0)
      : baseSections;
    if (!platformSession.data?.platformAdmin) {
      return sections;
    }
    return [...sections, platformSection];
  }, [isStaffOnly, platformSession.data?.platformAdmin]);
  const { data } = useAppData();
  const { selectedPropertyId } = usePropertyFilter();
  const pendingCount = filterReservations(data, {
    status: "needs_attention",
    propertyId: selectedPropertyId,
  }).length;

  return (
    <nav
      className={cn(
        "flex flex-col",
        collapsed ? "items-center gap-2 px-2 py-3" : "gap-2 py-2.5",
      )}
      aria-label="Main navigation"
    >
      {navSections.map((section, sectionIndex) => (
        <div
          key={section.label}
          className={cn(
            "flex flex-col gap-0.5",
            collapsed && "w-full items-center",
          )}
        >
          {collapsed ? (
            sectionIndex > 0 ? (
              <hr className="my-1 w-6 border-0 border-t border-line" />
            ) : null
          ) : (
            <p className="px-4 py-0.5 text-[10.5px] font-medium tracking-[0.08em] text-muted/70 uppercase">
              {section.label}
            </p>
          )}
          <div
            className={cn(
              "flex flex-col gap-0.5",
              collapsed && "w-full items-center",
            )}
          >
            {section.items.map((item) => {
              const active =
                item.href === "/admin/platform"
                  ? pathname === item.href
                  : pathname === item.href ||
                    pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;
              const showCount =
                item.href.endsWith("/admin/check-in") && pendingCount > 0;

              if (collapsed) {
                return (
                  <Tooltip
                    key={item.href}
                    label={
                      showCount ? `${item.label} (${pendingCount})` : item.label
                    }
                    side="right"
                  >
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-label={item.label}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "relative flex size-9 items-center justify-center rounded-lg transition-colors",
                        active
                          ? "bg-mt-rose-soft text-primary"
                          : "text-muted hover:bg-canvas hover:text-ink",
                      )}
                    >
                      <Icon className="size-4 shrink-0" aria-hidden />
                      {showCount ? (
                        <span
                          className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-warning"
                          aria-hidden
                        />
                      ) : null}
                    </Link>
                  </Tooltip>
                );
              }

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-2.5 rounded-none border-l-2 px-4 py-1.5 text-[13.5px] transition-colors",
                    active
                      ? "border-l-primary bg-mt-rose-soft font-medium text-primary"
                      : "border-l-transparent font-normal text-muted hover:bg-mt-bg-alt/60 hover:text-ink",
                  )}
                >
                  <Icon
                    className={cn(
                      "size-4 shrink-0",
                      active ? "text-primary" : "text-muted",
                    )}
                    aria-hidden
                  />
                  <span className="flex-1 truncate">{item.label}</span>
                  {showCount ? (
                    <span
                      className="rounded-control bg-warning/15 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-warning"
                      aria-label={`${pendingCount} arrivals need attention`}
                    >
                      {pendingCount}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}
