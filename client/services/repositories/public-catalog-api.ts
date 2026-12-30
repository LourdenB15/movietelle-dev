import type { AppData } from "@/types/domain";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ??
  "http://localhost:3001";

export async function httpGetPublicCatalog(): Promise<AppData> {
  const response = await fetch(`${API_BASE}/api/public/catalog`);
  if (!response.ok) {
    throw new Error("Unable to load booking catalog.");
  }
  return (await response.json()) as AppData;
}
