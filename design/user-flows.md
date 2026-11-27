# TrailLink User Flows & Edge-Case State Diagrams (Release 1 MVP)

- **Owner:** A6 (UX & Design)
- **Version:** 1.0 (PRD v0.2 Baseline)
- **Last Updated:** 2026-11-27
- **Traceability:** Covers PRD v0.1 Section 7 / PRD v0.2 Epics A–J and Guardrails `G-01`–`G-10`.

---

## 1. Core Journey 1: Public Trekker (`L0` Public → Optional `L1`) Discovery, Voting & Offline Save

Covers: `FR-01.01`–`08`, `FR-05.01`–`08`, `FR-VOT-01`–`09`, `FR-AVL-03`, `FR-ROUTE-06`, `FR-LANG-01`–`08`, `FR-OFF-01`–`05`, Guardrails `G-01`, `G-02`, `G-03`, `G-05`, `G-06`, `G-08`, `G-10`.

```mermaid
flowchart TD
    Start([L0 Trekker opens TrailLink / or /explore]) --> LangCheck{Preferred Language?}
    LangCheck -->|bn or en| LoadDir[Load SSR Bandarban Directory + District/Upazila Tree<br/>NO login wall]
    LoadDir --> SearchOrMap{Discovery Mode}

    SearchOrMap -->|Search / Filter| Query[Type English, Bangla, or Banglish transliteration<br/>e.g. keokradong / বগালেক + Upazila / Access filters]
    Query --> Results[Render matching canonical Destination Cards<br/>with Official Status Pill + Staleness Badge]

    SearchOrMap -->|Open /map| MapView[Render MapLibre GL JS + OSM Attribution<br/>+ Persistent 'Route/pin is not permission' Banner]
    MapView --> ToggleLayers[Optional: Toggle Routes / Paras / Restrictions<br/>or Tap Bandarban Reset-Bounds]
    ToggleLayers --> TapPin[Tap Status-Coded Destination Pin]
    TapPin --> Drawer[Open Summary Drawer: Bilingual Name + L4 Notice Status]
    Drawer --> DestPage

    Results --> DestPage[Open Destination Detail /destinations/slug]

    DestPage --> NoticeBlock[1. Read Official Access Notice Banner ABOVE fold<br/>L4 Badge + verified_at + source_ref + Expiry warning]
    NoticeBlock --> AvailBlock[2. Inspect Dual-Source Para Stays<br/>Provider L3 Card vs Visitor L1+ Card SEPARATE<br/>No booking/payment UI]
    AvailBlock --> RouteBlock[3. Inspect Routes /routes/id<br/>Static distance/elevation/waypoints + 'Route ≠ Permission'<br/>No live GPS recording]
    RouteBlock --> FeedBlock[4. Read Community Reports<br/>Sort: Most Recent / Useful / Relevant<br/>Check observed_at, tier badge, Original Lang tag]

    FeedBlock --> PublicAction{User Action at L0}
    PublicAction -->|Vote Helpful or Outdated| VoteCheck{Post is published?}
    VoteCheck -->|No: disputed/hidden/withheld| VoteFrozen[Voting disabled/frozen UI]
    VoteCheck -->|Yes| VoteOnline{Online?}
    VoteOnline -->|Yes| CastVote[POST vote with anonymous_voting_id<br/>NO raw IP stored]
    CastVote -->|200/201| UpdateCount[Toggle/update count; Official Notice UNCHANGED]
    CastVote -->|429 Rate Limit| Cooldown[Show inline cooldown toast + Retry-After]
    VoteOnline -->|No: Offline| QueueVote[Save vote to IndexedDB sync_queue<br/>with idempotency_key + 'Queued' badge]

    PublicAction -->|Tap Write Post / Suggest Edit / Flag| L1Prompt[Open L1 Sign-In / Verify Prompt Modal<br/>Preserve /destinations/slug return URL]
    L1Prompt --> AuthComplete[User completes Email/Phone OTP -> L1] --> DestPage

    PublicAction -->|Tap Save for Offline| PackCheck{Tile budget & storage OK?}
    PackCheck -->|Yes| DownloadPack[Cache bilingual snapshot, routes, waypoints,<br/>availability, L4 notice, recent posts + permitted map tiles]
    PackCheck -->|Exceeds Cap| WarnCap[Warn user: save text/routes without extra zoom tiles<br/>or remove older pack] --> DownloadPack
    DownloadPack --> SavedState[Mark Saved + stamp last_synced_at]

    SavedState --> GoOffline([Trekker enters no-signal trail])
    GoOffline --> OpenOffline[Open Saved Destination Offline<br/>Toggle bn/en works offline]
    OpenOffline --> OfflineBanner[Render 'Cached Offline Notice — Verify Locally Before Travel'<br/>Display verified_at AND last_synced_at — NEVER 'Live']
```

