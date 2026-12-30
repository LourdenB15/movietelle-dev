# Repository Guidelines

## Project Overview

Movietelle is a multi-tenant short-term rental operations platform: a marketplace and host storefronts, public booking, guest self check-in/check-out, and host/platform staff desks. The repo is an **npm workspaces** monorepo (`client` + `server`) with a **Next.js 16** frontend and an **Express + Postgres** API on **Neon** (Auth, object storage, Functions, etc.). The client talks to the API via `NEXT_PUBLIC_API_URL` (default `http://localhost:3001`).

## Architecture & Data Flow

```text
Browser (Next.js client)
 └─ httpMovietelleApi (+ adminApiFetch Bearer) → Express :3001 → Neon Postgres / S3
     AppDataProvider hydrates from GET /api/snapshot and persists desk/guest flows via the API.
```

- **Route groups** (`client/app/`): `(public)` booking site (`/`, `/properties`, `/search`, `/book/[roomId]`), `(guest)` check-in/out (`/check-in`, `/check-out`), `(admin)` staff workspace under `/admin/*` (including `/admin/platform` and `/admin/platform/listings`), and `auth/` (`/auth/sign-in`, `/auth/sign-up` with host onboarding). Each uses its own shell under `client/components/layout/{public,guest,admin}/`.
- **API surface** (`server/src/app.ts`): guest under `/api/guest/*`, public marketplace/catalog under `/api/public/*`, admin read `GET /api/snapshot`, paginated `GET /api/admin/lists/*`, admin CRUD `PUT/PATCH /api/admin/*`, organization/membership routes under `/api/admin/{organizations,organization,memberships,marketplace}/*`, staff transitions `/api/staff/reservations/:id/*` (including `approve`, `reject-identity`, `release-access`, `id-document`), staff profile `/api/admin/staff-profile`, diagnostics `GET /api/neon/{config,smoke}`.
- **Contract boundary:** `client/services/contracts.ts` defines `MovietelleApi`; `client/services/api.ts` exports `httpMovietelleApi`.
- **UI state:** `AppDataProvider` (`client/components/providers/app-data-provider.tsx`) owns `AppData` via `applyAction` in `client/services/app-data/store.ts`. It hydrates from `GET /api/snapshot` and persists guest registration/checkout, staff desk actions, booking checkout, and admin CRUD through the API.
- **Selectors:** `client/services/selectors.ts` (`accessEligibility`, `filterReservations`, enrichment) — prefer these over ad hoc joins in UI.
- **Staff lifecycle** is mirrored server-side with **409** guards (`server/src/routes/staff-reservations.ts`) matching drawer guards in `reservation-detail-drawer.tsx`.
- **Auth & tenancy:** Neon Auth on Next (`client/lib/auth/`, `proxy.ts`) mints JWTs for Express; `requireAdminAuth` in `server/src/middleware/admin-auth.ts` always verifies Bearer JWTs (`iss`/`aud` = auth URL **origin**). The `(admin)` layout requires a session. Requests then resolve an organization from the account's membership, or from `X-Organization-Slug` when sent (`requireOrganization`) and check `organization_members` role `owner`/`admin`/`staff` (`requireOrganizationMembership`, `requireOrganizationRole`); `PLATFORM_ADMIN_USER_IDS` gates the platform listing-review desk, but organization-scoped routes still require membership. API boot calls `validateDeploymentAuth()` in `server/src/admin-auth-config.ts`.

## MVC Layering (strict)

Dependencies flow one way: **View → Controller → Model** (Model contains a **Repository** sublayer for data access). No layer imports upward.

| Layer          | Client                                                                                                                                                                   | Server                                                                                                                                                           |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Model**      | `types/domain.ts` (types), `services/contracts.ts`, `services/repositories/*` (API data access), `services/app-data/*` (client state), `services/selectors.ts` (queries) | `repositories/*` (SQL/persistence), `db/*`, and domain services in `booking/`, `tenancy/`, `guest/`, `public/`, `admin/`, `settings/`, `staff/` (business rules) |
| **Controller** | `controllers/*` (request functions), `hooks/*` (React Query/list hooks), `components/providers/*` (AppDataProvider, live sync, org scope)                                | `routes/*` (thin: parse/validate input → call a service → map result to HTTP status/body), `middleware/*`                                                        |
| **View**       | `components/**` (except `providers/`), `app/**/page.tsx` composition                                                                                                     | — (JSON responses only)                                                                                                                                          |

