# ADR-001: Web-First Bilingual Offline PWA Stack

- **Status:** Ratified (Gate G1 Approved — Wave 2–5 Baseline)
- **Owner:** A2 (Architect)
- **Date:** 2026-11-27
- **Linked Task:** `T-101`
- **Linked Requirements:** `FR-01.*`, `FR-05.*`, `FR-LANG-01`..`08`, `FR-OFF-01`, `NFR-01`, `NFR-03`, `NFR-08`, `NFR-10`, `NFR-11`

---

## 1. Context

TrailLink Release 1 MVP targets trekkers, para accommodation providers, and authorised notice verifiers in Bandarban, Bangladesh. Key constraints from PRD v0.2 and `context.md`:

- **Zero install friction for `L0` discovery:** Trekkers searching for destination access status must load pages via shareable URLs without an app-store download or login wall.
- **Unreliable mountain connectivity:** Trekkers operate on 3G/4G networks in town and zero-signal corridors on trails, requiring installable PWA caching, low-bandwidth payloads (`LCP <= 2.5s`), and offline persistence.
- **Bilingual (`bn` & `en`) from day one:** Full Unicode Bangla (`Noto Sans Bengali`) and English support across SSR metadata, UI chrome, and search.
- **Strict safety & spatial data integrity:** Requires PostGIS spatial queries, Row-Level Security (RLS) isolating `withheld_review` reports and locking `access_notices` to `L4`, and server-side EXIF GPS stripping on uploads.
- **Contract-first 18-agent parallel execution:** Feature modules must map cleanly to directory ownership boundaries (`/apps/web/{explore,map,routes,posts,voting,providers,notices,offline,i18n,admin,auth,server}`).

---

## 2. Decision

TrailLink adopts a **Web-First Modular Monolith PWA Stack** composed of:

1. **Application Framework & Language:** **Next.js (App Router)** with **TypeScript in strict mode** (`tsconfig.base.json`: `"strict": true`, `"noUncheckedIndexedAccess": true`, `"verbatimModuleSyntax": true`, `"isolatedModules": true`, `"allowJs": false`).
   - App Router separates Server Components (low-bandwidth SSR/SEO for `/explore` and `/destinations/[slug]`), Client Components (interactive map, offline queue, language switcher), and Route Handlers (`/apps/web/app/api/*` backed by `/apps/web/server`).
   - Feature directories under `/apps/web/*` align 1:1 with agent ownership in `docs/plan/branch-rules.md`.
2. **Styling & Typography:** **Tailwind CSS** with mobile-first breakpoints (`360px+`), design tokens from `/design` (`T-106`), and bundled/web-safe `Noto Sans Bengali` + Latin font stack (`FR-LANG-06`).
3. **Backend Data, Auth, Rate Limiting & Dual-Mode Local Persistence Adapter:** **Supabase** (**PostgreSQL 15+ with PostGIS SRID 4326**, **Supabase Auth**, **Supabase Storage**) wrapped behind a **dual-mode persistence adapter** in `/apps/web/server`.
   - PostGIS supports canonical destination geometries, `LineString` routes, bounding-box/radius queries (`FR-GEO-10`), and Bandarban bounds validation (`FR-GEO-11`).
   - PostgreSQL RLS provides database-layer enforcement of `(role, verification_tier)` permissions, `withheld_review` isolation, and append-only audit/availability ledgers (`NFR-03`, `NFR-06`).
   - **Dual-Mode Local Persistence Adapter (Locked at Gate G1):** `/apps/web/server` routes all persistence, auth, rate-limit, idempotency, and media operations through a repository/storage adapter:
     - **Production / Staging (Supabase configured):** Connects to live **Supabase PostgreSQL + PostGIS**, **Supabase Auth** (instant `L1` sign-up via email/password or Google without an MVP OTP gate; `/auth/otp/*` retained as optional/reserved), and **Supabase Storage**.
     - **Local / CI / E2E (Supabase env vars absent):** Automatically activates a **local JSON / in-memory store adapter** seeded with the canonical Bandarban dataset (7 upazilas + ~21 destinations, routes, notices, listings), enforcing identical `(role, verification_tier)` checks, `withheld_review` isolation, idempotency deduplication, and local media storage so Wave 2–5 builds, unit/integration tests, and Playwright E2E tests run end-to-end without live cloud credentials.
   - **Rate Limiting & Anti-Abuse (Locked at Gate G1):** Uses **PostgreSQL atomic rate-limit bucket tables/functions** in Supabase (zero external Redis / Vercel KV infrastructure required for MVP; backed by the local adapter in dev/CI) paired with **Cloudflare Turnstile** conditional challenge verification (`HTTP 428 CHALLENGE_REQUIRED`) on voting burst spikes and `HTTP 429` (`Retry-After`) on rate-limit breaches (`NFR-05`, `FR-VOT-05`).
   - **Media Pipeline (`FR-POST-04`, `NFR-04`):** Supabase Storage (or local adapter storage in dev/CI) hosts EXIF-stripped post photos processed synchronously in the Vercel Node.js runtime via `sharp` (max `3` photos/post, `<= 1.5 MB` upload each).