### Key Edge Cases in Journey 1

- **Official Notice Expired (`FR-ACC-07`):** Banner switches to an amber/red header `"Expired / Needs L4 Re-verification"` while retaining the last `L4`-verified notice summary and `verified_at` timestamp for context.
- **Discrepancy in Dual-Source Para Availability (`FR-AVL-08`):** Provider (`L3`) reports `available` while recent Visitor (`L1+`) reports `full`. Both cards render side-by-side with an informational callout highlighting the differing `observed_at` dates; neither overwrites the other.
- **Uncached Map Tiles While Offline (`FR-OFF-04`, `FR-05.08`):** Zooming outside cached area shows a gentle offline tile grid fallback while keeping all saved destination pins and route polylines visible.

---

## 2. Core Journey 2: Local Resident / Para Provider (`L3`) Updating Accommodation & Food/Water Availability

Covers: `FR-VER-01`, `FR-VER-02`, `FR-VER-06`, `FR-AVL-01`–`09`, `FR-OFF-06`–`08`, Guardrails `G-02`, `G-05`, `G-08`, `G-10`.

```mermaid
flowchart TD
    Start([Local Para Host opens TrailLink]) --> AuthState{Account & Tier?}
    AuthState -->|L0 Public| SignUp[Sign up / Sign in via Phone or Email OTP -> L1<br/>Select role: provider]
    SignUp --> L3Apply
    AuthState -->|L1/L2 Provider| L3Apply[Open Provider Dashboard /provider<br/>Submit Para Affiliation Evidence for L3]
    L3Apply --> PendingL3[State: L3 Verification Pending Admin Review<br/>Can still browse or log L1 visitor-level notes]
    PendingL3 -->|Admin approves in /admin/users<br/>Writes verification_audit_logs| L3Ready

    AuthState -->|L3 Verified Provider| L3Ready[Open Provider Availability Dashboard /provider]
    L3Ready --> CheckLinks{Has linked provider_accommodations?}
    CheckLinks -->|No| NoAccom[Empty State: Contact admin to link canonical para listing]
    CheckLinks -->|Yes| SelectPara[Select linked Para / Homestay]

    SelectPara --> InspectPanel[View Current Dual-Source State:<br/>Latest L3 Provider Status vs Latest L1+ Visitor Report]
    InspectPanel --> Discrepancy{Provider != Recent Visitor?}
    Discrepancy -->|Yes| ShowDiff[Highlight Visitor Report & observed_at<br/>for host awareness — NO auto-overwrite]
    Discrepancy -->|No| FillForm
    ShowDiff --> FillForm[Fill Availability Update Form:<br/>1. Status: available / limited / full / closed / unknown<br/>2. Mandatory observed_at <= today<br/>3. Optional beds/capacity & food/water note<br/>NO booking/payment fields]

    FillForm --> ConnCheck{Online?}
    ConnCheck -->|Yes| SubmitAPI[POST /availability with source_type=provider<br/>+ idempotency_key]
    SubmitAPI -->|201 Created| AppendLog[Server appends IMMUTABLE row to availability_logs<br/>Prior rows preserved; zero UPDATE/DELETE]
    AppendLog --> RefreshUI[Show 'Availability Logged' + updated freshness badge<br/>Append-only history table updates]
    SubmitAPI -->|403 Not L3 or Unlinked| Err403[Show clear permission error; preserve form input]

    ConnCheck -->|No: Offline at Para| QueueProv[Save update to IndexedDB sync_queue<br/>with idempotency_key + 'Queued']
    QueueProv --> Reconnect([Signal returns])
    Reconnect --> ReplayProv[Sync Engine replays POST /availability]
    ReplayProv -->|200/201| AppendLog
    ReplayProv -->|401 Expired Session| HoldAuth[Mark failed_auth; preserve payload locally<br/>Prompt re-login then retry]
```

