"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useAppData } from "@/components/providers/app-data-provider";
import { useOverlayFocus } from "@/components/ui/overlay-focus";
import { usePublicHrefFromPath } from "@/hooks/use-public-href";
import { cn } from "@/lib/cn";
import { MobileMenuCurtain } from "./mobile-menu-curtain";

type PreviewKey = "Rooms" | "Properties" | "Check-in" | "Host";

interface NavPreviewLink {
  label: string;
  href: string;
}

interface NavPreview {
  kicker: string;
  headline: string;
  description: string;
  href: string;
  links: NavPreviewLink[];
}

const NAV_PREVIEWS: Record<PreviewKey, NavPreview> = {
  Properties: {
    kicker: "Properties",
    headline: "Find your kind of stay",
    description: "Compare locations, room types, and nightly rates.",
    href: "/properties",
    links: [{ label: "Properties", href: "/properties" }],
  },
  Rooms: {
    kicker: "Availability",
    headline: "Rooms for your dates",
    description: "Check open dates, live rates, and instant deposits.",
    href: "/search",
    links: [{ label: "Rooms for your dates", href: "/search" }],
  },
  "Check-in": {
    kicker: "Guest Portal",
    headline: "Self check-in & check-out",
    description: "Verify your ID, get your door PIN, or check out fast.",
    href: "/check-in",
    links: [
      { label: "Self Check-in", href: "/check-in" },
      { label: "Express Check-out", href: "/check-out" },
    ],
  },
  Host: {
    kicker: "Marketplace",
    headline: "Stays from independent hosts",
    description: "Browse verified hosts and book direct on each storefront.",
    href: "/explore",
    links: [
      { label: "Marketplace", href: "/explore" },
      { label: "Stays across all hosts", href: "/explore/search" },
      { label: "Become a host", href: "/become-a-host" },
      { label: "Host sign in", href: "/auth/sign-in" },
    ],
  },
};

