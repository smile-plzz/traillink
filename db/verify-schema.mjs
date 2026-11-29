import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const rootDir = resolve(import.meta.dirname, '..');
const migrationsDir = join(rootDir, 'db', 'migrations');

const sql0001 = readFileSync(join(migrationsDir, '0001_core_schema.sql'), 'utf8');
const sql0002 = readFileSync(join(migrationsDir, '0002_rls_and_views.sql'), 'utf8');
const sql0003 = readFileSync(join(migrationsDir, '0003_rate_limits_and_retention.sql'), 'utf8');

const allSql = `${sql0001}\n${sql0002}\n${sql0003}`;

function extractTableBody(sql, tableName) {
  const escaped = tableName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(
    `CREATE\\s+TABLE\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?public\\.${escaped}\\s*\\(([\\s\\S]*?)\\n\\);`,
    'i',
  );
  const match = sql.match(regex);
  assert.ok(match, `Expected CREATE TABLE public.${tableName} to exist`);
  return match[1];
}

function extractCreatedTables(sql) {
  const tables = [];
  const regex = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?public\.([a-z0-9_]+)\s*\(/gi;
  let match;
  while ((match = regex.exec(sql)) !== null) {
    tables.push(match[1]);
  }
  return tables;
}

function extractViewBlock(sql, viewName) {
  const escaped = viewName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(
    `CREATE\\s+OR\\s+REPLACE\\s+VIEW\\s+public\\.${escaped}\\b([\\s\\S]*?);`,
    'i',
  );
  const match = sql.match(regex);
  assert.ok(match, `Expected view public.${viewName} to exist`);
  return match[0];
}

function extractPolicyBlock(sql, policyName) {
  const escaped = policyName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`CREATE\\s+POLICY\\s+${escaped}\\b([\\s\\S]*?);`, 'i');
  const match = sql.match(regex);
  assert.ok(match, `Expected RLS policy ${policyName} to exist`);
  return match[0];
}

const checks = [];

function check(name, fn) {
  fn();
  checks.push(name);
}

// 1. Required extensions and types
check('Extensions (postgis, pg_trgm, pgcrypto) and authorization enum types exist in 0001', () => {
  for (const ext of ['postgis', 'pg_trgm', 'pgcrypto']) {
    assert.match(sql0001, new RegExp(`CREATE\\s+EXTENSION\\s+IF\\s+NOT\\s+EXISTS\\s+${ext}`, 'i'));
  }
  for (const enumName of ['app_role', 'verification_tier', 'account_status']) {
    assert.match(sql0001, new RegExp(`CREATE\\s+TYPE\\s+public\\.${enumName}\\s+AS\\s+ENUM`, 'i'));
  }
});

// 2. All MVP tables created & RLS enabled on EVERY table
const coreTables = extractCreatedTables(sql0001);
const extraTables = extractCreatedTables(sql0003);
const allTables = [...coreTables, ...extraTables];

const expectedMvpTables = [
  'users',
  'user_roles',
  'verification_records',
  'administrative_areas',
  'destinations',
  'destination_names',
  'destination_administrative_areas',
  'destination_revisions',
  'destination_suggestions',
  'routes',
  'route_versions',
  'route_stops',
  'posts',
  'post_sensitivity_screenings',
  'post_revisions',
  'vote_identities',
  'votes',
  'vote_anomaly_events',
  'notice_sources',
  'access_notices',
  'access_notice_alerts',
  'availability_listings',
  'provider_listing_assignments',
  'availability_updates',
  'media',
  'moderation_actions',
  'audit_logs',
  'idempotency_records',
];

check('All 28 MVP core tables + rate_limit_buckets are defined', () => {
  assert.ok(coreTables.length >= 27, `Expected >= 27 core tables, got ${coreTables.length}`);
  for (const tbl of expectedMvpTables) {
    assert.ok(coreTables.includes(tbl), `Missing MVP table public.${tbl} in 0001_core_schema.sql`);
  }
  assert.ok(extraTables.includes('rate_limit_buckets'), 'Missing rate_limit_buckets in 0003');
});

check('Every created table enables ROW LEVEL SECURITY', () => {
  for (const tbl of allTables) {
    const rlsRegex = new RegExp(
      `ALTER\\s+TABLE\\s+public\\.${tbl}\\s+ENABLE\\s+ROW\\s+LEVEL\\s+SECURITY\\s*;`,
      'i',
    );
    assert.match(allSql, rlsRegex, `Missing ENABLE ROW LEVEL SECURITY for public.${tbl}`);
  }
});

// 3. All 7 views use security_invoker = true
const expectedViews = [
  'v_current_access_notices',
  'v_access_notice_history',
  'availability_logs',
  'v_latest_dual_availability',
  'v_public_posts',
  'v_public_media',
  'v_verification_audit_logs',
];

