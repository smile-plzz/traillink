# TrailLink Design Tokens & Visual Language (Release 1 MVP)

- **Owner:** A6 (UX & Design)
- **Version:** 1.0 (PRD v0.2 Baseline)
- **Last Updated:** 2026-11-27
- **Scope:** Color, typography, spacing, elevation, semantic status tokens, and bilingual/outdoor legibility rules for `/apps/web` (Tailwind CSS v4 / CSS custom properties).

---

## 1. Design Principles for Bandarban Field Conditions

1. **Sunlight & Low-End Device Legibility:** High-contrast foreground/background pairs meeting WCAG 2.1 AA (`>= 4.5:1` normal text, `>= 3:1` large text & UI icons) on mobile screens in bright outdoor glare (`NFR-07`, `NFR-08`).
2. **Visual Hierarchy Enforces Trust (`G-01`, `G-02`):** Official `L4` access notices use authoritative high-contrast bordered banners with seal icons; community reports and public votes use lighter neutral cards so popularity never visually mimics official authority.
3. **Bangla Script Safety (`FR-LANG-06`):** Generous line heights and vertical padding prevent clipping of Bangla _matra_, vowel signs (_kar_), and conjuncts (_juktakkhor_).
4. **Zero-Bandwidth-Waste Chrome (`NFR-01`):** System-first fallback fonts alongside `Noto Sans Bengali`, crisp SVG icons (`lucide-react` or inline SVG sprite), zero decorative hero videos or heavy blurs.

---

## 2. Color Tokens (CSS Custom Properties)

### 2.1 Core Surfaces & Text (Light Mode Primary — Field Readable)

| Token                      | Hex       | Tailwind Equivalent    | Usage                                            |
| -------------------------- | --------- | ---------------------- | ------------------------------------------------ |
| `--tl-bg-canvas`           | `#F8FAF9` | `slate-50` (warm tint) | Page background                                  |
| `--tl-bg-surface`          | `#FFFFFF` | `white`                | Cards, drawers, modals                           |
| `--tl-bg-subtle`           | `#F1F5F3` | `zinc-100`             | Secondary panels, metadata bars                  |
| `--tl-border-default`      | `#CBD5E1` | `slate-300`            | Card & input borders                             |
| `--tl-border-strong`       | `#64748B` | `slate-500`            | High-contrast focus & authority dividers         |
| `--tl-text-primary`        | `#0F172A` | `slate-900`            | Headings, body text (`>= 14:1` on white)         |
| `--tl-text-secondary`      | `#334155` | `slate-700`            | Subtitles, metadata labels                       |
| `--tl-text-muted`          | `#475569` | `slate-600`            | Timestamps, secondary hints (`>= 7:1` on white)  |
| `--tl-brand-primary`       | `#0F5132` | custom forest green    | Primary CTA, active nav, Bandarban hill identity |
| `--tl-brand-primary-hover` | `#0B3D25` | darker forest          | Hover/pressed primary CTA                        |
| `--tl-brand-accent`        | `#B45309` | `amber-700`            | Trail highlights, secondary callouts             |

### 2.2 Official Access Notice Status Tokens (`FR-ACC-01`, `FR-05.02`)

Used ONLY for `L4` official `access_notices` banners and canonical map status pins. Never used for community post vote counts.

| Status Enum        | Bg Token  | Border Token | Text/Icon Token | Icon Shape (Colorblind Safe) |
| ------------------ | --------- | ------------ | --------------- | ---------------------------- |
| `open`             | `#ECFDF5` | `#059669`    | `#065F46`       | Check-shield / Circle-check  |
| `permit_required`  | `#EFF6FF` | `#2563EB`    | `#1E40AF`       | File-badge / Key-shield      |
| `restricted`       | `#FFFBEB` | `#D97706`    | `#92400E`       | Alert-triangle               |
| `seasonal_closure` | `#FFF7ED` | `#EA580C`    | `#9A3412`       | Calendar-off / Pause-circle  |
| `closed`           | `#FEF2F2` | `#DC2626`    | `#991B1B`       | Octagon-X / Ban              |
| `unverified`       | `#F1F5F9` | `#475569`    | `#334155`       | Help-circle / Dashed-shield  |

### 2.3 Dual-Source Para Availability Tokens (`FR-AVL-03`, `FR-AVL-04`)

