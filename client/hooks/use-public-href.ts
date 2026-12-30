"use client";

import { publicSiteBase } from "@/lib/public-site-path";
import { usePathname } from "next/navigation";
import { useCallback } from "react";

function publicHref(path: string): string {
  return path.startsWith("/") ? path : `/${path}`;
}

/** Links to public pages. */
export function usePublicHref() {
  return publicHref;
}

/** For the public header and footer. Call only under `<Suspense>`. */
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
