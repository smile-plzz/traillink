# Gate G1 — Contracts Approval Record

- **Prepared by:** `A0 (Orchestrator)`
- **Date:** `2026-11-27`
- **Status:** `APPROVED BY HUMAN OWNER (via /grill-me + /goal complete the build)`
- **Unlocked Phase:** Wave 2 (`T-201`–`T-209`) → Wave 3 (`T-301`–`T-318`) → Wave 4 (`T-401`–`T-407`) → Wave 5 (`T-501`–`T-507`)

---

## Locked Gate G1 Decisions Applied

1. **Zero-Friction User Onboarding (`L1+` for all community contributions, no `L2` gate):**
   - Instant sign-up (email/password or Google, no OTP/admin gate) grants `L1` contributor access for ordinary posts, visitor availability, flags, access alerts, geo suggestions, AND route creation/proposals.
   - Admin approval remains strictly enforced for `L3` Providers (`provider_accommodations`) and `L4` Authorised Notice Verifiers.
2. **`L4` Governance & Section 7.4 Retention:**
   - Single-admin `L4` bootstrap allowed at launch (dual-admin `actor_user_id <> target_user_id` recommended once >1 admin exists).
   - Both `admin` and `L4` review `withheld_review` (`under_review`) posts; permanently rejected tactical text auto-purged after 30 days (retaining sanitized audit log).
3. **Freshness Windows & Corroboration (Open Decision #5):**
   - `POL-TRUST-001` §3 defaults accepted (`48h` water/availability, `7d` trail/open notice fresh; `>14d` notice stale) + `>= 2` independent trekkers for `community_corroborated`.
4. **Public Voting & Anti-Abuse (Open Decision #2):**
   - PostgreSQL atomic rate-limit buckets in Supabase (zero extra Redis infra) + Cloudflare Turnstile on `HTTP 428` velocity spikes + `30`-day `vote_anomaly_events` TTL.
5. **Bandarban Seed Scope & Suggestion Visibility (Open Decisions #3, #8, #10):**
   - Seed all 7 Bandarban upazilas + ~21 canonical destinations (16 from `glossary-core.json` + `Sherkor Para`, `Sunsowang Para`, `Darjeeling Para`, `Ruma Bazar`, `Thanchi Bazar`); `geo_suggestions` stay private until admin approval.
6. **Map Tiles & Offline Caching (Open Decision #4):**
   - Self-hosted Bandarban PMTiles / Protomaps (OSM-derived vector tiles hosted by TrailLink, legally permitting offline region caching in `T-402`).
7. **Media Limits, Sync Caps & Storage Budget (Open Decision #9 & `L-01`):**
   - Max `3` compressed images/post (`<= 1.5 MB` upload, `<= 60 KB` offline thumb, `sharp` EXIF-stripped), `20` items/sync batch, `/sync/packs/*` canonical path, `50 MB` Android offline storage budget.
8. **Runtime Target:**
   - Next.js + Supabase migrations/RLS + full unit, integration & Playwright E2E runnable locally without live cloud credentials (adapter pattern supporting live Supabase via `.env`).
