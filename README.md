# Movietelle

Movietelle is a short-term rental operations platform centered on a public
booking website, digital guest self check-in, and staff operations. This
repository contains a Next.js frontend and an Express + TypeScript API backed
by [Neon](https://neon.tech) (Postgres, Auth, object storage, and related
services). The client reads and writes through the Express API.

## Workspaces

| Workspace                        | Description                                |
| -------------------------------- | ------------------------------------------ |
| [`@movietelle/client`](./client) | Next.js App Router frontend                |
| [`@movietelle/server`](./server) | Express API, Postgres migrations, Neon IaC |

## Getting started

```sh
npm install
npm run dev
```

`npm run dev` starts both workspaces. To run only the frontend:

```sh
npm run dev:client
```

Open <http://localhost:3000> (API default <http://localhost:3001>). The root page
is the customer-facing booking website; staff tools live under the dashboard and
guest self check-in remains at `/check-in`.

### API URL

The client calls the Express API at `http://localhost:3001` via
`NEXT_PUBLIC_API_URL` (see `client/.env.example`).

Copy `client/.env.example` → `client/.env.local` and `server/.env.example` →
`server/.env.local`. Neon branch credentials are written to `server/.env.local`
when you run `neon deploy` from `server/`.

Staff sign-in uses Neon Auth on the Next.js app (required). Copy
`NEON_AUTH_BASE_URL` from `server/.env.local` into `client/.env.local`, and
generate a `NEON_AUTH_COOKIE_SECRET` (32+ characters). The API always verifies
Bearer JWTs on admin routes. For production domains, SMTP, and env defaults,
see [`docs/PRODUCTION_AUTH.md`](./docs/PRODUCTION_AUTH.md).

With HTTP mode, staff desks can subscribe to live reservation queue changes via
Neon Realtime: set `NEXT_PUBLIC_NEON_REALTIME_URL` in `client/.env.local` to the
same WebSocket URL as `NEON_REALTIME_URL` on the API (from `neon deploy`). The
client calls `POST /api/admin/realtime/admin-queues/seal` with the staff JWT and
refreshes `GET /api/snapshot` when the sealed query changes.

## Root scripts

- `npm run dev` — run both workspaces in development mode
- `npm run dev:client` / `npm run dev:server` — run a single workspace
- `npm run build` — build all workspaces
- `npm run lint` — lint all workspaces with oxlint
- `npm run format` / `npm run format:check` — format or check with Biome
- `npm run typecheck` — type-check all workspaces
- `npm run migrate` — apply pending Postgres migrations without starting HTTP
- `npm test` — server unit tests plus DB integration tests (needs `DATABASE_URL`)
- `npm run check` — lint, check formatting, type-check, and test

## Frontend architecture

