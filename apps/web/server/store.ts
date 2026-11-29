import { createHash, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type {
  AvailabilityStatus,
  FreshnessState,
  ModerationStatus,
  OfficialAccessStatus,
  VerificationLabel,
} from '@design/tokens';
import type { AccountRole, AccountStatus, AuthPrincipal, VerificationTier } from '../auth/types';
import { ANONYMOUS_PRINCIPAL } from '../auth/types';
import {
  computeAvailabilityFreshness,
  computeNoticeFreshness,
  computePostFreshness,
} from './freshness';
import { searchDestinations } from '../i18n/transliteration';
import seedJson from '../../../db/seed/bandarban-seed.json';

export interface StoredUser {
  id: string;
  email: string;
  password_hash: string;
  display_name: string;
  role: Exclude<AccountRole, 'public'>;
  verification_tier: VerificationTier;
  account_status: AccountStatus;
  created_at: string;
  assigned_listing_ids: string[];
}

export interface DestinationRecord {
  id: string;
  slug: string;
  name_en: string;
  name_bn: string;
  destination_type: string;
  upazila_id: string;
  upazila_slug: string;
  upazila_name_en: string;
  upazila_name_bn: string;
  lat: number;
  lng: number;
  elevation_m: number;
  difficulty: string;
  description_en: string;
  description_bn: string;
  aliases: Array<{ value: string; kind: string; weight: number }>;
  updated_at: string;
}

export interface DestinationRevisionRecord {
  id: string;
  destination_id: string;
  suggestion_id: string | null;
  changed_fields: Record<string, unknown>;
  attributed_contributor_id: string | null;
  reviewed_by: string;
  rationale: string;
  created_at: string;
}

export interface DestinationSuggestionRecord {
  id: string;
  destination_id: string | null;
  submitted_by: string;
  suggestion_type: 'edit_existing' | 'new_destination';
  proposed_name_en: string;
  proposed_name_bn: string;
  proposed_aliases: string[];
  proposed_lat: number | null;
  proposed_lng: number | null;
  proposed_description_en: string | null;
  proposed_description_bn: string | null;
  upazila_slug: string;
  rationale: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewed_by: string | null;
  decision_rationale: string | null;
  created_at: string;
  reviewed_at: string | null;
}

export interface AccessNoticeRecord {
  id: string;
  destination_id: string;
  restriction_type: OfficialAccessStatus;
  summary_en: string;
  summary_bn: string;
  clearance_notes_en: string | null;
  clearance_notes_bn: string | null;
  source_type: 'official_authority';
  source_reference: string;
  verified_by: string;
  verified_by_name: string;
  verified_at: string;
  effective_from: string;
  effective_until: string | null;
  supersedes_notice_id: string | null;
  is_active: boolean;
}

export interface AccessNoticeAlertRecord {
  id: string;
  destination_id: string;
  notice_id: string | null;
  submitted_by: string;
  reason: string;
  observed_at: string;
  status: 'pending' | 'in_review' | 'resolved_updated' | 'dismissed';
  resolved_by: string | null;
  resulting_notice_id: string | null;
  resolution_note: string | null;
  created_at: string;
  resolved_at: string | null;
}

export interface RouteStopRecord {
  stop_order: number;
  destination_id: string;
  slug: string;
  name_en: string;
  name_bn: string;
  waypoint_type: string;
  lat: number;
  lng: number;
}

export interface RouteVersionRecord {
  version: number;
  edited_by: string;
  change_note: string;
  distance_km: number;
  elevation_gain_m: number;
  estimated_duration_hr: number;
  stops: RouteStopRecord[];
  created_at: string;
}

export interface RouteRecord {
  id: string;
  slug: string;
  name_en: string;
  name_bn: string;
  description_en: string;
  description_bn: string;
  difficulty: 'easy' | 'moderate' | 'hard' | 'challenging';
  distance_km: number;
  elevation_gain_m: number;
  estimated_duration_hr: number;
  season_notes_en: string;
  season_notes_bn: string;
  source_type: 'canonical_verified' | 'community_contributed';
  author_id: string;
  is_public: boolean;
  moderation_status: 'published' | 'pending_review' | 'rejected';
  current_version: number;
  stops: RouteStopRecord[];
  versions: RouteVersionRecord[];
  created_at: string;
  updated_at: string;
}

export interface PostRecord {
  id: string;
  destination_id: string;
  route_id: string | null;
  author_id: string;
  author_name: string;
  author_tier_snapshot: VerificationTier;
  category: 'trail_condition' | 'water_weather' | 'transport' | 'general_note' | 'sensitive_safety';
  title: string | null;
  body: string;
  redacted_summary: string | null;
  is_sanitized_summary: boolean;
  language: 'en' | 'bn';
  observed_at: string;
  published_at: string | null;
  created_at: string;
  edited_at: string | null;
  moderation_status: ModerationStatus;
  withhold_reason: 'safety_7_4' | null;
  purge_after_at: string | null;
  media_ids: string[];
}

export interface PostSensitivityScreeningRecord {
  id: string;
  post_id: string;
  rule_hits: string[];
  created_at: string;
}

export interface PostFlagRecord {
  id: string;
  post_id: string;
  flagged_by: string;
  reason: 'inaccurate' | 'outdated' | 'sensitive_security' | 'spam_abuse';
  notes: string;
  status: 'open' | 'resolved';
  created_at: string;
}

export interface VoteRecord {
  id: string;
  post_id: string;
  user_id: string | null;
  anonymous_voting_digest: string | null;
  vote_type: 'useful' | 'not_useful' | 'corroborate' | 'outdated';
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface VoteAnomalyEventRecord {
  id: string;
  post_id: string;
  ephemeral_signal_hash: string;
  anomaly_type: 'burst_velocity' | 'token_churn';
  count_in_window: number;
  created_at: string;
  expires_at: string;
}

export interface AvailabilityListingRecord {
  id: string;
  slug: string;
  destination_id: string;
  name_en: string;
  name_bn: string;
  listing_type: 'homestay' | 'guesthouse' | 'guide' | 'food_stop';
  total_capacity: number;
  facilities_en: string;
  facilities_bn: string;
  contact_guidance_en: string;
  contact_guidance_bn: string;
  assigned_provider_id: string | null;
  created_at: string;
}

export interface AvailabilityUpdateRecord {
  id: string;
  listing_id: string;
  destination_id: string;
  source_type: 'provider' | 'visitor';
  submitter_id: string;
  submitter_name: string;
  submitter_tier_snapshot: VerificationTier;
  availability_status: AvailabilityStatus;
  available_beds: number | null;
  food_available: boolean | null;
  water_available: boolean | null;
  note: string | null;
  language: 'en' | 'bn';
  observed_at: string;
  submitted_at: string;
}

export interface MediaAssetRecord {
  id: string;
  uploader_id: string;
  destination_id: string;
  post_id: string | null;
  storage_bucket: 'public-media' | 'private-quarantine';
  mime_type: string;
  file_size_bytes: number;
  width: number;
  height: number;
  data_url: string;
  exif_stripped_at: string;
  exif_gps_verified_absent: true;
  cleared_for_restricted_post: boolean;
  created_at: string;
}

export interface VerificationRequestRecord {
  id: string;
  user_id: string;
  requested_tier: 'L2' | 'L3';
  evidence_note: string;
  target_listing_id: string | null;
  status: 'pending' | 'approved' | 'rejected';
  reviewed_by: string | null;
  decision_reason: string | null;
  created_at: string;
  reviewed_at: string | null;
}

export interface VerificationAuditLogRecord {
  id: string;
  actor_id: string;
  target_user_id: string;
  action: string;
  previous_role: AccountRole;
  new_role: AccountRole;
  previous_tier: VerificationTier;
  new_tier: VerificationTier;
  reason: string;
  created_at: string;
}

export interface ModerationActionRecord {
  id: string;
  actor_id: string;
  target_type: 'post' | 'suggestion' | 'route' | 'alert';
  target_id: string;
  action: string;
  previous_state: string;
  new_state: string;
  reason: string;
  created_at: string;
}

export interface IdempotencyRecord {
  actor_scope: string;
  idempotency_key: string;
  endpoint: string;
  request_sha256: string;
  http_status: number;
  response_body: unknown;
  created_at: string;
}

export interface TrailLinkStoreState {
  users: StoredUser[];
  destinations: DestinationRecord[];
  destination_suggestions: DestinationSuggestionRecord[];
  destination_revisions: DestinationRevisionRecord[];
  access_notices: AccessNoticeRecord[];
  access_notice_alerts: AccessNoticeAlertRecord[];
  routes: RouteRecord[];
  posts: PostRecord[];
  post_sensitivity_screenings: PostSensitivityScreeningRecord[];
  post_flags: PostFlagRecord[];
  votes: VoteRecord[];
  vote_anomaly_events: VoteAnomalyEventRecord[];
  availability_listings: AvailabilityListingRecord[];
  availability_updates: AvailabilityUpdateRecord[];
  media: MediaAssetRecord[];
  verification_requests: VerificationRequestRecord[];
  verification_audit_logs: VerificationAuditLogRecord[];
  moderation_actions: ModerationActionRecord[];
  idempotency_records: IdempotencyRecord[];
}

export function hashPassword(password: string): string {
  const salt = 'traillink-local-password-salt';
  return scryptSync(password, salt, 32).toString('hex');
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const candidate = Buffer.from(hashPassword(password), 'hex');
  const expected = Buffer.from(storedHash, 'hex');
  if (candidate.length !== expected.length) return false;
  return timingSafeEqual(candidate, expected);
}

export function computePayloadHash(payload: unknown): string {
  return createHash('sha256')
    .update(JSON.stringify(payload ?? {}))
    .digest('hex');
}

function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

function hoursAgoIso(hours: number): string {
  return new Date(Date.now() - hours * 3_600_000).toISOString();
}

function buildInitialState(): TrailLinkStoreState {
  const upazilaBySlug = new Map(seedJson.upazilas.map((u) => [u.slug, u]));
  const destinations: DestinationRecord[] = seedJson.destinations.map((d) => {
    const upa = upazilaBySlug.get(d.upazila_slug);
    return {
      id: d.id,
      slug: d.slug,
      name_en: d.name_en,
      name_bn: d.name_bn,
      destination_type: d.destination_type,
      upazila_id: upa?.id ?? seedJson.upazilas[0]!.id,
      upazila_slug: d.upazila_slug,
      upazila_name_en: upa?.name_en ?? 'Bandarban',
      upazila_name_bn: upa?.name_bn ?? 'বান্দরবান',
      lat: d.lat,
      lng: d.lng,
      elevation_m: d.elevation_m,
      difficulty: d.difficulty,
      description_en: d.description_en,
      description_bn: d.description_bn,
      aliases: d.aliases,
      updated_at: daysAgoIso(2),
    };
  });

  const destBySlug = new Map(destinations.map((d) => [d.slug, d]));
  const makeStop = (slug: string, order: number, wpType: string): RouteStopRecord => {
    const d = destBySlug.get(slug)!;
    return {
      stop_order: order,
      destination_id: d.id,
      slug: d.slug,
      name_en: d.name_en,
      name_bn: d.name_bn,
      waypoint_type: wpType,
      lat: d.lat,
      lng: d.lng,
    };
  };

  const users: StoredUser[] = [
    {
      id: '30000000-0000-4000-8000-000000000001',
      email: 'trekker@traillink.bd',
      password_hash: hashPassword('TrailLink123!'),
      display_name: 'Tariq Trekker',
      role: 'trekker',
      verification_tier: 'L1',
      account_status: 'active',
      created_at: daysAgoIso(30),
      assigned_listing_ids: [],
    },
    {
      id: '30000000-0000-4000-8000-000000000002',
      email: 'host-baklai@traillink.bd',
      password_hash: hashPassword('TrailLink123!'),
      display_name: 'Lalring Bawm (Baklai Host)',
      role: 'provider',
      verification_tier: 'L3',
      account_status: 'active',
      created_at: daysAgoIso(60),
      assigned_listing_ids: ['60000000-0000-4000-8000-000000000001'],
    },
    {
      id: '30000000-0000-4000-8000-000000000003',
      email: 'admin@traillink.bd',
      password_hash: hashPassword('TrailLink123!'),
      display_name: 'Safia Moderator',
      role: 'admin',
      verification_tier: 'L1',
      account_status: 'active',
      created_at: daysAgoIso(90),
      assigned_listing_ids: [],
    },
    {
      id: '30000000-0000-4000-8000-000000000004',
      email: 'verifier@traillink.bd',
      password_hash: hashPassword('TrailLink123!'),
      display_name: 'Rafi L4 Notice Verifier',
      role: 'admin',
      verification_tier: 'L4',
      account_status: 'active',
      created_at: daysAgoIso(90),
      assigned_listing_ids: [],
    },
  ];

  const baklaiId = destBySlug.get('baklai-para')!.id;
  const keokId = destBySlug.get('keokradong')!.id;
  const bogaId = destBySlug.get('boga-lake')!.id;
  const nafakhumId = destBySlug.get('nafakhum')!.id;
  const boardingId = destBySlug.get('boarding-para')!.id;
  const darjeelingId = destBySlug.get('darjeeling-para')!.id;

  const access_notices: AccessNoticeRecord[] = [
    {
      id: '40000000-0000-4000-8000-000000000001',
      destination_id: baklaiId,
      restriction_type: 'restricted',
      summary_en:
        'Administrative clearance required for overnight stays and ridge transit through Baklai Para following recent local security restrictions.',
      summary_bn:
        'সাম্প্রতিক স্থানীয় বিধিনিষেধের কারণে বাকলাই পাড়ায় রাত্রিযাপন ও রিজ অতিক্রমের জন্য পূর্বানুমতি ও প্রশাসনিক ছাড়পত্র প্রয়োজন।',
      clearance_notes_en:
        'Confirm entry approval at Thanchi Bazar or Ruma Bazar administration desk prior to departure.',
      clearance_notes_bn:
        'যাত্রার আগে থানচি বাজার বা রুমা বাজার প্রশাসনিক ডেস্ক থেকে প্রবেশের অনুমতি নিশ্চিত করুন।',
      source_type: 'official_authority',
      source_reference: 'Bandarban District / Thanchi Upazila Public Travel Advisory',
      verified_by: users[3]!.id,
      verified_by_name: users[3]!.display_name,
      verified_at: hoursAgoIso(18),
      effective_from: daysAgoIso(3),
      effective_until: null,
      supersedes_notice_id: null,
      is_active: true,
    },
    {
      id: '40000000-0000-4000-8000-000000000002',
      destination_id: keokId,
      restriction_type: 'permit_required',
      summary_en:
        'Open for registered trekkers with valid NID/passport registration and approved local guide from Ruma Bazar.',
      summary_bn:
        'রুমা বাজারে বৈধ জাতীয় পরিচয়পত্র/পাসপোর্ট নিবন্ধন ও অনুমোদিত গাইডসহ ট্রেকারদের জন্য কেওক্রাডং খোলা রয়েছে।',
      clearance_notes_en: 'Register all group members at Ruma Bazar checkpoint before 2:00 PM BST.',
      clearance_notes_bn: 'দুপুর ২টার আগে রুমা বাজার ডেস্কে দলের সবার নিবন্ধন সম্পন্ন করুন।',
      source_type: 'official_authority',
      source_reference: 'Ruma Upazila Tourist Registration Desk',
      verified_by: users[3]!.id,
      verified_by_name: users[3]!.display_name,
      verified_at: daysAgoIso(2),
      effective_from: daysAgoIso(10),
      effective_until: null,
      supersedes_notice_id: null,
      is_active: true,
    },
    {
      id: '40000000-0000-4000-8000-000000000003',
      destination_id: bogaId,
      restriction_type: 'open',
      summary_en:
        'Accessible to civilian trekkers upon completing standard Ruma Bazar visitor registration.',
      summary_bn: 'রুমা বাজারে সাধারণ নিবন্ধন সম্পন্ন করে বগা লেক ভ্রমণ করা যাচ্ছে।',
      clearance_notes_en: 'Carry original NID/student ID for Ruma registration.',
      clearance_notes_bn: 'নিবন্ধনের জন্য মূল জাতীয় পরিচয়পত্র সাথে রাখুন।',
      source_type: 'official_authority',
      source_reference: 'Ruma Upazila Parishad Tourist Desk',
      verified_by: users[3]!.id,
      verified_by_name: users[3]!.display_name,
      verified_at: daysAgoIso(1),
      effective_from: daysAgoIso(15),
      effective_until: null,
      supersedes_notice_id: null,
      is_active: true,
    },
    {
      id: '40000000-0000-4000-8000-000000000004',
      destination_id: boardingId,
      restriction_type: 'restricted',
      summary_en:
        'Corridor access between Boarding Para and Baklai requires current local verification before overnight stays.',
      summary_bn:
        'বোর্ডিং পাড়া ও বাকলাই করিডোরে রাত্রিযাপনের আগে থানচি থেকে বর্তমান অনুমতির অবস্থা যাচাই করা আবশ্যক।',
      clearance_notes_en:
        'Check Thanchi registration office before ascending toward Boarding Para.',
      clearance_notes_bn: 'বোর্ডিং পাড়ার দিকে যাত্রার আগে থানচি নিবন্ধন অফিস থেকে জেনে নিন।',
      source_type: 'official_authority',
      source_reference: 'Thanchi Upazila Public Notice',
      verified_by: users[3]!.id,
      verified_by_name: users[3]!.display_name,
      verified_at: daysAgoIso(2),
      effective_from: daysAgoIso(4),
      effective_until: null,
      supersedes_notice_id: null,
      is_active: true,
    },
    {
      id: '40000000-0000-4000-8000-000000000005',
      destination_id: nafakhumId,
      restriction_type: 'permit_required',
      summary_en:
        'Boat & trail permit required at Thanchi Bazar with mandatory local boatman and guide.',
      summary_bn: 'থানচি বাজার থেকে নৌকা ও গাইড নিবন্ধনসহ নাফাখুম ভ্রমণের অনুমতি প্রয়োজন।',
      clearance_notes_en: 'Life jackets required on Sangu engine boats.',
      clearance_notes_bn: 'সাঙ্গু নদীতে ইঞ্জিন নৌকায় লাইফ জ্যাকেট পরা বাধ্যতামূলক।',
      source_type: 'official_authority',
      source_reference: 'Thanchi Tourist Guide Association & Upazila Desk',
      verified_by: users[3]!.id,
      verified_by_name: users[3]!.display_name,
      verified_at: daysAgoIso(3),
      effective_from: daysAgoIso(20),
      effective_until: null,
      supersedes_notice_id: null,
      is_active: true,
    },
  ];

  const traverseStops: RouteStopRecord[] = [
    makeStop('thanchi-bazar', 1, 'trailhead'),
    makeStop('boarding-para', 2, 'para_stop'),
    makeStop('baklai-para', 3, 'para_stop'),
    makeStop('sherkor-para', 4, 'para_stop'),
    makeStop('tajingdong', 5, 'ridge'),
    makeStop('keokradong', 6, 'viewpoint'),
    makeStop('sunsowang-para', 7, 'para_stop'),
    makeStop('darjeeling-para', 8, 'para_stop'),
    makeStop('boga-lake', 9, 'para_stop'),
    makeStop('ruma-bazar', 10, 'trailhead'),
  ];

  const bogaKeokStops: RouteStopRecord[] = [
    makeStop('ruma-bazar', 1, 'trailhead'),
    makeStop('boga-lake', 2, 'para_stop'),
    makeStop('darjeeling-para', 3, 'para_stop'),
    makeStop('keokradong', 4, 'viewpoint'),
  ];

  const routes: RouteRecord[] = [
    {
      id: '50000000-0000-4000-8000-000000000001',
      slug: 'thanchi-baklai-tajingdong-keokradong-ruma',
      name_en: 'Thanchi–Baklai–Tajingdong–Keokradong–Ruma Traverse',
      name_bn: 'থানচি–বাকলাই–তাজিংডং–কেওক্রাডং–রুমা ট্রেইল',
      description_en:
        'Multi-day ridge traverse connecting Thanchi, Boarding Para, Baklai Para, Sherkor Para, Tajingdong, Keokradong, Sunsowang Para, Darjeeling Para, and Ruma.',
      description_bn:
        'থানচি থেকে বোর্ডিং পাড়া, বাকলাই পাড়া, শেরকর পাড়া, তাজিংডং, কেওক্রাডং, সুনসং পাড়া ও দার্জিলিং পাড়া হয়ে রুমা বাজারগামী দীর্ঘ পাহাড়ি রুট।',
      difficulty: 'challenging',
      distance_km: 54.5,
      elevation_gain_m: 2650,
      estimated_duration_hr: 28,
      season_notes_en:
        'Best walked Nov–Feb; steep clay ridges become slippery during monsoon. Always check Baklai & Boarding Para L4 notices first.',
      season_notes_bn:
        'নভেম্বর–ফেব্রুয়ারি সবচেয়ে উপযোগী; বর্ষায় মাটি পিচ্ছিল থাকে। যাত্রার আগে অবশ্যই বাকলাই ও বোর্ডিং পাড়ার L4 নোটিশ দেখুন।',
      source_type: 'canonical_verified',
      author_id: users[2]!.id,
      is_public: true,
      moderation_status: 'published',
      current_version: 1,
      stops: traverseStops,
      versions: [
        {
          version: 1,
          edited_by: users[2]!.id,
          change_note: 'Initial curated traverse route from Thanchi to Ruma.',
          distance_km: 54.5,
          elevation_gain_m: 2650,
          estimated_duration_hr: 28,
          stops: traverseStops,
          created_at: daysAgoIso(10),
        },
      ],
      created_at: daysAgoIso(10),
      updated_at: daysAgoIso(10),
    },
    {
      id: '50000000-0000-4000-8000-000000000002',
      slug: 'ruma-boga-lake-darjeeling-keokradong',
      name_en: 'Ruma–Boga Lake–Darjeeling Para–Keokradong',
      name_bn: 'রুমা–বগা লেক–দার্জিলিং পাড়া–কেওক্রাডং',
      description_en:
        'Classic 2-day ascent from Ruma Bazar via Chander Gari to Boga Lake, then trekking up through Darjeeling Para to Keokradong.',
      description_bn:
        'রুমা বাজার থেকে বগা লেক ও দার্জিলিং পাড়া হয়ে কেওক্রাডং চূড়ায় ওঠার জনপ্রিয় ২ দিনের রুট।',
      difficulty: 'moderate',
      distance_km: 18.2,
      elevation_gain_m: 940,
      estimated_duration_hr: 8,
      season_notes_en: 'Water points available at Boga Lake and Darjeeling Para.',
      season_notes_bn: 'বগা লেক ও দার্জিলিং পাড়ায় পানির ব্যবস্থা রয়েছে।',
      source_type: 'canonical_verified',
      author_id: users[2]!.id,
      is_public: true,
      moderation_status: 'published',
      current_version: 1,
      stops: bogaKeokStops,
      versions: [
        {
          version: 1,
          edited_by: users[2]!.id,
          change_note: 'Initial curated classic route.',
          distance_km: 18.2,
          elevation_gain_m: 940,
          estimated_duration_hr: 8,
          stops: bogaKeokStops,
          created_at: daysAgoIso(10),
        },
      ],
      created_at: daysAgoIso(10),
      updated_at: daysAgoIso(10),
    },
  ];

  const availability_listings: AvailabilityListingRecord[] = [
    {
      id: '60000000-0000-4000-8000-000000000001',
      slug: 'baklai-para-homestay',
      destination_id: baklaiId,
      name_en: 'Baklai Para Bawm Homestay',
      name_bn: 'বাকলাই পাড়া বম হোমস্টে',
      listing_type: 'homestay',
      total_capacity: 12,
      facilities_en: 'Shared bamboo machang floor, rice & lentil meals, spring water.',
      facilities_bn: 'বাঁশের মাচাং ঘর, ভাত-ডাল খাবার ও ঝিরির পানি।',
      contact_guidance_en:
        'Confirm stay permission before arrival; host mobile network intermittent.',
      contact_guidance_bn: 'পৌঁছানোর আগে থাকার অনুমতি নিশ্চিত করুন; মোবাইল নেটওয়ার্ক অনিয়মিত।',
      assigned_provider_id: users[1]!.id,
      created_at: daysAgoIso(30),
    },
    {
      id: '60000000-0000-4000-8000-000000000002',
      slug: 'darjeeling-para-cottage',
      destination_id: darjeelingId,
      name_en: 'Darjeeling Para Hill Cottage',
      name_bn: 'দার্জিলিং পাড়া হিল কটেজ',
      listing_type: 'homestay',
      total_capacity: 20,
      facilities_en: 'Clean wooden rooms, warm blankets, boiled water & chicken meals.',
      facilities_bn: 'পরিচ্ছন্ন কাঠের ঘর, কম্বল, ফুটানো পানি ও দেশি খাবারের ব্যবস্থা।',
      contact_guidance_en: 'Coordinate via Ruma guide before afternoon arrival.',
      contact_guidance_bn: 'বিকেলের আগে রুমা গাইডের মাধ্যমে যোগাযোগ করুন।',
      assigned_provider_id: null,
      created_at: daysAgoIso(30),
    },
    {
      id: '60000000-0000-4000-8000-000000000003',
      slug: 'boga-lake-siam-cottage',
      destination_id: bogaId,
      name_en: 'Boga Lake Lakeside Cottage',
      name_bn: 'বগা লেক লেকসাইড কটেজ',
      listing_type: 'guesthouse',
      total_capacity: 30,
      facilities_en: 'Lakeside rooms, dining hall, solar charging.',
      facilities_bn: 'লেকের পাড়ে কক্ষ, খাবার ঘর ও সোলার চার্জিং সুবিধা।',
      contact_guidance_en: 'Walk-in registration at lakeside upon Ruma check-in.',
      contact_guidance_bn: 'রুমা নিবন্ধনের পর লেকে পৌঁছে সরাসরি যোগাযোগ করুন।',
      assigned_provider_id: null,
      created_at: daysAgoIso(30),
    },
    {
      id: '60000000-0000-4000-8000-000000000004',
      slug: 'boarding-para-karbari-stay',
      destination_id: boardingId,
      name_en: 'Boarding Para Karbari Stay',
      name_bn: 'বোর্ডিং পাড়া কার্বারি স্টে',
      listing_type: 'homestay',
      total_capacity: 10,
      facilities_en: 'Community machang shelter, evening meals, spring water.',
      facilities_bn: 'পাহাড়ি মাচাং ঘর, রাতের খাবার ও ঝিরির পানি।',
      contact_guidance_en: 'Must have valid local transit clearance from Thanchi.',
      contact_guidance_bn: 'থানচি থেকে বৈধ যাতায়াত অনুমতি থাকতে হবে।',
      assigned_provider_id: null,
      created_at: daysAgoIso(30),
    },
  ];

  // Append-only dual-source history showing Provider vs Visitor separation & discrepancy
  const availability_updates: AvailabilityUpdateRecord[] = [
    {
      id: '70000000-0000-4000-8000-000000000001',
      listing_id: availability_listings[0]!.id,
      destination_id: baklaiId,
      source_type: 'provider',
      submitter_id: users[1]!.id,
      submitter_name: users[1]!.display_name,
      submitter_tier_snapshot: 'L3',
      availability_status: 'limited',
      available_beds: 5,
      food_available: true,
      water_available: true,
      note: '5 spaces open only for groups holding valid clearance.',
      language: 'en',
      observed_at: hoursAgoIso(20),
      submitted_at: hoursAgoIso(19),
    },
    {
      id: '70000000-0000-4000-8000-000000000002',
      listing_id: availability_listings[0]!.id,
      destination_id: baklaiId,
      source_type: 'visitor',
      submitter_id: users[0]!.id,
      submitter_name: users[0]!.display_name,
      submitter_tier_snapshot: 'L1',
      availability_status: 'closed',
      available_beds: 0,
      food_available: false,
      water_available: true,
      note: 'Arrived without prior clearance and local hosts could not accommodate overnight stays.',
      language: 'en',
      observed_at: hoursAgoIso(10),
      submitted_at: hoursAgoIso(9),
    },
    {
      id: '70000000-0000-4000-8000-000000000003',
      listing_id: availability_listings[1]!.id,
      destination_id: darjeelingId,
      source_type: 'visitor',
      submitter_id: users[0]!.id,
      submitter_name: users[0]!.display_name,
      submitter_tier_snapshot: 'L1',
      availability_status: 'available',
      available_beds: 14,
      food_available: true,
      water_available: true,
      note: 'Clean rooms and hot dinner available when we passed from Keokradong.',
      language: 'en',
      observed_at: hoursAgoIso(14),
      submitted_at: hoursAgoIso(13),
    },
  ];

  const posts: PostRecord[] = [
    {
      id: '80000000-0000-4000-8000-000000000001',
      destination_id: baklaiId,
      route_id: routes[0]!.id,
      author_id: users[0]!.id,
      author_name: users[0]!.display_name,
      author_tier_snapshot: 'L1',
      category: 'trail_condition',
      title: 'Baklai Para overnight stay & clearance check',
      body: 'Trail from Boarding Para to Baklai is passable on foot, but hosts declined unapproved overnight stays and asked for prior clearance confirmation.',
      redacted_summary: null,
      is_sanitized_summary: false,
      language: 'en',
      observed_at: hoursAgoIso(12),
      published_at: hoursAgoIso(11),
      created_at: hoursAgoIso(11),
      edited_at: null,
      moderation_status: 'published',
      withhold_reason: null,
      purge_after_at: null,
      media_ids: [],
    },
    {
      id: '80000000-0000-4000-8000-000000000002',
      destination_id: keokId,
      route_id: routes[1]!.id,
      author_id: users[0]!.id,
      author_name: users[0]!.display_name,
      author_tier_snapshot: 'L1',
      category: 'water_weather',
      title: 'কেওক্রাডং চূড়ার রাস্তায় ঝিরি ও কুয়াশার অবস্থা',
      body: 'দার্জিলিং পাড়া থেকে কেওক্রাডং ওঠার পথে সকালে প্রচুর কুয়াশা ছিল, তবে দার্জিলিং পাড়ায় বিশুদ্ধ খাবার পানি সহজেই পাওয়া গেছে।',
      redacted_summary: null,
      is_sanitized_summary: false,
      language: 'bn',
      observed_at: hoursAgoIso(16),
      published_at: hoursAgoIso(15),
      created_at: hoursAgoIso(15),
      edited_at: null,
      moderation_status: 'published',
      withhold_reason: null,
      purge_after_at: null,
      media_ids: [],
    },
  ];

  const votes: VoteRecord[] = [
    {
      id: '90000000-0000-4000-8000-000000000001',
      post_id: posts[0]!.id,
      user_id: users[1]!.id,
      anonymous_voting_digest: null,
      vote_type: 'useful',
      is_active: true,
      created_at: hoursAgoIso(8),
      updated_at: hoursAgoIso(8),
    },
    {
      id: '90000000-0000-4000-8000-000000000002',
      post_id: posts[0]!.id,
      user_id: null,
      anonymous_voting_digest: 'seeded-anon-digest-1',
      vote_type: 'corroborate',
      is_active: true,
      created_at: hoursAgoIso(6),
      updated_at: hoursAgoIso(6),
    },
  ];

  return {
    users,
    destinations,
    destination_suggestions: [],
    destination_revisions: [],
    access_notices,
    access_notice_alerts: [],
    routes,
    posts,
    post_sensitivity_screenings: [],
    post_flags: [],
    votes,
    vote_anomaly_events: [],
    availability_listings,
    availability_updates,
    media: [],
    verification_requests: [],
    verification_audit_logs: [],
    moderation_actions: [],
    idempotency_records: [],
  };
}

const DEFAULT_STORE_PATH = process.env.VERCEL
  ? '/tmp/.traillink-local-db.json'
  : path.resolve(process.cwd(), '.traillink-local-db.json');

declare global {
  var __traillinkMemoryStore: TrailLinkStoreState | undefined;
}

function useMemoryOnly(): boolean {
  return process.env.TRAILLINK_MEMORY_STORE === '1' || process.env.NODE_ENV === 'test';
}

export function loadStore(): TrailLinkStoreState {
  if (useMemoryOnly()) {
    if (!globalThis.__traillinkMemoryStore) {
      globalThis.__traillinkMemoryStore = buildInitialState();
    }
    return globalThis.__traillinkMemoryStore;
  }

  const storeFile = process.env.TRAILLINK_STORE_FILE || DEFAULT_STORE_PATH;
  try {
    if (existsSync(storeFile)) {
      const raw = readFileSync(storeFile, 'utf8');
      const parsed = JSON.parse(raw) as TrailLinkStoreState;
      globalThis.__traillinkMemoryStore = parsed;
      return parsed;
    }
  } catch {
    // Fall back to in-memory or fresh seeded state if store file is malformed
  }

  if (globalThis.__traillinkMemoryStore) {
    return globalThis.__traillinkMemoryStore;
  }

  const initial = buildInitialState();
  saveStore(initial);
  return initial;
}

export function saveStore(state: TrailLinkStoreState): void {
  globalThis.__traillinkMemoryStore = state;
  if (useMemoryOnly()) {
    return;
  }
  const storeFile = process.env.TRAILLINK_STORE_FILE || DEFAULT_STORE_PATH;
  try {
    writeFileSync(storeFile, JSON.stringify(state, null, 2), 'utf8');
  } catch {
    // Already preserved in globalThis.__traillinkMemoryStore
  }
}

export function resetStoreForTest(): void {
  globalThis.__traillinkMemoryStore = buildInitialState();
}

export function toPrincipal(user: StoredUser | undefined | null): AuthPrincipal {
  if (!user) return ANONYMOUS_PRINCIPAL;
  return {
    user_id: user.id,
    email: user.email,
    display_name: user.display_name,
    role: user.role,
    verification_tier: user.verification_tier,
    account_status: user.account_status,
    created_at: user.created_at,
    assigned_listing_ids: user.assigned_listing_ids,
    is_authenticated: true,
  };
}

export function getActiveNoticeForDestination(state: TrailLinkStoreState, destinationId: string) {
  const active = state.access_notices.find(
    (n) => n.destination_id === destinationId && n.is_active,
  );
  if (!active) {
    return {
      id: null,
      destination_id: destinationId,
      restriction_type: 'unverified' as OfficialAccessStatus,
      verification_status: 'unverified' as VerificationLabel,
      freshness_state: 'stale' as FreshnessState,
      is_expired: false,
      summary_en: 'No active L4 official notice on file — verify locally before travel.',
      summary_bn: 'এই গন্তব্যের জন্য কোনো L4 আনুষ্ঠানিক নোটিশ নেই — ভ্রমণের আগে স্থানীয়ভাবে যাচাই করুন।',
      clearance_notes_en: null,
      clearance_notes_bn: null,
      source_type: 'official_authority' as const,
      source_reference: null,
      verified_by_name: null,
      verified_at: null,
      effective_from: null,
      effective_until: null,
      has_pending_alert: state.access_notice_alerts.some(
        (a) =>
          a.destination_id === destinationId &&
          (a.status === 'pending' || a.status === 'in_review'),
      ),
    };
  }

  const freshness = computeNoticeFreshness({
    verifiedAt: active.verified_at,
    effectiveUntil: active.effective_until,
    restrictionType: active.restriction_type,
  });

  const hasAlert = state.access_notice_alerts.some(
    (a) =>
      a.destination_id === destinationId && (a.status === 'pending' || a.status === 'in_review'),
  );

  return {
    ...active,
    ...freshness,
    verification_status: hasAlert
      ? ('disputed' as VerificationLabel)
      : freshness.verification_status,
    has_pending_alert: hasAlert,
  };
}

export function computeVoteSummary(state: TrailLinkStoreState, postId: string) {
  const activeVotes = state.votes.filter((v) => v.post_id === postId && v.is_active);
  let helpful = 0;
  let outdated = 0;
  let corroborate = 0;
  let notUseful = 0;
  let authenticatedVotes = 0;
  let anonymousVotes = 0;

  for (const v of activeVotes) {
    if (v.vote_type === 'useful') helpful += 1;
    else if (v.vote_type === 'outdated') outdated += 1;
    else if (v.vote_type === 'corroborate') corroborate += 1;
    else if (v.vote_type === 'not_useful') notUseful += 1;

    if (v.user_id) authenticatedVotes += 1;
    else anonymousVotes += 1;
  }

  return {
    total: activeVotes.length,
    useful: helpful,
    outdated,
    corroborate,
    not_useful: notUseful,
    authenticated_votes: authenticatedVotes,
    anonymous_votes: anonymousVotes,
  };
}

export function serializePostForPublic(
  state: TrailLinkStoreState,
  post: PostRecord,
  viewerUserId: string | null,
) {
  const voteSummary = computeVoteSummary(state, post.id);
  const freshnessState = computePostFreshness(post.category, post.observed_at);

  // Corroboration check (>= 2 independent signed-in L1+ users on same destination within window or corroborate votes)
  const corroboratingAuthors = new Set(
    state.posts
      .filter(
        (p) =>
          p.destination_id === post.destination_id &&
          p.moderation_status === 'published' &&
          computePostFreshness(p.category, p.observed_at) !== 'stale',
      )
      .map((p) => p.author_id),
  );
  for (const v of state.votes) {
    if (v.post_id === post.id && v.is_active && v.user_id && v.vote_type === 'corroborate') {
      corroboratingAuthors.add(v.user_id);
    }
  }

  let verificationStatus: VerificationLabel = 'recent_visitor_report';
  if (post.moderation_status === 'flagged') {
    verificationStatus = 'disputed';
  } else if (freshnessState === 'stale') {
    verificationStatus = 'outdated';
  } else if (corroboratingAuthors.size >= 2) {
    verificationStatus = 'community_corroborated';
  }

  const displayBody =
    post.moderation_status === 'restricted' && post.is_sanitized_summary
      ? (post.redacted_summary ?? '')
      : post.body;

  const publicMedia = state.media.filter(
    (m) =>
      post.media_ids.includes(m.id) &&
      m.storage_bucket === 'public-media' &&
      (post.moderation_status === 'published' ||
        (post.moderation_status === 'restricted' &&
          post.is_sanitized_summary &&
          m.cleared_for_restricted_post)),
  );

  return {
    id: post.id,
    destination_id: post.destination_id,
    route_id: post.route_id,
    author_id: post.author_id,
    author_name: post.author_name,
    author_tier_snapshot: post.author_tier_snapshot,
    source_type: 'community_report' as const,
    category: post.category,
    title: post.moderation_status === 'restricted' ? null : post.title,
    body: displayBody,
    is_sanitized_summary: post.is_sanitized_summary,
    language: post.language,
    observed_at: post.observed_at,
    published_at: post.published_at,
    created_at: post.created_at,
    edited_at: post.edited_at,
    moderation_status: post.moderation_status,
    verification_status: verificationStatus,
    freshness_state: freshnessState,
    voting_frozen: post.moderation_status !== 'published',
    vote_summary: voteSummary,
    is_own_post: viewerUserId !== null && viewerUserId === post.author_id,
    media: publicMedia.map((m) => ({
      id: m.id,
      mime_type: m.mime_type,
      width: m.width,
      height: m.height,
      data_url: m.data_url,
      exif_gps_verified_absent: m.exif_gps_verified_absent,
    })),
  };
}

export function buildDualSourceAvailability(state: TrailLinkStoreState, destinationId: string) {
  const listings = state.availability_listings.filter((l) => l.destination_id === destinationId);
  return listings.map((listing) => {
    const history = state.availability_updates
      .filter((u) => u.listing_id === listing.id)
      .sort((a, b) => new Date(b.observed_at).getTime() - new Date(a.observed_at).getTime());

    const providerLatestRaw = history.find((u) => u.source_type === 'provider') ?? null;
    const visitorLatestRaw = history.find((u) => u.source_type === 'visitor') ?? null;

    const provider_latest = providerLatestRaw
      ? {
          ...providerLatestRaw,
          verification_status:
            computeAvailabilityFreshness(providerLatestRaw.observed_at) === 'stale'
              ? ('outdated' as VerificationLabel)
              : ('locally_confirmed' as VerificationLabel),
          freshness_state: computeAvailabilityFreshness(providerLatestRaw.observed_at),
        }
      : null;

    const visitor_latest = visitorLatestRaw
      ? {
          ...visitorLatestRaw,
          verification_status:
            computeAvailabilityFreshness(visitorLatestRaw.observed_at) === 'stale'
              ? ('outdated' as VerificationLabel)
              : ('recent_visitor_report' as VerificationLabel),
          freshness_state: computeAvailabilityFreshness(visitorLatestRaw.observed_at),
        }
      : null;

    const discrepancy_detected = Boolean(
      provider_latest &&
      visitor_latest &&
      provider_latest.availability_status !== visitor_latest.availability_status,
    );

    return {
      listing,
      provider_latest,
      visitor_latest,
      discrepancy_detected,
      history_count: history.length,
      history,
    };
  });
}

export function queryExploreDestinations(
  state: TrailLinkStoreState,
  params: {
    q?: string;
    upazila?: string;
    difficulty?: string;
    access_status?: string;
    has_accommodation?: boolean;
  },
) {
  let candidates = state.destinations;

  if (params.upazila && params.upazila !== 'all') {
    candidates = candidates.filter((d) => d.upazila_slug === params.upazila);
  }
  if (params.difficulty && params.difficulty !== 'all') {
    candidates = candidates.filter((d) => d.difficulty === params.difficulty);
  }

  let matchedAliasById = new Map<string, string | undefined>();
  if (params.q && params.q.trim().length > 0) {
    const ranked = searchDestinations(
      candidates.map((d) => ({
        destination_id: d.id,
        slug: d.slug,
        name_en: d.name_en,
        name_bn: d.name_bn,
        upazila_slug: d.upazila_slug,
        aliases: d.aliases,
      })),
      params.q,
    );
    const idOrder = new Map(ranked.map((r, idx) => [r.item.destination_id, idx]));
    matchedAliasById = new Map(ranked.map((r) => [r.item.destination_id, r.matchedAlias]));
    candidates = candidates
      .filter((d) => idOrder.has(d.id))
      .sort((a, b) => (idOrder.get(a.id) ?? 999) - (idOrder.get(b.id) ?? 999));
  }

  const enriched = candidates.map((d) => {
    const officialNotice = getActiveNoticeForDestination(state, d.id);
    const accommodationCount = state.availability_listings.filter(
      (l) => l.destination_id === d.id,
    ).length;
    const routesCount = state.routes.filter(
      (r) => r.moderation_status === 'published' && r.stops.some((s) => s.destination_id === d.id),
    ).length;
    return {
      ...d,
      official_notice: officialNotice,
      accommodation_count: accommodationCount,
      routes_count: routesCount,
      matched_alias: matchedAliasById.get(d.id) ?? null,
    };
  });

  return enriched.filter((d) => {
    if (
      params.access_status &&
      params.access_status !== 'all' &&
      d.official_notice.restriction_type !== params.access_status
    ) {
      return false;
    }
    if (params.has_accommodation && d.accommodation_count === 0) {
      return false;
    }
    return true;
  });
}

export function createIdempotencyHelper(
  state: TrailLinkStoreState,
  actorScope: string,
  idempotencyKey: string,
  endpoint: string,
  payload: unknown,
):
  | { kind: 'replay'; status: number; body: unknown }
  | { kind: 'conflict' }
  | { kind: 'proceed'; requestSha256: string } {
  const hash = computePayloadHash(payload);
  const existing = state.idempotency_records.find(
    (r) => r.actor_scope === actorScope && r.idempotency_key === idempotencyKey,
  );
  if (existing) {
    if (existing.request_sha256 !== hash) {
      return { kind: 'conflict' };
    }
    return { kind: 'replay', status: existing.http_status, body: existing.response_body };
  }
  return { kind: 'proceed', requestSha256: hash };
}

export function recordIdempotency(
  state: TrailLinkStoreState,
  entry: Omit<IdempotencyRecord, 'created_at'>,
): void {
  state.idempotency_records.push({
    ...entry,
    created_at: new Date().toISOString(),
  });
}

export function newUuid(): string {
  return randomUUID();
}
