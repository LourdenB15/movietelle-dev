import type { AppData } from "@/types/domain";
import { organizationRequestHeaders } from "@/services/repositories/organization-headers";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ??
  "http://localhost:3001";

export async function httpGetPublicCatalog(
  organizationSlug?: string | null,
): Promise<AppData> {
  const response = await fetch(`${API_BASE}/api/public/catalog`, {
    headers: organizationRequestHeaders(organizationSlug),
  });
  if (!response.ok) {
    throw new Error("Unable to load booking catalog.");
  }
  return (await response.json()) as AppData;
}