Rules:

- Views never import the model layer directly: no `@/services/**` or `@/types/**` from `client/components/**` (except `components/providers/**`) or `client/app/**/*.tsx` (enforced by oxlint `no-restricted-imports` in `client/.oxlintrc.json`). Views call controllers (`@/controllers/*`, `@/hooks/*`, hooks/context from providers) and receive data via props/context.
- **Repository layer owns data access.** On the server, `repositories/*` owns all SQL, `pool.query`, `client.query`, and `withTransaction`; routes and domain services never import `db*` or issue SQL (enforced by oxlint `no-restricted-imports` in `server/.oxlintrc.json`). On the client, only `services/repositories/*` calls `fetch`; controllers, hooks, providers, and views call through that layer (enforced by oxlint `no-restricted-globals` and `no-restricted-imports` in `client/.oxlintrc.json`). Policy helpers stay with their domain (e.g. role checks in `tenancy/organization-members.ts`, ownership in `tenancy/resource-ownership.ts`). Services return typed result unions; routes map them to status codes and messages.
- Cross-layer calls use the contract boundary (`contracts.ts` ↔ Express routes), never ad hoc fetches from views.

## Key Directories

| Path                       | Purpose                                                                                             |
| -------------------------- | --------------------------------------------------------------------------------------------------- |
| `client/app/`              | App Router pages (Server Components by default)                                                     |
| `client/components/`       | Client UI views: feature views, `ui/` primitives (no shadcn), layouts; `providers/` are controllers |
| `client/controllers/`      | Client controllers: request functions views call instead of `services/repositories/*` directly      |
| `client/hooks/`            | Controller hooks (React Query, lists, org slug, today)                                              |
| `client/services/`         | Model: `contracts.ts`, `repositories/` (API data access), `app-data/`, `booking/`, `selectors.ts`   |
| `client/types/domain.ts`   | Canonical domain types (`AppData`, reservations, registrations)                                     |
| `server/src/routes/`       | Express routers (guest, public, admin, org/membership, staff, snapshot)                             |
| `server/src/repositories/` | SQL/persistence repositories called by domain services                                              |
| `server/src/tenancy/`      | Organization resolution, membership roles, listing status, ownership                                |
| `server/src/db/`           | Pool, migrations runner, startup `prepare.ts`                                                       |
| `server/migrations/`       | Numbered SQL schema (`001_*`…`021_*`)                                                               |
| `server/neon.ts`           | Neon IaC — deploy only from `server/`                                                               |

## Development Commands

Run from **repository root** unless noted.

```sh
npm install
npm run dev              # client :3000 + server :3001
npm run dev:client
npm run dev:server       # tsx watch; needs server/.env.local after neon deploy
npm run migrate          # apply pending server/migrations without starting HTTP

npm run build            # both workspaces
npm run lint             # oxlint per workspace
npm run typecheck
npm run format           # biome write (root)
npm run format:check
npm test                 # server unit + DB integration tests (needs DATABASE_URL)
npm run check            # lint + format:check + typecheck + test
```

**Server + Neon**

```sh
cd server
neon deploy              # refresh server/.env.local
npm run build && npm run start
curl http://localhost:3001/api/neon/smoke
```

## Code Conventions & Common Patterns

