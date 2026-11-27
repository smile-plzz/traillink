# ADR-001: Web-First Bilingual Offline PWA Stack

- **Status:** Accepted (Wave 1 Baseline — Pending Gate G1 Ratification)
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
3. **Backend Data, Auth & Object Storage:** **Supabase** (**PostgreSQL 15+ with PostGIS SRID 4326**, **Supabase Auth**, **Supabase Storage**).
   - PostGIS supports canonical destination geometries, `LineString` routes, bounding-box/radius queries (`FR-GEO-10`), and Bandarban bounds validation (`FR-GEO-11`).
   - PostgreSQL RLS provides database-layer enforcement of `(role, verification_tier)` permissions, `withheld_review` isolation, and append-only audit/availability ledgers (`NFR-03`, `NFR-06`).
   - Supabase Auth provides email/phone OTP for `L1` upgrades (`FR-VER-04`) and JWT session management.
   - Supabase Storage hosts EXIF-stripped post photos (`FR-POST-04`, `NFR-04`).
4. **Mapping Engine:** **MapLibre GL JS** wrapped behind an internal **map provider abstraction** (`/apps/web/map`) consuming OSM-derived vector/raster styles configured via `NEXT_PUBLIC_MAPLIBRE_STYLE_URL` and `NEXT_PUBLIC_MAP_ATTRIBUTION`.
   - Isolates tile vendor URLs, attribution strings, and offline tile-caching allowlists from UI and route logic.
5. **Hosting & Environments:** **Vercel** (`Preview`, `Staging`, `Production`) following `infra/README.md`, with **Gate G2** manual sign-off required before `Production` promotion.
6. **Package Management & Workspace Tooling:** **Node.js `>= 22.0.0` + `npm` (`>= 10.0.0`) workspaces and root scripts** (ratifying the Wave 0 baseline in `T-003` and `.github/workflows/ci.yml`), running `prettier`, `eslint`, `tsc --noEmit`, `node --test`/unit & E2E runners, and OpenAPI contract validation.

---

## 3. Consequences

### Positive

- **Zero-friction `L0` public access & SEO:** Shareable destination URLs (`FR-01.07`) render server-side with bilingual metadata and immediate HTTP 200 without client bundle bloat.
- **Unified TypeScript contract enforcement:** Sharing strict TypeScript types generated from `/contracts/openapi.yaml` across `/apps/web/server` and client modules eliminates schema drift (`NFR-10`).
- **Defense-in-depth safety:** Combining API-layer guards in `/apps/web/server` with PostgreSQL RLS guarantees that even a missed API check cannot expose `withheld_review` rows or allow non-`L4` writes to `access_notices`.
- **Vendor portability for maps:** Wrapping MapLibre GL JS behind a provider abstraction allows switching OSM tile hosts (e.g., self-hosted PMTiles vs commercial provider) via environment config without rewriting map features.

### Negative / Trade-Offs

- **iOS Safari PWA storage & Service Worker limits:** WebKit imposes stricter cache eviction policies and lacks reliable Background Sync API compared to native apps; `ADR-002` mitigates this with explicit foreground sync triggers, storage usage visibility, and `idempotency_key` replay.
- **Serverless cold starts & Node.js runtime pinning:** Image EXIF stripping (`FR-POST-04`) requires native/Node libraries (`sharp` or equivalent), so upload Route Handlers must explicitly target the Vercel Node.js runtime rather than Edge runtime.
- **Distributed rate limiting on serverless:** In-memory rate limiters do not persist across stateless serverless invocations; production rate limiting (`NFR-05`) requires an external store or atomic PostgreSQL/KV counter (flagged in Section 5).

---

## 4. Alternatives Considered

| Area             | Alternative Rejected                            | Reason Rejected for Release 1 MVP                                                                                                                                  |
| ---------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Client Platform  | Native iOS/Android (Flutter or React Native)    | Violates locked web-first decision; forces app-store install friction for `L0` visitors and delays bilingual shareable URLs.                                       |
| API Architecture | Separate standalone NestJS/Express microservice | Adds deployment, CORS, and auth-proxying complexity for a 6-wave MVP; Next.js modular monolith (`/apps/web/server`) shares types and deploys atomically on Vercel. |
| Map SDK          | Mapbox GL JS v2+ or Google Maps SDK             | Proprietary licensing and per-load pricing conflict with OSM-derived open mapping and bounded offline tile caching (`NFR-11`).                                     |
| Map SDK          | Leaflet                                         | Lacks smooth WebGL vector rendering, client-side clustering performance, and style-spec compatibility provided by MapLibre GL JS.                                  |
| Database         | MongoDB / Firebase Firestore                    | Lacks native PostGIS spatial integrity/GiST indexing and declarative SQL Row-Level Security for append-only ledgers and `withheld_review` isolation.               |
| Package Manager  | `pnpm`                                          | Not installed in the standardized CI/build baseline (`T-003` verified Node 22 + `npm` 11); switching mid-Wave 1 would add unnecessary tooling churn.               |

---

## 5. Open Human Decisions (Before Wave 2 / Beta)

These decisions do not block Wave 1 contract authoring (`T-103`, `T-107`, `T-108`, `T-109`) because they sit behind abstractions, but require human owner sign-off prior to Wave 2/3 integration or Wave 6 closed beta:

1. **Map Tile Provider & Offline Caching Licence (`NFR-11`, `FR-OFF-04`):**
   - _Decision needed:_ Select the production OSM-derived tile source (e.g., self-hosted Protomaps PMTiles for Bangladesh on object storage/CDN vs commercial vector tile provider with explicit offline caching terms).
   - _Default until decided:_ Provider abstraction configured with placeholder `NEXT_PUBLIC_MAPLIBRE_STYLE_URL`; offline tile caching disabled for any host not explicitly allowlisted.
2. **Bangladesh Phone/SMS OTP Provider for `L1` Verification (`FR-VER-04`):**
   - _Decision needed:_ Select Supabase Auth SMS provider (Twilio, Vonage, or local Bangladesh SMS aggregator via Supabase Send SMS Auth Hook) based on Grameenphone/Robi/Banglalink/Teletalk deliverability in Bandarban.
   - _Default until decided:_ Email OTP enabled immediately in `local`/`preview`; Phone OTP wired behind Supabase Auth interface.
3. **Distributed Rate-Limit Backing Store (`NFR-05`, `FR-VOT-05`):**
   - _Decision needed:_ Approve Upstash Redis / Vercel KV vs Supabase PostgreSQL atomic rate-limit bucket table for production `HTTP 429` enforcement.
   - _Default until decided:_ Rate-limiter interface defined in `/apps/web/server` with PostgreSQL/in-memory dev adapter for `local` and `CI`.
4. **EXIF-Stripping Implementation & Error Monitoring (`FR-POST-04`, `NFR-09`):**
   - _Decision needed:_ Confirm `sharp` (Node.js serverless runtime) for server-side JPEG/PNG/WebP re-encoding + EXIF stripping and confirm Sentry org/project for `staging`/`production`.
