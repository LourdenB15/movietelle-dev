"use client";

/**
 * Retained for layout composition compatibility. Public catalog hydration is
 * already handled inside `AppDataProvider`, so this component intentionally avoids triggering a
 * duplicate `/api/public/catalog` request on mount or host navigation.
 */
export function PublicHostCatalogSync() {
  return null;
}