check('All 7 views exist in 0002 and specify WITH (security_invoker = true)', () => {
  for (const viewName of expectedViews) {
    const viewSql = extractViewBlock(sql0002, viewName);
    assert.match(
      viewSql,
      /WITH\s*\(\s*security_invoker\s*=\s*true\s*\)/i,
      `View public.${viewName} must declare WITH (security_invoker = true)`,
    );
  }
});

// 4. SECURITY DEFINER live DB lookup helpers
const requiredHelpers = [
  'auth_is_active',
  'auth_current_role',
  'auth_current_tier',
  'auth_is_admin',
  'auth_is_l4_verifier',
  'auth_owns_listing',
];

check('All 6 live DB lookup helpers are SECURITY DEFINER with safe search_path', () => {
  for (const fnName of requiredHelpers) {
    const fnRegex = new RegExp(
      `CREATE\\s+OR\\s+REPLACE\\s+FUNCTION\\s+public\\.${fnName}\\b[\\s\\S]*?SECURITY\\s+DEFINER[\\s\\S]*?SET\\s+search_path\\s*=\\s*public,\\s*pg_temp`,
      'i',
    );
    assert.match(
      sql0002,
      fnRegex,
      `Helper public.${fnName} missing SECURITY DEFINER / search_path`,
    );
  }
});

// 5. Zero raw IP / PII columns on voting tables
check('Zero raw IP or PII columns exist on votes, vote_identities, vote_anomaly_events', () => {
  const forbiddenCols = [
    'ip',
    'ip_address',
    'client_ip',
    'remote_addr',
    'user_agent',
    'email',
    'phone',
  ];
  for (const tbl of ['vote_identities', 'votes', 'vote_anomaly_events']) {
    const body = extractTableBody(sql0001, tbl);
    const colLines = body
      .split('\n')
      .map((line) => line.trim())
      .filter(
        (line) =>
          line && !line.startsWith('--') && !line.startsWith('CHECK') && !line.startsWith('UNIQUE'),
      );
    for (const line of colLines) {
      const colName = line.split(/\s+/)[0]?.toLowerCase();
      assert.ok(
        !forbiddenCols.includes(colName),
        `Forbidden IP/PII column "${colName}" found in public.${tbl}`,
      );
    }
  }
});

// 6. Spatial GiST & trigram GIN indexes
check('Spatial GiST and trigram GIN indexes are created', () => {
  for (const idx of [
    'idx_admin_areas_centroid_gist',
    'idx_admin_areas_boundary_gist',
    'idx_destinations_centroid_gist',
    'idx_route_versions_geom_gist',
    'idx_route_stops_location_gist',
    'idx_availability_listings_loc_gist',
  ]) {
    assert.match(sql0001, new RegExp(`CREATE\\s+INDEX\\s+${idx}\\b[\\s\\S]*?USING\\s+GIST`, 'i'));
  }
  for (const idx of [
    'idx_admin_areas_name_en_trgm',
    'idx_admin_areas_name_bn_trgm',
    'idx_destination_names_norm_trgm',
    'idx_destination_names_text_trgm',
  ]) {
    assert.match(
      sql0001,
      new RegExp(`CREATE\\s+INDEX\\s+${idx}\\b[\\s\\S]*?USING\\s+GIN[\\s\\S]*?gin_trgm_ops`, 'i'),
    );
  }
});

// 7. Append-only triggers & RLS write denials
check('Append-only triggers and REVOKE/RLS protect immutable ledgers', () => {
  const appendOnlyTables = [
    'destination_revisions',
    'route_versions',
    'post_sensitivity_screenings',
    'post_revisions',
    'vote_anomaly_events',
    'access_notices',
    'availability_updates',
    'moderation_actions',
    'audit_logs',
  ];
  for (const tbl of appendOnlyTables) {
    assert.match(
      sql0001,
      new RegExp(
        `BEFORE\\s+UPDATE\\s+OR\\s+DELETE\\s+ON\\s+public\\.${tbl}[\\s\\S]*?EXECUTE\\s+FUNCTION\\s+public\\.prevent_row_mutation\\(\\)`,
        'i',
      ),
      `Missing append-only trigger on public.${tbl}`,
    );
    assert.match(
      sql0002,
      new RegExp(`REVOKE\\s+UPDATE,\\s*DELETE,\\s*TRUNCATE\\s+ON\\s+public\\.${tbl}`, 'i'),
      `Missing REVOKE UPDATE, DELETE, TRUNCATE on public.${tbl}`,
    );
    assert.doesNotMatch(
      sql0002,
      new RegExp(
        `CREATE\\s+POLICY\\s+\\w+\\s+ON\\s+public\\.${tbl}\\s+FOR\\s+(UPDATE|DELETE)\\b`,
        'i',
      ),
      `Append-only table public.${tbl} must NOT define UPDATE or DELETE RLS policies`,
    );
  }
});