- **Formatting:** Biome formatter (root `biome.json`, 2 spaces, width 80, double quotes); run `format` / `format:check` from repo root only. **Lint:** oxlint per workspace (`client/.oxlintrc.json`, `server/.oxlintrc.json` extend `oxlint.base.json`); Biome linter disabled at root.
- **Naming:** `kebab-case` files; React components PascalCase; API types in `contracts.ts` / `domain.ts`.
- **Commits:** Only when the user asks. Use [Conventional Commits](https://www.conventionalcommits.org/): `type(scope): short imperative summary` — e.g. `feat(api): …`, `fix(client): …`, `docs: …`, `chore(tooling): …`. Do not add commit bodies or `Co-authored-by` trailers unless the user requests them. Full notes: [`CONTRIBUTING.md`](./CONTRIBUTING.md#commit-messages).
- **Next.js:** Pages in `app/**/page.tsx` stay Server Components; add `"use client"` only on interactive modules. Read Next 16 rules in `client/AGENTS.md` (generated block — don’t strip in dev).
- **Imports:** Client uses `@/*` → `client/*`. Server is **ESM** (`"type": "module"`): use **`.js` extensions** in TypeScript imports (e.g. `import app from "./app.js"`).
- **Errors (guest API):** HTTP client throws `Error` with **`code`**: `not_found` \| `expired` \| `invalid` (`http/movietelle-api.ts`, `booking-errors.ts`). Staff API returns `{ error: { message } }` and **409** for invalid transitions.
- **State:** No Redux; reducer + context. Client persist keys: `movietelle:registration-draft:${token}`, `movietelle:selected-property:v1`.
- **UI primitives:** Custom only in `client/components/ui/` — reuse `Button`/`buttonStyles`, `DataEmptyState`, `ListErrorState`, `PageSkeleton`, and `Dialog`/`Drawer` (portaled to `document.body`, with `useOverlayFocus`).
- **Time:** Use `TodayProvider` / mount-time reads; avoid `new Date()` during prerender (Cache Components).

## Important Files

| File                                                | Role                                  |
| --------------------------------------------------- | ------------------------------------- |
| `client/app/layout.tsx`                             | Root layout → `AppProviders`          |
| `client/services/api.ts`                            | HTTP API facade                       |
| `client/services/repositories/movietelle-api.ts`    | Express client                        |
| `client/components/providers/app-data-provider.tsx` | App data hub                          |
| `client/proxy.ts`                                   | Staff route protection (Neon Auth)    |
| `server/src/index.ts`                               | Server entry: env, migrate, listen    |
| `server/src/env.ts`                                 | `parseEnv(neon.ts)` typed credentials |
| `server/src/middleware/admin-auth.ts`               | Bearer JWT verification               |
| `server/src/tenancy/membership.ts`                  | Organization resolution + role checks |
| `package.json` (root)                               | Workspace scripts                     |
| `client/.env.example` / `server/.env.example`       | Env templates                         |

## Runtime / Tooling Preferences

- **Runtime:** **Node** (no Bun). Use **≥20.19.0** for Neon packages and Next 16; npm **workspaces** + `package-lock.json` (no pnpm/yarn).
- **Client:** Next **16.4.6**, Turbopack dev, `cacheComponents` + `partialPrefetching` in `next.config.ts`.
- **Server:** TypeScript compile to `server/dist/`; run `node dist/src/index.js`. Env loaded from **`server/.env.local`** only (`load-env.ts`).
- **Neon CLI:** **Only** under `server/` (`neon.ts`, `.neon`). Never commit `.env.local`.
- **Auth:** Copy `NEON_AUTH_BASE_URL` to client; set `NEON_AUTH_COOKIE_SECRET` (32+ chars). Server needs `NEON_AUTH_*` from `neon deploy` (JWKS for API verification). Admin requests resolve the tenant from the authenticated user's membership; the client doesn't send `X-Organization-Slug`, but the API still accepts it. One hosted multi-tenant deployment, no tenant-slug env vars; headerless public requests are platform-level (catalog aggregates all hosts, booking/guest derive org from the record).

## Testing & QA

| Layer             | Tool           | Notes                                                                |
| ----------------- | -------------- | -------------------------------------------------------------------- |
| Type safety       | `tsc --noEmit` | Both workspaces                                                      |
| Lint              | oxlint         | Both workspaces                                                      |
| Unit tests        | `node --test`  | Server (`src/**/*.test.ts`)                                          |
| Integration tests | `node --test`  | Server HTTP/DB suites (`*.integration.test.ts`); need `DATABASE_URL` |
| API smoke         | Manual / curl  | `GET /api/neon/smoke`, guest/staff routes with server running        |

- **No** Jest/Vitest/Playwright suite. **`npm run check`** (which includes `npm test`) is the automated gate; browser QA is manual/local (no GitHub Actions in repo). Integration tests run serially against the configured Neon database and fail fast without `DATABASE_URL`.

No demo/seed data is created on boot. `GET /api/snapshot` returns Postgres
rows only, so create properties/rooms/reservations via the admin API first.

### Further reading

- `README.md` — onboarding and limitations
- `CONTRIBUTING.md` — contributor setup, `npm run check`, commits, and PR expectations