function matchesRoute(pathname: string | null, prefixes: string[]): boolean {
  if (!pathname) return false;
  return prefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function SMarkSvg() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 324 706"
      role="img"
      aria-label="MovieTelle S Mark"
    >
      <g fill="currentColor">
        <path d="M240.52,32.25c1.24,1.19,2.36,2.44,3.48,3.75c.49,.52,.98,1.05,1.49,1.59c11.14,12.22,12.28,26.8,11.67,42.62c-.24,4.25-.77,8.43-1.38,12.64c-.13,.9-.26,1.8-.4,2.72c-1.51,9.94-3.79,19.67-6.19,29.43c-.45,1.85-.9,3.7-1.35,5.55c-8.46,34.75-8.46,34.75-14.15,46.96c-.78,1.68-1.51,3.38-2.24,5.09c-2.85,6.52-5.99,12.64-10.01,18.53c-.35,.52-.71,1.04-1.07,1.57c-3.09,4.35-7.04,9.02-12.43,10.3c-3.8,0-5.03-.59-7.94-3c-1-1.87-1-1.87-1-4c1.38-2.5,1.38-2.5,3-5c1.24-3.63,1.17-7.25,1.21-11.05c.03-1.41,.06-2.83,.09-4.25c.04-2.21,.07-4.41,.1-6.61c.11-8.06,.51-15.91,1.94-23.85c.12-.66,.23-1.31,.35-1.98c.98-4.94,2.72-8.31,6.01-12.17c3.51-5.63,2.5-13.91,2.54-20.33c0-.27,0-.27,.01-1.62c.02-2.84,.04-5.68,.05-8.52c0-2.31,.02-4.62,.06-6.93c.49-36.33,.49-36.33-9.36-48.69c-2.2-2.2-4.49-4.16-7-6c.29,.4,.59,.8,.89,1.22c1.27,2.03,2.06,4.02,2.86,6.28c.14,.39,.14,.39,.86,2.34C203,61,203,61,202.08,62.78c-.36,.4-.71,.81-1.08,1.22c-.2-.58-.39-1.16-.59-1.76c-2.69-7.01-6.34-10.63-12.98-14.05c-1.49-.59-2.85-.93-4.43-1.19c-.28-.05-.28-.05-1.73-.29C171.02,45.89,159.88,52.96,152,59c-1.73,1.58-3.33,3.18-4.88,4.93C146,65,146,65,144,65c-.26,.58-.52,1.16-.79,1.76c-1.3,2.41-2.76,4.07-4.65,6.05C113.65,100.13,94.48,139.14,90,176c-.11,.9-.22,1.8-.34,2.73c-2.96,29,2.08,57.03,19.57,80.85c1.74,2.37,3.38,4.8,5.02,7.23c9.75,14.05,21.82,26.52,35.19,37.13c2.32,1.84,4.51,3.8,6.69,5.81c4.81,4.34,9.97,8.2,15.14,12.11c6.49,4.92,12.81,10.02,19.1,15.18c2.26,1.85,4.53,3.67,6.85,5.45c.48,.37,.95,.73,1.44,1.11c1.24,.95,2.48,1.88,3.72,2.81c.53,.53,1.07,1.05,1.62,1.59c0,.99,0,1.98,0,3c-7.01-4.65-13.96-9.38-20.89-14.14c-5.34-3.67-10.71-7.28-16.11-10.86c3.26,4.34,6.96,8,10.94,11.69c.66,.61,1.32,1.23,2,1.86c10.5,9.64,22.08,18.6,34.62,25.45c4.03,2.23,7.66,5,11.36,7.73c2.7,2,5.44,3.95,8.19,5.89C246.46,387.37,258.1,396.48,269,407c.47,.46,.95,.91,1.44,1.39c.45,.43,.89,.87,1.35,1.32c.4,.39,.79,.77,1.2,1.17c1.39,1.54,2.23,3.21,3.01,5.12c.66,0,1.32,0,2,0c.38,.65,.75,1.3,1.14,1.98c2.68,4.6,5.29,8.88,8.98,12.77C289,432,289,432,289,435c.66,0,1.32,0,2,0c7.71,17.18,7.71,17.18,10,25c.33,1.07,.66,2.13,.99,3.2c8.7,28.47,6.18,58.81-2.26,87.1C299,553,299,553,299,556c.99-.99,1.98-1.98,3-3c1.61,20.56-14.36,38.36-26,54c-.42,.57-.84,1.14-1.27,1.73c-5.16,6.96-10.42,13.31-16.73,19.27c-2.41,2.36-4.78,4.75-7.08,7.22c-6.96,7.37-14.87,13.37-23.02,19.38c-1.54,1.13-3.06,2.28-4.58,3.43c-7.92,5.82-16.64,10.4-25.32,14.97c-.65,.34-1.29,.68-1.96,1.03c-21.43,11.12-52.67,20.74-76.73,13.47c-10.6-3.6-21.08-9.19-30.31-15.5c0-.66,0-1.32,0-2c-.66,0-1.32,0-2,0c0-.66,0-1.32,0-2c-.58-.25-1.15-.49-1.75-.75c-2.67-1.48-4.24-2.95-6.25-5.25c0-.66,0-1.32,0-2c-.66,0-1.32,0-2,0c-12.6-19.09-18.6-38.44-22-61c-.11-.68-.21-1.35-.32-2.05c-3.84-27-.37-60.14,11.32-84.95c.15-.32,.15-.32,.92-1.96C72.2,498.96,77.62,489.08,86,480c4.21,.24,7.72,.68,10.85,3.68c4.7,5.39,4.52,11.81,4.34,18.59c-.02,1.51-.04,3.02-.06,4.53c-.02,1.59-.05,3.17-.08,4.76c-.09,5.44-.12,10.89-.13,16.33c0,.54,0,1.07,0,1.62c-.02,17.87,1.85,35.34,7.08,52.49c.18,.61,.36,1.23,.54,1.86c3.96,13.61,10.14,26.14,18.01,37.91c1.32,2.02,2.42,4.05,3.45,6.23c.66,0,1.32,0,2,0c1.16,1.29,1.16,1.29,2.5,3.06c5.4,6.51,12.87,12.07,21.37,13.19c17.1,1.03,34.23-9.5,46.81-20.01c1.35-1.27,2.44-2.58,3.56-4.04c.58-.73,1.16-1.45,1.76-2.2c.66,0,1.32,0,2,0c.26-.57,.52-1.14,.78-1.73c1.33-2.48,2.89-4.38,4.72-6.52c22.83-27.83,33.39-64.02,30.04-99.75c-1.49-13.29-5.46-25.66-12.54-37c-.44-.72-.88-1.44-1.33-2.18C224.62,459.76,216.03,449.5,207,440c-.39-.42-.79-.83-1.2-1.26c-1.19-1.26-2.4-2.5-3.61-3.74c-.36-.37-.72-.75-1.1-1.13c-2.2-2.21-4.29-3.54-7.09-4.87c-3-3.43-3-3.43-3-6c-.66,0-1.32,0-2,0c-.98-.94-1.95-1.88-2.88-2.86c-1.86-1.9-3.93-3.53-5.99-5.2c-.47-.38-.93-.76-1.41-1.15c-2.79-2.26-5.61-4.49-8.45-6.68c-.62-.49-1.25-.97-1.9-1.47c-1.22-.95-2.45-1.9-3.69-2.83c-3.08-2.39-5.4-4.61-7.68-7.81c-2.19-.75-2.19-.75-4-1c0-.66,0-1.32,0-2c-.57-.25-1.13-.49-1.71-.75c-2.64-1.44-4.68-3.27-6.85-5.31c-3.68-3.39-7.44-6.66-11.31-9.81c-.46-.37-.91-.74-1.37-1.12c-2-1.62-3.98-3.17-6.08-4.64c-.55-.45-1.11-.91-1.68-1.37c0-.66,0-1.32,0-2c-.78-.31-1.57-.62-2.37-.94C119,365,119,365,117,364c0-.66,0-1.32,0-2c-.58-.25-1.17-.51-1.77-.77c-2.47-1.36-3.99-2.86-5.92-4.92c-2.8-2.92-5.68-5.44-8.93-7.87c-3.52-2.64-6.17-5.41-8.92-8.81c-2.01-2.24-4.32-3.78-6.8-5.46c-4.37-3.09-7.68-7.3-11.03-11.42c-1.33-1.43-2.55-2.5-4.08-3.67c-2.52-1.96-4.45-4.23-6.36-6.77c-2.56-3.3-5.19-6.47-8-9.56C42.29,288.34,30,272.53,23.71,254.06c-.8-2.32-1.65-4.61-2.51-6.9c-.59-1.68-1.18-3.36-1.76-5.03c-.29-.78-.58-1.55-.88-2.35c-1.78-5.37-1.42-8.52,.66-13.75c2.87-7.45,.5-16.73-1.15-24.25c-2.06-9.62-.47-18,1.56-27.47c.13-.64,.26-1.27,.4-1.93C26.78,140.53,38.12,112.69,57,86c.36-.51,.71-1.03,1.08-1.56C65.56,73.73,74.4,63.39,84.59,55.18c1.4-1.17,2.67-2.41,3.94-3.72C92.86,47.04,97.97,43.55,103,40c.5-.35,.99-.7,1.5-1.06c34.02-23.57,101.1-35.4,136.02-6.69ZM62,567c-4.81,29.26,3.22,63.02,20.46,87.23c1.76,2.33,3.63,4.56,5.54,6.77c.81,.97,1.61,1.94,2.42,2.91c.8,.93,1.59,1.85,2.39,2.78c.36,.42,.72,.84,1.1,1.28c2.19,2.44,3.81,3.6,7.09,4.03c-1.47-3.29-3.44-5.89-5.75-8.62c-19.66-24.09-29.55-56.13-30.11-86.85c-.06-3.32-.31-6.32-1.14-9.53c-.66,0-1.32,0-2,0Z" />
      </g>
    </svg>
  );
}