| Concept                   | Bg Token                | Border Token                | Text Token | Rule                                             |
| ------------------------- | ----------------------- | --------------------------- | ---------- | ------------------------------------------------ |
| **Provider Panel (`L3`)** | `#F0FDF4` (header tint) | `#16A34A` (left 4px accent) | `#14532D`  | Strictly labelled `"Provider Update (L3)"`       |
| **Visitor Panel (`L1+`)** | `#F8FAFC` (header tint) | `#0284C7` (left 4px accent) | `#0C4A6E`  | Strictly labelled `"Visitor Report (Community)"` |
| Status: `available`       | `#DCFCE7`               | `#16A34A`                   | `#166534`  | Green dot + text                                 |
| Status: `limited`         | `#FEF3C7`               | `#D97706`                   | `#92400E`  | Half-circle + text                               |
| Status: `full`            | `#FEE2E2`               | `#DC2626`                   | `#991B1B`  | Filled square + text                             |
| Status: `closed`          | `#F1F5F9`               | `#475569`                   | `#1E293B`  | Slash icon + text                                |
| Status: `unknown`         | `#F8FAFC`               | `#94A3B8`                   | `#475569`  | Question icon + text                             |
| **Discrepancy Alert**     | `#FFFBEB`               | `#F59E0B`                   | `#78350F`  | Informational callout (`FR-AVL-08`)              |

### 2.4 Verification Tier Badges (`FR-VER-02`, `G-02`)

| Tier | Label (`en` / `bn`)                               | Bg        | Text      | Border    |
| ---- | ------------------------------------------------- | --------- | --------- | --------- |
| `L0` | `Public` / `সাধারণ দর্শক`                          | `#F1F5F9` | `#475569` | `#CBD5E1` |
| `L1` | `L1 Verified` / `L1 যাচাইকৃত`                      | `#F1F5F9` | `#334155` | `#94A3B8` |
| `L2` | `L2 Contributor` / `L2 যাচাইকৃত অবদানকারী`         | `#E0F2FE` | `#0369A1` | `#7DD3FC` |
| `L3` | `L3 Verified Provider` / `L3 যাচাইকৃত হোস্ট`        | `#DCFCE7` | `#15803D` | `#86EFAC` |
| `L4` | `L4 Authorised Verifier` / `L4 অনুমোদিত যাচাইকারী` | `#1E293B` | `#FFFFFF` | `#0F172A` |

### 2.5 Verification Labels, Freshness, Offline & Moderation State Tokens (`T-105` `POL-TRUST-001`, `FR-01.08`, `FR-OFF-05`, `FR-POST-06`)

Canonical verification labels (`officially_verified`, `locally_confirmed`, `recent_visitor_report`, `community_corroborated`, `unverified`, `outdated`, `disputed`) pair with the semantic colors below:

| State                                           | Bg        | Border    | Text      | Copy Guardrail                                       |
| ----------------------------------------------- | --------- | --------- | --------- | ---------------------------------------------------- |
| Freshness: `fresh`                              | `#ECFDF5` | `#A7F3D0` | `#065F46` | Show relative/exact date — **NEVER use "Live"**      |
| Freshness: `aging`                              | `#FFFBEB` | `#FDE68A` | `#92400E` | `"Aging — Verify soon"`                              |
| Freshness: `stale` / `outdated`                 | `#FEF2F2` | `#FECACA` | `#991B1B` | `"Outdated / Needs Re-verification"`                 |
| Label: `community_corroborated`                 | `#E0F2FE` | `#7DD3FC` | `#0369A1` | `"Community Corroborated (Unofficial)"`              |
| **Offline / Cached Banner**                     | `#FEF3C7` | `#D97706` | `#78350F` | Must show `last_synced_at` + `"Cached Offline"`      |
| Sync Queue: `queued` / `syncing`                | `#EFF6FF` | `#93C5FD` | `#1E40AF` | Spinner / clock icon                                 |
| Sync Queue: `failed_auth` / `failed`            | `#FEF2F2` | `#FCA5A5` | `#991B1B` | Actionable retry / re-auth prompt                    |
| Moderation: `disputed` / `flagged`              | `#FFF7ED` | `#FB923C` | `#9A3412` | Disables/freezes voting when escalated (`FR-VOT-09`) |
| Safety Hold: `under_review` (`withheld_review`) | `#FAF5FF` | `#9333EA` | `#581C87` | Visible ONLY to author confirmation & moderators     |
| Sanitized: `restricted` (`redacted`)            | `#F8FAFC` | `#94A3B8` | `#334155` | Shows `"Moderator-Sanitized Summary"`; voting frozen |