### Key Edge Cases in Journey 2

- **Attempted Edit/Delete of Past Availability (`G-05`):** UI provides no edit or delete buttons on `availability_logs`. To correct a mistake, the provider submits a new append-only record with updated `observed_at` and an explanatory note.
- **Future `observed_at` Date (`FR-AVL-04`):** Client and server (`HTTP 422`) reject dates in the future so hosts cannot pre-date availability claims.

---

## 3. Core Journey 3: Verified Contributor (`L2` / `L1+`) Submitting Instant Field Report, Access Alert, or Route Proposal

Covers: `FR-POST-01`–`12`, `FR-ACC-05`–`06`, `FR-GEO-05`–`06`, `FR-ROUTE-05`, `FR-ROUTE-09`, `FR-OFF-06`–`08`, `NFR-04`, Guardrails `G-01`–`G-04`, `G-07`–`G-09`.

```mermaid
flowchart TD
    Start([L1+ or L2 Contributor on /destinations/slug]) --> ActionChoice{Contribution Type}

    %% Path A: Access Restriction Report
    ActionChoice -->|Access Restriction / Notice Outdated| AlertForm[Open 'Flag Official Notice / Access Alert' Form<br/>Explain: Does NOT alter official banner directly]
    AlertForm --> SubmitAlert[Submit alert + non-tactical administrative reason]
    SubmitAlert --> QueueL4[Enters notice_verification_queue as pending<br/>Active Official Notice Banner stays UNCHANGED G-01]

    %% Path B: Geo Edit Suggestion
    ActionChoice -->|Suggest Geo / Name / Para Edit| GeoForm[Open Geo Suggestion Form<br/>Pin adjustment, name_bn/en, alias, or new para]
    GeoForm --> SubmitGeo[Writes to geo_suggestions table<br/>Canonical destinations row UNTOUCHED G-07]

    %% Path C: L2 Route Proposal
    ActionChoice -->|Propose New Route /routes/new| TierCheck{Tier >= L2?}
    TierCheck -->|L1 only| L2Gate[Show 'L2 Verified Contributor Required' card<br/>+ link to L2 application]
    TierCheck -->|L2+| UploadGPX[Upload GPX/GeoJSON + bilingual metadata<br/>+ accept 'Route is not permission' checkbox]
    UploadGPX --> Sanitize{Server Bounds & XSS Valid?}
    Sanitize -->|No: 422| FixGPX[Show exact geometry/bounds/sanitization error]
    Sanitize -->|Yes| RouteQueue[Enters pending_review queue for Admin/Verifier]

    %% Path D: Instant Field Report
    ActionChoice -->|Write Field Report| Composer[Open Report Composer<br/>Show Policy Banner: NO military/patrol/checkpoint info]
    Composer --> FillReport[Select Category: trail_condition / water_weather /<br/>transport / general_note / sensitive_safety<br/>+ Mandatory observed_at <= today<br/>+ Language bn/en + Body + Optional Photos]
    FillReport --> PhotoAttach{Photos attached?}
    PhotoAttach -->|Yes| UploadMedia[Validate MIME/size; server strips EXIF GPS/device tags G-09]
    PhotoAttach -->|No| SensitiveToggle
    UploadMedia --> SensitiveToggle[Optional checkbox: Contains sensitive safety/access details]

    SensitiveToggle --> NetCheck{Device Online?}
    NetCheck -->|No: Offline| SaveDraft[Save draft + media blob to IndexedDB sync_queue<br/>Generate idempotency_key -> status: queued]
    SaveDraft --> OfflineView[Show in Offline Draft Queue Drawer<br/>Wait for reconnect or 'Sync Now']
    OfflineView --> Reconnect([Signal returns])
    Reconnect --> ReplayPost[Replay POST /posts with idempotency_key]
    ReplayPost --> ServerClassify

    NetCheck -->|Yes| ServerClassify{Server Sensitivity Classifier 7.4<br/>en + bn tactical rules OR user checkbox?}

    ServerClassify -->|Non-Sensitive Ordinary Post| InstantPub[status = published IMMEDIATELY<br/>published_at = now, observed_at preserved]
    InstantPub --> RenderCard[Visible on Destination Page with:<br/>'Community Report' + L1/L2 Badge +<br/>Observed date vs Posted date + Original Lang Tag]

    ServerClassify -->|Sensitive / Tactical Match| Withheld[status = withheld_review IMMEDIATELY<br/>NEVER visible to L0/L1/L2/L3 API, search, or gallery]
    Withheld --> AuthorNotice[Show Author Confirmation:<br/>'Held for Safety Review (Section 7.4) — kept private']
    AuthorNotice --> ModQueue[Moderator / L4 Reviews in /admin/moderation]
    ModQueue -->|Reject Permanently| StayPrivate[Raw body stays permanently private; status: rejected]
    ModQueue -->|Publish Safe Summary| RedactPub[Publish sanitized redacted_summary_en/bn ONLY;<br/>Original raw tactical body remains permanently inaccessible]
```

