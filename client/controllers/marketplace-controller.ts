import {
  httpGetHostReviews,
  httpGetMarketplaceHost,
  httpListMarketplaceHosts,
  type HostReviewSummary,
  type MarketplaceHost,
} from "@/services/repositories/marketplace-api";
import {
  httpSearchMarketplaceStays,
  type MarketplaceSearchResult,
} from "@/services/repositories/marketplace-search-api";

export type { HostReviewSummary, MarketplaceHost, MarketplaceSearchResult };

export function listMarketplaceHosts(): Promise<MarketplaceHost[]> {
  return httpListMarketplaceHosts();
}

export function getMarketplaceHost(
  slug: string,
): Promise<MarketplaceHost | null> {
  return httpGetMarketplaceHost(slug);
}

export function searchMarketplaceStays(
  input: Parameters<typeof httpSearchMarketplaceStays>[0],
): Promise<MarketplaceSearchResult[]> {
  return httpSearchMarketplaceStays(input);
}

export function getHostReviews(slug: string): Promise<HostReviewSummary> {
  return httpGetHostReviews(slug);
}