4. **Mapping Engine (Locked at Gate G1):** **MapLibre GL JS** wrapped behind an internal **map provider abstraction** (`/apps/web/map`) consuming **Self-Hosted Bandarban PMTiles / Protomaps** (OSM-derived vector tiles hosted by TrailLink under ODbL + TrailLink offline caching grant), configured via `NEXT_PUBLIC_MAPLIBRE_STYLE_URL` and `NEXT_PUBLIC_MAP_ATTRIBUTION`.
   - Self-hosted Bandarban PMTiles legally permits bounded offline region caching (`FR-OFF-04`, `NFR-11`, `T-402`) without third-party tile scraping or per-load proprietary licensing fees, while isolating tile URLs, attribution strings, and allowlists from UI and route logic.
5. **Hosting & Environments:** **Vercel** (`Preview`, `Staging`, `Production`) following `infra/README.md`, with **Gate G2** manual sign-off required before `Production` promotion.
6. **Package Management & Workspace Tooling:** **Node.js `>= 22.0.0` + `npm` (`>= 10.0.0`) workspaces and root scripts** (ratifying the Wave 0 baseline in `T-003` and `.github/workflows/ci.yml`), running `prettier`, `eslint`, `tsc --noEmit`, `node --test`/unit & E2E runners, and OpenAPI contract validation.

---

## 3. Consequences

### Positive

- **Zero-friction `L0` public access & SEO:** Shareable destination URLs (`FR-01.07`) render server-side with bilingual metadata and immediate HTTP 200 without client bundle bloat.
- **Unified TypeScript contract enforcement:** Sharing strict TypeScript types generated from `/contracts/openapi.json` across `/apps/web/server` and client modules eliminates schema drift (`NFR-10`).
- **Defense-in-depth safety:** Combining API-layer guards in `/apps/web/server` with PostgreSQL RLS guarantees that even a missed API check cannot expose `withheld_review` rows or allow non-`L4` writes to `access_notices`.
- **Vendor portability for maps:** Wrapping MapLibre GL JS behind a provider abstraction allows switching OSM tile hosts (e.g., self-hosted PMTiles vs commercial provider) via environment config without rewriting map features.

### Negative / Trade-Offs

- **iOS Safari PWA storage & Service Worker limits:** WebKit imposes stricter cache eviction policies and lacks reliable Background Sync API compared to native apps; `ADR-002` mitigates this with explicit foreground sync triggers, storage usage visibility, and `idempotency_key` replay.
- **Serverless cold starts & Node.js runtime pinning:** Image EXIF stripping (`FR-POST-04`) requires native/Node libraries (`sharp` or equivalent), so upload Route Handlers must explicitly target the Vercel Node.js runtime rather than Edge runtime.
- **Distributed rate limiting on serverless:** In-memory rate limiters do not persist across stateless serverless invocations; production rate limiting (`NFR-05`) is mitigated via **PostgreSQL atomic rate-limit buckets** in Supabase (zero Redis infra for MVP) plus **Cloudflare Turnstile** (`HTTP 428`) on voting burst spikes.
- **Dual-mode adapter parity:** Keeping behavior identical between live Supabase PostgreSQL+PostGIS+RLS and the local JSON/in-memory store adapter requires contract-level integration tests in Wave 2–5 (`T-209`, `T-502`).

