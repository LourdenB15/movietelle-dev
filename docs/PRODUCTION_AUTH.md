# Production authentication

Movietelle uses **Neon Auth** on the Next.js app for staff sign-in and **Bearer JWTs** on the Express API for admin reads and writes. Guest routes stay public. **Neon Auth is required** in every environment (local, staging, production).

## Required environment variables

| Variable                  | Workspace                            | Purpose                                                              |
| ------------------------- | ------------------------------------ | -------------------------------------------------------------------- |
| `NEON_AUTH_BASE_URL`      | client + server (from `neon deploy`) | Auth service URL for cookies and JWT `iss`/`aud`                     |
| `NEON_AUTH_COOKIE_SECRET` | client                               | 32+ character secret for session cookies (`openssl rand -base64 32`) |
| `NEON_AUTH_JWKS_URL`      | server (from `neon deploy`)          | JWKS endpoint for API token verification                             |
| `AUTH_RATE_LIMIT_SECRET`  | client + server                      | Same random 32+ character HMAC key for shared login limits           |
| `CORS_ORIGIN`             | server                               | Deployed Next.js origin (scheme + host, no trailing slash)           |

Templates: `client/.env.example`, `server/.env.example`.

The API refuses to start without `NEON_AUTH_BASE_URL` and `NEON_AUTH_JWKS_URL`. Staff routes on Next.js refuse to run without `NEON_AUTH_BASE_URL` and `NEON_AUTH_COOKIE_SECRET`. All `/api/snapshot`, `/api/staff/*`, and `/api/admin/*` routes require a valid Bearer JWT.

## Sign-in brute-force protection

Email/password sign-in is limited to **3 failed attempts in 15 minutes**, followed by a **5-minute cooldown**. Enforcement state is stored in Postgres, shared across Next.js instances, and the auth proxy fails closed in production if it cannot reach the limiter. The internal Express endpoint accepts only timestamped HMAC-signed requests.

Set one random value of at least 32 characters as `AUTH_RATE_LIMIT_SECRET` in **both** `client/.env.local` and `server/.env.local` (and both production service environments). Generate it with `openssl rand -base64 32`. Do not prefix it with `NEXT_PUBLIC_` or expose it to browsers. The server migration creates the backing table during normal startup/migration.

This policy protects sign-ins that pass through the Movietelle Next.js auth proxy. Neon Auth's hosted URL remains independently reachable; this repository's documented Neon Auth management API does not expose a custom per-account rate-limit setting. For complete protection, enable upstream/provider or edge-level rate limiting as well, and ensure deployed clients use the app proxy.

## Public booking and guest limits

These routes need no sign-in, so the API limits them per IP address (IPv6 per /56 block) and answers `429` when a limit is reached.

| Limit                                | Default        | Setting                      |
| ------------------------------------ | -------------- | ---------------------------- |
| Checkouts started                    | 10 per 15 min  | `BOOKING_BEGIN_LIMIT_PER_IP` |
| All `/api/public/booking/*` requests | 120 per 15 min | fixed                        |
| All `/api/guest/*` requests          | 300 per 15 min | fixed                        |
| Wrong guest links or booking codes   | 20 per 15 min  | fixed                        |
| Rooms on hold at once, per IP        | 2              | `BOOKING_MAX_HOLDS_PER_IP`   |
| Rooms on hold at once, per email     | 2              | fixed                        |

Hold caps are counted in Postgres and apply across all API instances. Request limits are kept in memory, so each instance counts separately and a restart resets them.

Set `TRUST_PROXY_HOPS` to the number of reverse proxies in front of the API. If it is too low, all visitors share one limit; if it is too high, visitors can fake their address and avoid the limits.

## Organizations, roles, and platform admins

Every admin request resolves an organization (tenant) and then checks the
caller's membership in it.

- **Tenant resolution:** the API uses the authenticated user's organization
  (their earliest membership) unless the request names one with
  `X-Organization-Slug`. The client doesn't send that header. There is no
  tenant-slug env var (single hosted multi-tenant deployment). Public requests
  without the header are platform-level: the public catalog aggregates all hosts, and
  booking/guest routes derive the organization from the record accessed.
- **Membership roles:** `organization_members.role` is `owner`, `admin`, or
  `staff` (ranked in that order). Routes require a minimum role;
  `/api/admin/*`, `/api/snapshot`, and `/api/staff/*` require membership, and
  owner-only actions include managing owner/admin members.
- **Invites:** a pending invite is claimed on the first authorized request,
  but only when the JWT's `emailVerified` is true (see below).
- **Platform admins:** `PLATFORM_ADMIN_USER_IDS` (comma-separated Neon Auth user
  IDs) may use the cross-host platform listing review desk. They still need an
  organization membership to open a host workspace. Leave it empty outside
  platform operations.

## Trusted domains (Neon Auth)

Auth only redirects to origins on the branch allowlist. Register every app URL before staff use it:

```sh
cd server
neon neon-auth domain list
neon neon-auth domain add https://app.example.com
neon neon-auth domain add https://staging.example.com
```

- Include `https://` and omit a trailing slash.
- Add **each** Vercel/host preview origin you use for staff sign-in.
- Localhost ports are allowed by default on many branches; if sign-in fails locally with `invalid domain`, run `neon neon-auth domain allow-localhost get` and enable if needed.

Docs: [Configure domains](https://neon.com/docs/auth/guides/configure-domains.md)

Social OAuth redirect URIs use `{NEON_AUTH_BASE_URL}/callback/{provider}`; app landing URLs must still be trusted domains.

## Custom SMTP (production email)

Neon Auth sends verification, OTP, magic-link, and password-reset mail. Shared SMTP (`auth@mail.myneon.app`) is fine for development. **Production** requires custom SMTP so your domain sends mail and magic links work reliably.

Follow the Neon Auth production checklist: [Production checklist](https://neon.com/docs/auth/production-checklist.md)

Configure SMTP for the branch in the Neon Console (Auth → Email) or via the Neon API/CLI for your project.

## Verified email for team invites

Neon Auth issues Better Auth JWTs whose user claims include `email` and
`emailVerified`. The Express API accepts a pending organization invite only
when `emailVerified` is `true`; an authenticated but unverified user keeps any
existing membership but cannot claim a new invite. Ensure email verification is
enabled for the branch and that production SMTP is configured before relying on
team invites.

## Deploy checklist

1. `cd server && neon deploy` — refresh `server/.env.local`.
2. Copy `NEON_AUTH_BASE_URL` to `client/.env.local`; set `NEON_AUTH_COOKIE_SECRET` (32+ chars).
3. Generate one `AUTH_RATE_LIMIT_SECRET` and set the exact same value in the client and API service environments.
4. Set `CORS_ORIGIN` to the live client URL and `NODE_ENV=production` on the API host.
5. Set `TRUST_PROXY_HOPS` to the number of reverse proxies in front of the API.
6. Set `PLATFORM_ADMIN_USER_IDS` only if platform operators need cross-tenant access.
7. Register trusted domains for the client origin(s).
8. Configure custom SMTP before relying on email verification or magic links.
9. Smoke test: three failed sign-ins for one email should trigger 429 and a 5-minute countdown; the shared API status should survive Next.js restarts.
10. Confirm upstream/edge protection also covers direct requests to the hosted Neon Auth URL.

## OAuth providers (optional)

Google/GitHub shared credentials are for development. Production social login needs your own OAuth app credentials. See [Setup OAuth](https://neon.com/docs/auth/guides/setup-oauth.md).
