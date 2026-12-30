"use client";

import { HeaderSearch } from "@/components/layout/header-search";
import { adminNavSectionsForBase } from "@/components/layout/nav-config";
import { useAppData } from "@/components/providers/app-data-provider";
import { hostDeskHref, isPlatformOnlyDeskPathname } from "@/lib/host-desk-path";
import { Button } from "@/components/ui/button";
import { DropdownMenu } from "@/components/ui/dropdown";
import { Bell, ChevronRight, DoorOpen, Menu } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense } from "react";
import { PropertySwitcher } from "./property-switcher";

function shouldHidePropertyFilter(pathname: string): boolean {
  if (
    pathname.endsWith("/settings") ||
    pathname.includes("/platform/listings")
  ) {
    return true;
  }
  return /\/admin\/properties\/[^/]+/.test(pathname);
}

function Breadcrumb() {
  const pathname = usePathname() ?? "";
  const { data } = useAppData();
  const sections = adminNavSectionsForBase();
  const match = sections
    .flatMap((group) => group.items)
    .find(
      (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
    );

  const isPlatformListings = pathname.includes("/platform/listings");
  const pageLabel = isPlatformListings
    ? "Listing reviews"
    : (match?.label ?? "Overview");

  const propertyMatch = /\/admin\/properties\/([^/]+)/.exec(pathname);
  const childLabel = propertyMatch
    ? (data.properties.find(
        (property) => property.id === decodeURIComponent(propertyMatch[1]),
      )?.name ?? "Property")
    : null;

  if (match && childLabel) {
    return (
      <nav
        aria-label="Breadcrumb"
        className="flex min-w-0 items-center gap-1.5"
      >
        <Link
          href={match.href}
          className="hidden truncate text-xs text-muted transition-colors hover:text-ink sm:inline"
        >
          {pageLabel}
        </Link>
        <ChevronRight
          className="hidden size-3.5 shrink-0 text-muted/60 sm:inline"
          aria-hidden
        />
        <span className="truncate text-sm font-medium text-ink">
          {childLabel}
        </span>
      </nav>
    );
  }

  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center">
      <span className="truncate text-sm font-medium text-ink">{pageLabel}</span>
    </nav>
  );
}

function Notifications() {
  const router = useRouter();
  const { data } = useAppData();
  const dashboardHref = hostDeskHref("/dashboard");
  const recent = data.activities.slice(0, 3);

  return (
    <DropdownMenu
      ariaLabel="Recent activity"
      variant="ghost"
      size="icon"
      icon={<Bell className="size-4 text-muted" aria-hidden />}
      items={
        recent.length > 0
          ? [
              ...recent.map((activity) => ({
                label: activity.title,
                onSelect: () =>
                  router.push(
                    activity.reservationId
                      ? hostDeskHref(
                          `/reservations?reservation=${activity.reservationId}`,
                        )
                      : dashboardHref,
                  ),
              })),
              {
                label: "View all activity",
                onSelect: () => router.push(dashboardHref),
              },
            ]
          : [
              {
                label: "No recent activity",
                disabled: true,
                onSelect: () => {},
              },
            ]
      }
    />
  );
}

export function AdminHeader({
  onOpenNavigation,
}: {
  onOpenNavigation: () => void;
}) {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const platformOnlyDesk = isPlatformOnlyDeskPathname(pathname);
  const checkInHref = hostDeskHref("/admin/check-in");
  const isCheckInPage =
    pathname === checkInHref || pathname.startsWith(`${checkInHref}/`);
  const showPropertyFilter = !shouldHidePropertyFilter(pathname);

  return (
    <header className="sticky top-0 z-20 flex h-[var(--m-header-height)] items-center gap-3 border-b border-line bg-surface/92 px-4 backdrop-blur sm:px-6 lg:px-8">
      <Button
        variant="ghost"
        size="icon"
        aria-label="Open navigation"
        onClick={onOpenNavigation}
        className="lg:hidden"
      >
        <Menu className="size-5" aria-hidden />
      </Button>
      <Suspense
        fallback={
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink">Loading…</p>
          </div>
        }
      >
        <Breadcrumb />
      </Suspense>
      {showPropertyFilter ? (
        <div className="flex items-center gap-3">
          <span
            className="hidden h-4 w-px bg-line sm:inline-block"
            aria-hidden
          />
          <Suspense fallback={null}>
            <PropertySwitcher />
          </Suspense>
        </div>
      ) : null}
      {!platformOnlyDesk ? (
        <div className="ml-auto flex items-center gap-2">
          <Suspense fallback={null}>
            <HeaderSearch />
          </Suspense>
          <Suspense fallback={null}>
            <Notifications />
          </Suspense>
          {!isCheckInPage ? (
            <Button
              size="sm"
              variant="primary"
              onClick={() => router.push(checkInHref)}
              className="hidden sm:inline-flex"
            >
              <DoorOpen className="size-3.5" aria-hidden />
              Check-in desk
            </Button>
          ) : null}
        </div>
      ) : null}
    </header>
  );
}
