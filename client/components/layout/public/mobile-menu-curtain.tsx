"use client";

import { useSyncExternalStore, type RefObject } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePublicHrefFromPath } from "@/hooks/use-public-href";
import { cn } from "@/lib/cn";

const MOBILE_NAV_GROUPS = [
  {
    label: "Stay",
    items: [
      {
        href: "/properties",
        label: "Properties",
        meta: "Residences",
        matches: ["/properties"],
        exact: false,
        scoped: true,
      },
      {
        href: "/search",
        label: "Rooms",
        meta: "Suites & live rates",
        matches: ["/search", "/book"],
        exact: false,
        scoped: true,
      },
      {
        href: "/explore/search",
        label: "Marketplace",
        meta: "Search all hosts",
        matches: ["/explore/search"],
        exact: false,
        scoped: false,
      },
    ],
  },
  {
    label: "Guest Portal",
    items: [
      {
        href: "/check-in",
        label: "Check-in",
        meta: "Pre-arrival & PIN",
        matches: ["/check-in"],
        exact: false,
        scoped: false,
      },
      {
        href: "/check-out",
        label: "Check-out",
        meta: "Express departure",
        matches: ["/check-out"],
        exact: false,
        scoped: false,
      },
    ],
  },
  {
    label: "Hosts",
    items: [
      {
        href: "/explore",
        label: "Host Directory",
        meta: "Independent portfolios",
        matches: ["/explore"],
        exact: true,
        scoped: false,
      },
      {
        href: "/become-a-host",
        label: "Become a Host",
        meta: "List your property",
        matches: ["/become-a-host"],
        exact: false,
        scoped: false,
      },
    ],
  },
] as const;

function isItemActive(
  pathname: string | null,
  prefixes: readonly string[],
  exact: boolean,
) {
  if (!pathname) return false;
  return prefixes.some((prefix) =>
    exact
      ? pathname === prefix
      : pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function ArrowSvg({ size }: { size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 12h14" />
      <path d="m12 5 7 7-7 7" />
    </svg>
  );
}

const emptySubscribe = () => () => {};

export function MobileMenuCurtain({
  panelRef,
  open,
  pathname,
  onClose,
}: {
  panelRef: RefObject<HTMLDivElement | null>;
  open: boolean;
  pathname: string | null;
  onClose: () => void;
}) {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const publicHref = usePublicHrefFromPath();

  if (!mounted) return null;

  return createPortal(
    <div
      ref={panelRef}
      id="mtFullMenu"
      className="mt-full-menu"
      aria-label="Site navigation"
      aria-hidden={!open}
    >
      <div className="mt-fm-body">
        <nav
          aria-label="Mobile navigation"
          className="mt-fm-list w-full space-y-5"
        >
          {MOBILE_NAV_GROUPS.map((group) => (
            <div key={group.label} className="w-full">
              <p className="mb-1.5 text-[10px] font-semibold tracking-[0.16em] text-mt-muted/80 uppercase">
                {group.label}
              </p>
              <div className="w-full">
                {group.items.map((item) => {
                  const active = isItemActive(
                    pathname,
                    item.matches,
                    item.exact,
                  );
                  const resolvedHref = item.scoped
                    ? publicHref(item.href)
                    : item.href;
                  return (
                    <Link
                      key={item.href}
                      href={resolvedHref}
                      onClick={onClose}
                      className={cn(
                        "mt-fm-link first:border-t-0",
                        active && "is-current",
                      )}
                    >
                      <span className="mt-fm-left">
                        <span className="mt-fm-lead-arrow" aria-hidden="true">
                          <ArrowSvg size={16} />
                        </span>
                        <span>{item.label}</span>
                      </span>
                      <span className="mt-fm-right">
                        <span className="mt-fm-link-meta">{item.meta}</span>
                        <span className="mt-fm-arrow" aria-hidden="true">
                          <ArrowSvg size={13} />
                        </span>
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      <div className="mt-fm-foot">
        <Link
          href={publicHref("/search")}
          onClick={onClose}
          className="btn-primary"
          style={{ width: "100%" }}
        >
          Book now
        </Link>
        <div className="mt-fm-contact">
          <a href="tel:+63324108821">+63 32 410 8821</a>
          <a href="mailto:desk@movietelle.com">desk@movietelle.com</a>
        </div>
      </div>
    </div>,
    document.body,
  );
}