// 8. L4 appointment & access_notices invariants
check(
  'L4 appointment trigger supports single-admin bootstrap and blocks non-L4 access_notices writes',
  () => {
    assert.match(
      sql0001,
      /CREATE\s+OR\s+REPLACE\s+FUNCTION\s+public\.enforce_l4_admin_appointment/i,
    );
    assert.match(
      sql0001,
      /v_active_admin_count\s*>\s*1\s+AND\s+NEW\.reviewed_by\s*=\s*NEW\.user_id/i,
    );
    assert.match(sql0001, /CHECK\s*\(\s*verifier_tier_snapshot\s*=\s*'L4'\s*\)/i);

    const noticeInsertPolicy = extractPolicyBlock(sql0002, 'access_notices_insert_l4_only');
    assert.match(noticeInsertPolicy, /public\.auth_is_l4_verifier\(\)/i);
    assert.doesNotMatch(noticeInsertPolicy, /public\.auth_is_admin\(\)/i);
  },
);

// 9. L1+ route creation alignment & G-03 no openness columns on routes
check('L1+ route creation alignment and G-03 route openness exclusion hold', () => {
  const routesBody = extractTableBody(sql0001, 'routes');
  for (const forbidden of [
    'is_open',
    'open_status',
    'access_status',
    'official_access_status',
    'restriction_type',
  ]) {
    assert.doesNotMatch(
      routesBody,
      new RegExp(`\\b${forbidden}\\b`, 'i'),
      `routes table must not contain openness column "${forbidden}" (G-03)`,
    );
  }

  const routeInsertPolicy = extractPolicyBlock(sql0002, 'routes_insert_l1_proposal_or_admin');
  assert.match(routeInsertPolicy, /auth_current_tier\(\)\s*>=\s*'L1'::public\.verification_tier/i);
  assert.match(routeInsertPolicy, /route_source_type\s*=\s*'community_contributed'/i);
  assert.match(routeInsertPolicy, /is_public\s*=\s*FALSE/i);
  assert.match(routeInsertPolicy, /review_status\s+IN\s*\(\s*'draft',\s*'pending_review'\s*\)/i);
});

// 10. Section 7.4 isolation, geo_suggestions privacy, and media EXIF/bucket guardrails
check('Section 7.4 withheld posts, screenings, geo_suggestions, and media guardrails hold', () => {
  const screeningsSelect = extractPolicyBlock(
    sql0002,
    'post_sensitivity_screenings_select_admin_or_l4',
  );
  assert.match(screeningsSelect, /auth_is_admin\(\)/i);
  assert.match(screeningsSelect, /auth_is_l4_verifier\(\)/i);
  assert.doesNotMatch(screeningsSelect, /author_id/i);

  const postsSelect = extractPolicyBlock(sql0002, 'posts_select_isolation');
  assert.match(
    postsSelect,
    /moderation_status\s+IN\s*\(\s*'published',\s*'flagged',\s*'restricted'\s*\)/i,
  );
  assert.doesNotMatch(postsSelect, /'withheld_review'/i);
  assert.doesNotMatch(postsSelect, /'under_review'/i);

  const suggestionsSelect = extractPolicyBlock(sql0002, 'destination_suggestions_select_scoped');
  assert.match(suggestionsSelect, /status\s+IN\s*\(\s*'approved',\s*'partially_approved'\s*\)/i);
  assert.match(suggestionsSelect, /submitted_by\s*=\s*public\.auth_current_user_id\(\)/i);

  const mediaBody = extractTableBody(sql0001, 'media');
  assert.match(mediaBody, /exif_stripped_at/i);
  assert.match(mediaBody, /exif_gps_verified_absent/i);
  assert.match(
    mediaBody,
    /storage_bucket\s+IN\s*\(\s*'public-media',\s*'private-quarantine'\s*\)/i,
  );
  assert.doesNotMatch(mediaBody, /'verification_evidence'/i);
});

// 11. Migration 0003 atomic rate limits & 30-day retention purges
check('Migration 0003 defines atomic rate-limit RPC and 30-day purge functions', () => {
  assert.match(
    sql0003,
    /CREATE\s+OR\s+REPLACE\s+FUNCTION\s+public\.consume_rate_limit_bucket\s*\(/i,
  );
  assert.match(sql0003, /ON\s+CONFLICT\s*\(\s*bucket_key\s*\)\s*DO\s+UPDATE/i);
  assert.match(
    sql0003,
    /CREATE\s+OR\s+REPLACE\s+FUNCTION\s+public\.purge_expired_vote_anomalies\s*\(/i,
  );
  assert.match(sql0003, /DELETE\s+FROM\s+public\.vote_anomaly_events/i);
  assert.match(
    sql0003,
    /CREATE\s+OR\s+REPLACE\s+FUNCTION\s+public\.purge_expired_rejected_withheld_posts\s*\(/i,
  );
  assert.match(sql0003, /\[PURGED_SECTION_7_4_30D\]/);
});

console.log(`Schema & RLS verification passed (${checks.length} checks):`);
for (const name of checks) {
  console.log(`  [PASS] ${name}`);
}