```text
client/
├── app/
│   ├── (public)/                # Booking site and host onboarding
│   ├── (guest)/                 # Guest self check-in and check-out portal
│   ├── (admin)/                 # Staff workspace under `/admin/*` and `/admin/platform`
│   ├── auth/                    # Staff sign-in / sign-up
│   ├── api/                     # Neon Auth proxy + admin access-token bridge
│   ├── globals.css              # Tailwind v4 theme + global styles
│   └── layout.tsx               # Root layout and providers
├── components/
│   ├── layout/
│   │   ├── admin/               # Sidebar, nav, header, menu, switcher, mobile
│   │   ├── public/              # Public header, content, footer
│   │   ├── guest/               # Header, content, footer
│   │   └── ...                  # Search, page header, brand, nav config
│   ├── providers/               # Toast, app data, property filter, workspace hydration, today
│   ├── public/                  # Booking search, property cards, checkout, confirmation, host views
│   ├── platform/                # Platform listing review components
│   ├── ui/                      # Custom UI primitives (no component library)
│   └── ...                      # Feature-specific dashboard, guest, admin, host components
├── hooks/                       # Today, pagination, useServerList, hold countdown, host/public href
├── lib/                         # Formatting, dates, class utilities, auth helpers, useMounted
├── services/
│   ├── booking/                 # Availability, pricing, holds/attempts, payment boundary
│   ├── contracts.ts             # MovietelleApi contract (guest + staff + snapshot)
│   ├── http/                    # API clients: movietelle, lists, marketplace, memberships,
│   │                            #   organizations, public catalog, JWT, ID upload
│   ├── app-data/                # Client reducer (cache over API snapshot)
├── lib/auth/                    # Neon Auth client/server helpers (staff sign-in)
├── proxy.ts                     # Staff route protection for Neon Auth
├── types/domain.ts              # Domain interfaces
```

```text
server/
├── neon.ts                      # Neon IaC (postgres, auth, storage, realtime)
├── migrations/                  # SQL migrations (guest core schema, registrations)
├── src/routes/                  # Guest, snapshot, staff, admin lists, admin CRUD
├── src/admin/                   # Paginated list queries, stay patch merge
├── src/middleware/admin-auth.ts # Bearer JWT verification (Neon Auth JWKS)
└── src/neon-services.ts         # Service smoke helpers used by GET /api/neon/smoke
```

All pages are Server Components; interactivity lives in imported Client
Components. The public booking website uses one `PublicShell`, the guest portal
uses `GuestShell`, and staff routes use `AdminShell`. `PageHeader` is the shared
heading for staff views.

Reusable UI primitives (buttons, inputs, dialogs, drawers, tables, tabs,
badges, toasts, tooltips, form controls, `DataEmptyState`, `ListErrorState`,
and `Skeleton`/`PageSkeleton`) live in
`components/ui/`. Use `buttonStyles` from `components/ui/button.tsx` for link
buttons.

## Design system

Tokens are defined in `client/app/globals.css` and exposed through Tailwind v4
utilities:

| Token          | Value     | Utility examples             |
| -------------- | --------- | ---------------------------- |
| Primary        | `#D2A09F` | `bg-primary`, `text-primary` |
| Secondary      | `#B88E8D` | `text-secondary`             |
| Background     | `#FAF7F2` | `bg-canvas`                  |
| Surface        | `#FFFFFF` | `bg-surface`                 |
| Primary text   | `#1C1717` | `text-ink`                   |
| Secondary text | `#6E6260` | `text-muted`                 |
| Border         | `#E8E0DC` | `border-line`                |
| Success        | `#38845B` | `text-success`               |
| Warning        | `#C28A3D` | `text-warning`               |
| Error          | `#C45D55` | `text-danger`                |

Typography uses Montserrat (brand), Playfair Display (headings), and Inter
(body). Component styles favor
subtle borders, restrained shadows, 8px control radii, 12px card radii, and a
consistent 4px spacing rhythm.

## Runtime behavior

- No seed data ships with the app. `GET /api/snapshot` is built only from
  Postgres rows, so a fresh database starts empty until staff create properties,
  rooms, and reservations through the admin API.
- `AppDataProvider` hydrates from `GET /api/snapshot` and persists guest
  registration, check-out, public booking checkout, staff desk actions, and
  admin CRUD through the Express API (`movietelleApi` → `httpMovietelleApi`).
- Time-dependent values are read after mount through `TodayProvider` because
  Next.js 16 Cache Components rejects `new Date()` during prerendering.
- Registration completion never marks a guest as checked in. Arrival
  confirmation, check-in activation, and check-out are separate staff actions.
- Public checkout creates a `BookingAttempt` and temporary `BookingHold` before
  payment; a `Reservation` is written only after payment succeeds. Failed or
  cancelled payments release the hold and leave no reservation.
- Public availability is calculated from overlapping confirmed reservations,
  active holds, and date-based room blocks. Room status and booking lifecycle
  are separate concepts.
- New public bookings, payments, and refund transactions persist via the API
  and appear in the staff reservations, calendar, and payments views.
- Marketplace visibility is enforced on the server: a host must be an approved
  listing, a property must be published (`approved`), and booking checkout
  requires both. Public search only returns visible hosts and properties.
- Guests can leave an optional review at check-out; host reviews feed storefront
  ratings and the computed “Verified host” badge.
- Access release is gated by registration status, identity review, property
  release conditions, and staff confirmation (`accessEligibility` on the server).

## Public booking workflows

- `/` is the customer-facing landing page with property highlights and a
  date/party availability search.
- `/auth/sign-up` includes host workspace onboarding (company/brand name and
  optional tagline), creating a `pending` marketplace listing alongside the
  user account. Signed-in users visiting `/auth/sign-in` or `/auth/sign-up`
  redirect to `/admin/dashboard`.
- `/properties` and `/properties/[slug]` browse the default workspace
  collection, room types, amenities, house rules, and property contact details.
- `/search` compares room types for the selected dates and party size, including
  capacity, nightly rate, taxes, deposit, and availability.
- `/book/[roomId]` collects guest details, payment option, and processes
  payment method. It shows a persisted hold countdown and supports successful,
  failed, cancelled, and refreshed payment attempts without duplicate bookings.
- `/booking/confirmation/[token]` shows the booking reference, assigned physical
  room, pricing/payment snapshots, remaining balance, cancellation policy, and
  the private guest portal link.
- Deposit policy, hold duration, tax rate, and cancellation policy are editable
  in `/settings`; confirmed reservations keep the snapshot captured at booking
  time.

## Guest workflows

- `/check-in` verifies a booking reference and email before revealing any
  booking details.
- `/check-in/[token]` runs the five-step registration with React Hook Form,
  Zod, save/resume drafts in `localStorage`, and a submission confirmation.
- `/check-out/[token]` records departure after a two-item checklist.
- Registration, arrival confirmation, manual access release, and check-out are
  distinct events. UI validation never replaces server authorization.

## Multi-tenant host platform

- Each host is an `organization` with a unique slug. Admin requests resolve it
  from the signed-in account's membership, so the client doesn't send a slug.
  API clients can still name one with the `X-Organization-Slug` header.
  MovieTelle is a single hosted deployment — tenants never deploy this project —
  so there is no tenant-slug env var. Public requests are platform-level: the
  public catalog aggregates all hosts, and booking/guest routes derive the
  organization from the record being accessed.
- Admin requests must hold an `organization_members` row with role `owner`,
  `admin`, or `staff` (ranked in that order). Invites are claimed on first
  authorized request and require a verified email. Platform admins
  (`PLATFORM_ADMIN_USER_IDS`) review listings across hosts; organization-scoped
  routes still require membership.
- Staff workspaces live under `/admin/*`.
- Host listings are `pending`, `approved`, or `rejected`; rejected hosts can
  resubmit. Property listings add `draft` and are only sellable once approved.
  Platform admins review both at `/admin/platform/listings`.

## Staff routes

Every desk below lives under `/admin/*`:

- `/admin/dashboard` is the operational overview.
- `/admin/reservations` uses server-paginated lists, status filters, deep links,
  guest-link copying, cancellation, and **Edit stay** (dates/room with availability
  re-check).
- `/admin/check-in` is the registration review desk: approve or reject uploaded
  ID, release access when eligible, then confirm arrival separately. The public
  guest portal remains at `/check-in`.
- `/admin/check-out` tracks departures and records staff-confirmed check-outs.
- `/admin/calendar` shows occupancy, movement markers, and room conflicts.
- `/admin/properties` and `/admin/properties/[propertyId]` manage property
  details, release conditions, and marketplace publication.
- `/admin/rooms` tracks room readiness and supports status changes.
- `/admin/guests` and `/admin/payments` load server-paginated directories; guests
  filter by identity status and edit contact metadata without exposing documents.
- `/admin/payments` edits amounts and refunds, recalculates reservation balances,
  and shows charge/refund transactions.
- `/admin/settings` saves workspace preferences, host brand, and team/invite
  management through the admin API, with form reset to the last saved values.
- `/admin/platform/listings` is the platform-wide host and property listing
  review console.

Property scoping in the header applies across the staff views.

## Current limitations

- The in-browser reducer is a cache hydrated from `GET /api/snapshot`; writes go
  through the Express API.
- Staff sign-in and admin API JWTs are required in every environment; guest and
  public marketplace routes stay public.
- Platform administrator access comes from the `PLATFORM_ADMIN_USER_IDS` env
  allowlist, not a database role.
- HitPay (`gcash`/`qrph` payments) and TTLock (smart lock passcodes)
  integrations live in `server/src/integrations/` and are optional via env
  vars; email/SMS delivery is not yet implemented.
- Property photos are styled placeholders until real imagery is approved.
- Browser QA is manual; the automated gate is `npm run check` (lint, format,
  typecheck, and server unit/integration tests against a reachable database).

### Neon operations (server workspace)

```sh
cd server
neon deploy          # provision branch services; refresh server/.env.local
npm run build && npm run start
curl -H "Authorization: Bearer $STAFF_JWT" \
  http://localhost:3001/api/neon/smoke   # all services should report ok
```

`/api/neon/config` and `/api/neon/smoke` now require a staff Bearer token;
`smoke` additionally requires the caller in `PLATFORM_ADMIN_USER_IDS`.

Run Neon CLI commands from `server/` only (see `server/neon.ts` and `server/.neon`).

See [`CONTRIBUTING.md`](./CONTRIBUTING.md) for setup checks, conventions, and
pull request expectations.