function ChevronSvg() {
  return (
    <svg
      className="nav-chevron"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}

export function PublicHeader({
  reserveSpace = false,
}: {
  reserveSpace?: boolean;
}) {
  return (
    <Suspense
      fallback={
        reserveSpace ? (
          <div className="h-[60px] min-[901px]:h-[76px]" aria-hidden />
        ) : null
      }
    >
      <PublicHeaderInner reserveSpace={reserveSpace} />
    </Suspense>
  );
}

function PublicHeaderInner({
  reserveSpace = false,
}: {
  reserveSpace?: boolean;
}) {
  const pathname = usePathname();
  const publicHref = usePublicHrefFromPath();
  const { data, ready } = useAppData();
  const isHome = pathname === "/";

  const resolveHref = useCallback(
    (href: string) => {
      if (
        href === "/" ||
        href.startsWith("/explore") ||
        href.startsWith("/become-a-host") ||
        href.startsWith("/check-in") ||
        href.startsWith("/check-out")
      ) {
        return href;
      }
      return publicHref(href);
    },
    [publicHref],
  );
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [hoveredPreview, setHoveredPreview] = useState<PreviewKey | null>(null);
  const lockedScrollYRef = useRef(0);
  const mobileOpenRef = useRef(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    mobileOpenRef.current = mobileOpen;
  }, [mobileOpen]);

  // Sync body[data-nav-tone] for exact V26 CSS rules
  useEffect(() => {
    document.body.setAttribute("data-nav-tone", isHome ? "dark" : "light");
    return () => {
      document.body.removeAttribute("data-nav-tone");
    };
  }, [isHome]);

  // Scroll listener (frozen while mobile menu is open)
  useEffect(() => {
    const updateScroll = () => {
      if (mobileOpenRef.current) return;
      setScrolled(window.scrollY > 44);
    };
    updateScroll();
    window.addEventListener("scroll", updateScroll, { passive: true });
    return () => window.removeEventListener("scroll", updateScroll);
  }, []);

  // The menu and its close button only exist up to 900px wide, so rotating a
  // large phone or widening the window has to close it.
  useEffect(() => {
    const narrow = window.matchMedia("(max-width: 900px)");
    const closeWhenWide = () => {
      if (!narrow.matches) setMobileOpen(false);
    };
    narrow.addEventListener("change", closeWhenWide);
    return () => narrow.removeEventListener("change", closeWhenWide);
  }, []);

  // Hard scroll lock for mobile menu curtain
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;

    if (mobileOpen) {
      lockedScrollYRef.current = window.scrollY;
      html.classList.add("mt-menu-open");
      body.classList.add("mt-menu-open");
      body.style.position = "fixed";
      body.style.top = `-${lockedScrollYRef.current}px`;
      body.style.left = "0";
      body.style.right = "0";
      body.style.width = "100%";
      return;
    }

    if (body.classList.contains("mt-menu-open")) {
      html.classList.remove("mt-menu-open");
      body.classList.remove("mt-menu-open");
      body.style.position = "";
      body.style.top = "";
      body.style.left = "";
      body.style.right = "";
      body.style.width = "";
      window.scrollTo({
        top: lockedScrollYRef.current,
        behavior: "instant" as ScrollBehavior,
      });
    }
  }, [mobileOpen]);

  const closeMobile = useCallback(() => setMobileOpen(false), []);
  const toggleMobile = useCallback(() => setMobileOpen((prev) => !prev), []);

  // Must stay below the scroll lock effect: its body class makes the menu
  // visible, and hidden links can't take focus.
  useOverlayFocus(mobileOpen, closeMobile, menuRef);

  const handleHomeClick = useCallback(() => {
    closeMobile();
    setHoveredPreview(null);
    if (pathname === "/") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [closeMobile, pathname]);

  const preview = hoveredPreview ? NAV_PREVIEWS[hoveredPreview] : null;
  const liveRooms =
    hoveredPreview === "Rooms" ? data.roomTypes.slice(0, 3) : [];
  const liveProperties =
    hoveredPreview === "Properties" ? data.properties.slice(0, 3) : [];

  return (
    <>
      <header
        id="siteHeader"
        data-nav-tone={isHome ? "dark" : "light"}
        className={cn("site-header", scrolled && "is-scrolled")}
      >
        <div
          id="navAnchor"
          className="nav-anchor"
          onMouseLeave={() => setHoveredPreview(null)}
        >
          <div
            id="navShell"
            className={cn("nav-shell", preview && "has-preview")}
          >
            <div className="nav-bar-row">
              <Link
                href="/"
                onClick={handleHomeClick}
                className="brand-link"
                aria-label="MovieTelle home"
              >
                <span className="brand-mark-box">
                  <SMarkSvg />
                </span>
                <span className="brand-wordmark">MovieTelle</span>
              </Link>

              <nav className="nav-links" aria-label="Public site">
                <Link
                  href={resolveHref("/properties")}
                  onMouseEnter={() => setHoveredPreview("Properties")}
                  onClick={() => setHoveredPreview(null)}
                  className={cn(
                    "nav-item",
                    matchesRoute(pathname, ["/properties"]) && "is-current",
                    hoveredPreview === "Properties" && "is-hovered",
                  )}
                >
                  <span>Properties</span>
                  <ChevronSvg />
                </Link>
                <Link
                  href={resolveHref("/search")}
                  onMouseEnter={() => setHoveredPreview("Rooms")}
                  onClick={() => setHoveredPreview(null)}
                  className={cn(
                    "nav-item",
                    matchesRoute(pathname, ["/search", "/book"]) &&
                      "is-current",
                    hoveredPreview === "Rooms" && "is-hovered",
                  )}
                >
                  <span>Availability</span>
                  <ChevronSvg />
                </Link>
                <Link
                  href="/check-in"
                  onMouseEnter={() => setHoveredPreview("Check-in")}
                  onClick={() => setHoveredPreview(null)}
                  className={cn(
                    "nav-item",
                    matchesRoute(pathname, ["/check-in", "/check-out"]) &&
                      "is-current",
                    hoveredPreview === "Check-in" && "is-hovered",
                  )}
                >
                  <span>Check-in</span>
                  <ChevronSvg />
                </Link>
                <Link
                  href="/explore"
                  onMouseEnter={() => setHoveredPreview("Host")}
                  onClick={() => setHoveredPreview(null)}
                  className={cn(
                    "nav-item",
                    matchesRoute(pathname, ["/explore", "/become-a-host"]) &&
                      "is-current",
                    hoveredPreview === "Host" && "is-hovered",
                  )}
                >
                  <span>Marketplace</span>
                  <ChevronSvg />
                </Link>
              </nav>

              <Link
                href={resolveHref("/search")}
                onClick={() => setHoveredPreview(null)}
                className="nav-cta"
              >
                Book now
              </Link>

              <button
                id="mobileMenuBtn"
                type="button"
                className="mobile-menu-btn"
                aria-label={mobileOpen ? "Close menu" : "Open menu"}
                aria-expanded={mobileOpen}
                onClick={toggleMobile}
              >
                <span className="mt-burger" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
              </button>
            </div>

            <div className="nav-preview-wrap" aria-live="polite">
              <div className="nav-preview-overflow">
                <div className="nav-preview-inner">
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="preview-kicker">
                      {preview?.kicker ?? NAV_PREVIEWS.Properties.kicker}
                    </div>
                    <div className="preview-headline">
                      {preview?.headline ?? NAV_PREVIEWS.Properties.headline}
                    </div>
                    <p className="preview-desc">
                      {preview?.description ??
                        NAV_PREVIEWS.Properties.description}
                    </p>
                    {hoveredPreview === "Rooms" ? (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {!ready ? (
                          <span className="text-[11px] opacity-65">
                            Loading live rooms…
                          </span>
                        ) : liveRooms.length > 0 ? (
                          liveRooms.map((rt) => (
                            <Link
                              key={rt.id}
                              href={resolveHref(`/book/${rt.id}`)}
                              onClick={() => setHoveredPreview(null)}
                              className="inline-flex items-center gap-1.5 rounded-full border border-current/15 px-2.5 py-1 text-[11px] font-medium transition-colors hover:border-current/40"
                            >
                              <span>{rt.name}</span>
                              <span className="opacity-70">
                                · ₱{rt.baseRate.toLocaleString()}
                              </span>
                            </Link>
                          ))
                        ) : (
                          <span className="text-[11px] opacity-75">
                            No rooms listed yet — check back soon.
                          </span>
                        )}
                      </div>
                    ) : null}
                    {hoveredPreview === "Properties" ? (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {!ready ? (
                          <span className="text-[11px] opacity-65">
                            Loading live properties…
                          </span>
                        ) : liveProperties.length > 0 ? (
                          liveProperties.map((prop) => (
                            <Link
                              key={prop.id}
                              href={resolveHref(`/properties/${prop.slug}`)}
                              onClick={() => setHoveredPreview(null)}
                              className="inline-flex items-center gap-1.5 rounded-full border border-current/15 px-2.5 py-1 text-[11px] font-medium transition-colors hover:border-current/40"
                            >
                              <span>{prop.name}</span>
                              <span className="opacity-70">· {prop.city}</span>
                            </Link>
                          ))
                        ) : (
                          <span className="text-[11px] opacity-75">
                            No properties listed yet — check back soon.
                          </span>
                        )}
                      </div>
                    ) : null}
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                      {(preview?.links ?? NAV_PREVIEWS.Properties.links).map(
                        (item) => (
                          <Link
                            key={item.href}
                            href={resolveHref(item.href)}
                            onClick={
                              item.href === "/"
                                ? handleHomeClick
                                : () => setHoveredPreview(null)
                            }
                            className="preview-cta"
                          >
                            <span>{item.label}</span>
                            <svg
                              width="14"
                              height="14"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <path d="m9 18 6-6-6-6" />
                            </svg>
                          </Link>
                        ),
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </header>

      <MobileMenuCurtain
        panelRef={menuRef}
        open={mobileOpen}
        pathname={pathname}
        onClose={closeMobile}
      />

      {reserveSpace && !isHome ? (
        <div className="h-[76px] min-[901px]:h-[104px]" aria-hidden />
      ) : null}
    </>
  );
}
