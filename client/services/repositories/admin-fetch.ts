let cachedToken: { token: string; expiresAt: number } | null = null;
let inFlightToken: Promise<string | null> | null = null;

export function clearAdminAccessTokenCache() {
  cachedToken = null;
  inFlightToken = null;
}

export async function getAdminBearerToken(): Promise<string | null> {
  if (typeof window === "undefined") {
    return null;
  }

  const now = Date.now();
  if (cachedToken && cachedToken.expiresAt > now + 30_000) {
    return cachedToken.token;
  }

  if (inFlightToken) {
    return inFlightToken;
  }

  inFlightToken = (async () => {
    try {
      const response = await fetch("/api/admin/access-token", {
        credentials: "include",
        cache: "no-store",
        // A redirect here means "not signed in" (e.g. to the sign-in page); do not
        // follow it, or the HTML page arrives as a 200 that is not JSON.
        redirect: "manual",
      });
      if (response.status === 503) {
        return null;
      }
      if (!response.ok) {
        cachedToken = null;
        return null;
      }

      const body = (await response.json().catch(() => null)) as {
        token?: string;
      } | null;
      if (!body?.token) {
        return null;
      }

      cachedToken = {
        token: body.token,
        expiresAt: Date.now() + 4 * 60 * 1000,
      };
      return body.token;
    } finally {
      inFlightToken = null;
    }
  })();

  return inFlightToken;
}

async function fetchWithAuth(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<{ response: Response; hadToken: boolean }> {
  const headers = new Headers(init?.headers);
  const token = await getAdminBearerToken();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  const response = await fetch(input, { ...init, headers });
  return { response, hadToken: Boolean(token) };
}

export async function adminApiFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const { response, hadToken } = await fetchWithAuth(input, init);
  // A cached token can outlive its server-side validity. Drop it and retry
  // once only if we actually sent a token; retrying unauthenticated calls
  // just doubles 401 traffic.
  if (response.status === 401 && hadToken && !(input instanceof Request)) {
    clearAdminAccessTokenCache();
    const retry = await fetchWithAuth(input, init);
    return retry.response;
  }
  return response;
}
