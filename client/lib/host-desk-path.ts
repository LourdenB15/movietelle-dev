const LEGACY_STAFF_PREFIXES = [
  "/dashboard",
  "/reservations",
  "/guests",
  "/payments",
  "/rooms",
  "/calendar",
  "/settings",
  "/admin",
  "/platform",
] as const;

const HOST_SLUG_PATTERN = /^\/hosts\/([^/]+)(?:\/|$)/;

export function parseHostSlugFromPathname(pathname: string): string | null {
  const match = pathname.match(HOST_SLUG_PATTERN);
  if (!match?.[1]) {
    return null;
  }
  try {
    return decodeURIComponent(match[1]).trim().toLowerCase();
  } catch {
    return null;
  }
}

export function hostDeskHref(deskPath: string): string {
  const normalized = deskPath.startsWith("/") ? deskPath : `/${deskPath}`;
  if (normalized === "/admin" || normalized.startsWith("/admin/")) {
    return normalized;
  }
  return `/admin${normalized}`;
}

export function isHostDeskPathname(pathname: string): boolean {
  const match = pathname.match(HOST_SLUG_PATTERN);
  if (!match?.[1]) {
    return false;
  }
  const prefixLength = `/hosts/${match[1]}`.length;
  const rest = pathname.slice(prefixLength);
  if (!rest || rest === "/") {
    return false;
  }
  return LEGACY_STAFF_PREFIXES.some(
    (prefix) => rest === prefix || rest.startsWith(`${prefix}/`),
  );
}

export function isLegacyStaffPathname(pathname: string): boolean {
  return LEGACY_STAFF_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export function isStaffWorkspacePathname(pathname: string): boolean {
  return isHostDeskPathname(pathname) || isLegacyStaffPathname(pathname);
}

export function isPlatformOnlyDeskPathname(pathname: string): boolean {
  if (parseHostSlugFromPathname(pathname)) {
    return false;
  }
  return pathname === "/platform" || pathname.startsWith("/platform/");
}