---

## 4. Supporting State Machines & Edge-Case Flows

### 4.1 Offline Sync Queue Lifecycle (`FR-OFF-06`–`08`, `G-08`)

```mermaid
stateDiagram-v2
    [*] --> queued : Created offline (post / vote / geo_suggestion / availability)
    queued --> syncing : Network online OR user taps "Sync Now"
    syncing --> synced : HTTP 200/201 (ordinary post, vote, suggestion)
    syncing --> withheld_review : HTTP 201 with status=withheld_review (Section 7.4)
    syncing --> failed_auth : HTTP 401 (session expired) — Draft preserved locally!
    syncing --> failed_retryable : Network timeout / HTTP 5xx / HTTP 429
    failed_auth --> queued : User re-authenticates (keeps idempotency_key)
    failed_retryable --> syncing : Exponential backoff or manual retry (same idempotency_key)
    synced --> [*] : Removed from pending count (history retained briefly)
    withheld_review --> [*] : User notified of private safety hold
```

### 4.2 Post-Publication Moderation & Voting Freeze (`FR-POST-06`, `FR-VOT-09`)

```mermaid
stateDiagram-v2
    [*] --> published : Instant publish (ordinary post)
    published --> disputed : Moderator marks disputed (reason logged)
    published --> hidden : Moderator hides (policy/abuse, audit logged)
    published --> redacted : Moderator redacts unsafe span
    published --> deleted_by_author : Author retracts own ordinary post
    disputed --> restored : Moderator resolves dispute
    disputed --> hidden : Moderator escalates to hide
    hidden --> restored : Moderator restores after appeal
    Note right of disputed : Voting frozen (HTTP 403/409, UI disabled)
    Note right of hidden : Removed from public feeds, search, and media gallery
```

### 4.3 `L4` Official Access Notice Verification Lifecycle (`FR-ACC-01`–`08`, `G-01`)

```mermaid
flowchart LR
    Alert[L1+ Access-Change Alert] --> Queue[(notice_verification_queue)]
    Expiry[Existing Notice past effective_until<br/>or freshness window] --> Queue
    Queue --> Verifier{Actor has L4 tier?}
    Verifier -->|No: L0-L3 or non-L4 Admin| Deny403[HTTP 403 / RLS Reject<br/>Active Notice Unchanged]
    Verifier -->|Yes: L4 Authorised Verifier| Author[Author New Bilingual Notice:<br/>status enum + summary_en/bn + clearance notes<br/>+ effective_from/until + source_reference]
    Author --> PolicyCheck{Non-tactical policy pass?}
    PolicyCheck -->|Contains military/security ops| Block422[Block publish; prompt administrative wording only]
    PolicyCheck -->|Pass| PublishL4[Publish new notice + supersede prior version<br/>Append to immutable notice history]
    PublishL4 --> Propagate[Immediately updates Explore, Map Pins, Destination Banner, & Route Cross-Links]
```