---

## 4. Alternatives Considered

| Area             | Alternative Rejected                            | Reason Rejected for Release 1 MVP                                                                                                                                  |
| ---------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Client Platform  | Native iOS/Android (Flutter or React Native)    | Violates locked web-first decision; forces app-store install friction for `L0` visitors and delays bilingual shareable URLs.                                       |
| API Architecture | Separate standalone NestJS/Express microservice | Adds deployment, CORS, and auth-proxying complexity for a 6-wave MVP; Next.js modular monolith (`/apps/web/server`) shares types and deploys atomically on Vercel. |
| Map SDK          | Mapbox GL JS v2+ or Google Maps SDK             | Proprietary licensing and per-load pricing conflict with OSM-derived open mapping and bounded offline tile caching (`NFR-11`).                                     |
| Map Tile Hosting | Third-party commercial vector tiles (no cache)  | Disallows offline region caching under standard free-tier licences; self-hosted Bandarban PMTiles / Protomaps legally permits offline caching (`FR-OFF-04`).       |
| Map SDK          | Leaflet                                         | Lacks smooth WebGL vector rendering, client-side clustering performance, and style-spec compatibility provided by MapLibre GL JS.                                  |
| Rate-Limit Store | Upstash Redis / Vercel KV                       | Adds extra paid/managed infrastructure for MVP; PostgreSQL atomic rate-limit buckets in Supabase suffice with zero extra infra.                                    |
| Database         | MongoDB / Firebase Firestore                    | Lacks native PostGIS spatial integrity/GiST indexing and declarative SQL Row-Level Security for append-only ledgers and `withheld_review` isolation.               |
| Package Manager  | `pnpm`                                          | Not installed in the standardized CI/build baseline (`T-003` verified Node 22 + `npm` 11); switching mid-Wave 1 would add unnecessary tooling churn.               |

---

## 5. Gate G1 Ratified Decisions (Locked for Wave 2–5)

1. **Map Tile Provider & Offline Caching Licence (`NFR-11`, `FR-OFF-04`):**
   - _Locked Decision:_ **Self-hosted Bandarban PMTiles / Protomaps** (OSM-derived vector tiles hosted by TrailLink, legally permitting bounded offline region caching up to `600` tiles / `12 MB` per destination pack and `50 MB` total Android budget in `T-402`).
2. **Onboarding & Verification Tiers (`FR-VER-04`, `FR-ROUTE-05`):**
   - _Locked Decision:_ Instant `L1` sign-up (`POST /auth/register` via email/password or Google grants `L1` `active` immediately with zero OTP gate; `/auth/otp/*` kept optional/reserved, deferring Bangladesh SMS OTP provider selection post-MVP). Route proposals require `L1+` (no `L2` hard gate in MVP); admin approval remains mandatory for `L3` Providers and `L4` Authorised Notice Verifiers.
3. **Distributed Rate-Limit Backing Store & Anti-Abuse (`NFR-05`, `FR-VOT-05`):**
   - _Locked Decision:_ **PostgreSQL atomic rate-limit buckets** in Supabase (zero Redis infra for MVP) + **Cloudflare Turnstile** conditional challenge (`HTTP 428 CHALLENGE_REQUIRED`) on voting velocity spikes + `30`-day `vote_anomaly_events` TTL.
4. **Local Execution & Persistence Adapter:**
   - _Locked Decision:_ **Dual-mode persistence adapter** (live Supabase PostgreSQL+PostGIS in staging/production + local JSON/in-memory store when Supabase env vars are absent) so Wave 2–5 builds, unit/integration tests, and Playwright E2E suites run locally without live cloud credentials.
5. **EXIF-Stripping Implementation, Media Caps & Monitoring (`FR-POST-04`, `NFR-09`):**
   - _Locked Decision:_ `sharp` in Node.js serverless runtime for synchronous EXIF GPS/device stripping; max `3` photos/post (`<= 1.5 MB` upload each, `<= 60 KB` offline thumb); Sentry org/project configured via optional env vars (`staging`/`production`).
