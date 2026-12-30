"use client";

import { useOrganizationScope } from "@/components/providers/organization-provider";
import { publicSiteBase } from "@/lib/public-site-path";
import { usePathname } from "next/navigation";
import { useCallback } from "react";

/** Host-scoped links when rendered inside `HostSlugScope`; otherwise global paths. */
export function usePublicHref() {
  const { publicBasePath } = useOrganizationScope();
  return useCallback(
    (path: string) => {
      const normalized = path.startsWith("/") ? path : `/${path}`;
      return `${publicBasePath}${normalized}`;
    },
    [publicBasePath],
  );
}

/** For chrome outside `HostSlugScope` (e.g. public header). Call only under `<Suspense>`. */
export function usePublicHrefFromPath() {
  const pathname = usePathname() ?? "";
  const base = publicSiteBase(pathname);
  return useCallback(
    (path: string) => {
      const normalized = path.startsWith("/") ? path : `/${path}`;
      return `${base}${normalized}`;
    },
    [base],
  );
}