---

## 3. Typography & Bilingual (`bn`/`en`) Scale

### 3.1 Font Families

```css
--tl-font-sans-en: 'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
--tl-font-sans-bn: 'Noto Sans Bengali', 'Hind Siliguri', 'SolaimanLipi', system-ui, sans-serif;
--tl-font-mono: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace;
```

- When `lang="bn"`, set `--tl-font-active: var(--tl-font-sans-bn), var(--tl-font-sans-en);` on `<html>`.
- **Fallback for mixed-script content (`FR-LANG-04`):** Always include `Noto Sans Bengali` in the global font stack even in `en` mode so Bangla destination names (`কেওক্রাডং`), aliases, and single-language community posts render cleanly without missing glyph boxes.

### 3.2 Type Scale (With Bangla Line-Height Adjustments)

| Token            | Size (`rem`/`px`) | `en` Line-Height | `bn` Line-Height | Weight    | Usage                                                                        |
| ---------------- | ----------------- | ---------------- | ---------------- | --------- | ---------------------------------------------------------------------------- |
| `--tl-text-2xl`  | `1.5rem` (24px)   | `1.25`           | `1.45`           | `700`     | Destination H1, Page Titles                                                  |
| `--tl-text-xl`   | `1.25rem` (20px)  | `1.3`            | `1.5`            | `700`     | Section Headings, Official Status Title                                      |
| `--tl-text-lg`   | `1.125rem` (18px) | `1.35`           | `1.55`           | `600`     | Card Titles, Subheadings                                                     |
| `--tl-text-base` | `1rem` (16px)     | `1.5`            | `1.7`            | `400`     | Body copy, post text, form inputs (`>= 16px` prevents iOS Safari input zoom) |
| `--tl-text-sm`   | `0.875rem` (14px) | `1.45`           | `1.65`           | `400/500` | Metadata, timestamps, secondary descriptions                                 |
| `--tl-text-xs`   | `0.75rem` (12px)  | `1.4`            | `1.6`            | `600`     | Trust badges, source chips (minimum readable size — never smaller than 12px) |

---

## 4. Layout, Spacing, Touch Targets & Breakpoints

### 4.1 Breakpoints (`NFR-08`)

| Name            | Width               | Layout Behavior                                                                                                             |
| --------------- | ------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `xs` (Baseline) | `360px` – `639px`   | Single-column stack, bottom sheet on `/map`, full-width CTAs, zero horizontal scroll                                        |
| `sm`            | `640px` – `767px`   | 2-column destination filter chips, wider drawers                                                                            |
| `md`            | `768px` – `1023px`  | 2-column destination grid, side-by-side Dual-Source Availability panels                                                     |
| `lg`            | `1024px` – `1279px` | Desktop top nav, split `/map` (list rail + map canvas), 2-column destination detail (`main` + sticky official/offline rail) |
| `xl`            | `>= 1280px`         | Max container width `1200px` centered (`16px` mobile / `24px` tablet / `32px` desktop gutter)                               |

### 4.2 Touch Targets & Spacing

- **Minimum interactive target:** `44px × 44px` (`min-h-[44px] min-w-[44px]`) for all buttons, vote toggles, filter chips, map controls, and language switchers (`NFR-07`).
- **Bangla Text Expansion Rule:** Buttons and badges must use `min-h-[44px] px-3 py-2` and allow `whitespace-normal text-center` or `flex-wrap` rather than fixed widths or `truncate`, accommodating 15–35% longer Bangla strings.
- **Z-Index Layers:**
  - `z-0`: Map canvas
  - `z-10`: Map attribution & reset-bounds controls
  - `z-20`: Sticky Official Access / Offline Context Banner
  - `z-30`: Bottom navigation / Top header
  - `z-40`: Map summary drawer / Offline Queue slide-over
  - `z-50`: Modals (L1 Sign-in Gate, Lightbox, Confirm Dialogs) & Toast notifications
