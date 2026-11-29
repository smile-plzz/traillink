import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { createSessionToken } from '@/auth/session';
import { resetRateLimitBucketsForTest } from '@/server/rate-limit';
import { loadStore, resetStoreForTest } from '@/server/store';
import { sanitizeAndStripExif } from '@/server/exif';
import { POST as registerPost } from '@/app/api/v1/auth/register/route';
import { POST as createPost, GET as getPosts } from '@/app/api/v1/posts/route';
import { GET as getSinglePost } from '@/app/api/v1/posts/[postId]/route';
import { POST as castVote } from '@/app/api/v1/votes/route';
import { POST as publishNotice, GET as getNotices } from '@/app/api/v1/notices/route';
import { POST as postAvailability, PUT as putAvailability } from '@/app/api/v1/availability/route';
import { POST as postSync } from '@/app/api/v1/sync/route';
import { GET as getOfflinePack } from '@/app/api/v1/sync/packs/[destinationId]/route';
import { POST as redactOrModerate } from '@/app/api/v1/admin/moderation/posts/[postId]/action/route';
import { POST as postSuggestion } from '@/app/api/v1/suggestions/route';
import { POST as decideSuggestion } from '@/app/api/v1/admin/suggestions/[suggestionId]/decision/route';
import sharp from 'sharp';

function makeJsonReq(
  url: string,
  method: string,
  body?: unknown,
  headers: Record<string, string> = {},
): NextRequest {
  return new NextRequest(url, {
    method,
    headers: {
      'content-type': 'application/json',
      ...headers,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

describe('Must-Pass Scenarios & Guardrail API Integration Tests', () => {
  beforeEach(() => {
    process.env.TRAILLINK_MEMORY_STORE = '1';
    resetStoreForTest();
    resetRateLimitBucketsForTest();
  });

  it('Scenario 1: 10+ votes claiming open do not override L4 closed/restricted notice; non-L4 admin gets 403', async () => {
    const state = loadStore();
    const baklaiId = state.destinations.find((d) => d.slug === 'baklai-para')!.id;
    const adminUser = state.users.find((u) => u.email === 'admin@traillink.bd')!;
    const adminToken = createSessionToken(adminUser.id);
    const trekkerUser = state.users.find((u) => u.email === 'trekker@traillink.bd')!;
    const trekkerToken = createSessionToken(trekkerUser.id);

    // Non-L4 admin CANNOT publish official notices
    const forbiddenRes = await publishNotice(
      makeJsonReq(
        'http://localhost/api/v1/notices',
        'POST',
        {
          destination_id: baklaiId,
          restriction_type: 'open',
          summary_en: 'Trying without L4',
          summary_bn: 'L4 ছাড়া চেষ্টা',
          source_reference: 'Test',
        },
        {
          authorization: `Bearer ${adminToken}`,
          'idempotency-key': crypto.randomUUID(),
        },
      ),
    );
    expect(forbiddenRes.status).toBe(403);

    // Trekker publishes post claiming route is open
    const postRes = await createPost(
      makeJsonReq(
        'http://localhost/api/v1/posts',
        'POST',
        {
          destination_id: baklaiId,
          category: 'trail_condition',
          body: 'We walked through and think it feels open.',
          language: 'en',
          observed_at: new Date(Date.now() - 3_600_000).toISOString(),
        },
        {
          authorization: `Bearer ${trekkerToken}`,
          'idempotency-key': crypto.randomUUID(),
        },
      ),
    );
    expect(postRes.status).toBe(201);
    const postJson = (await postRes.json()) as { item: { id: string } };

    // 10 anonymous voters cast helpful votes on that post
    for (let i = 0; i < 10; i++) {
      const vRes = await castVote(
        makeJsonReq(
          'http://localhost/api/v1/votes',
          'POST',
          { post_id: postJson.item.id, vote_type: 'useful' },
          {
            'idempotency-key': crypto.randomUUID(),
            'x-anonymous-voting-id': crypto.randomUUID(),
          },
        ),
      );
      expect(vRes.status).toBe(201);
    }

    // Official Baklai notice MUST remain "restricted"
    const noticesRes = await getNotices(
      makeJsonReq(`http://localhost/api/v1/notices?destination_id=${baklaiId}`, 'GET'),
    );
    const noticesJson = (await noticesRes.json()) as {
      items: Array<{ notice: { restriction_type: string; verification_status: string } }>;
    };
    expect(noticesJson.items[0]?.notice.restriction_type).toBe('restricted');
    expect(noticesJson.items[0]?.notice.verification_status).toBe('officially_verified');
  });

  it('Scenario 2: Provider vs Visitor dual-source availability stays separate & strictly append-only', async () => {
    const state = loadStore();
    const listing = state.availability_listings.find((l) => l.slug === 'darjeeling-para-cottage')!;
    const trekker = state.users.find((u) => u.email === 'trekker@traillink.bd')!;
    const trekkerToken = createSessionToken(trekker.id);

    // Non-L3 trekker CANNOT post provider-sourced availability
    const badProviderRes = await postAvailability(
      makeJsonReq(
        'http://localhost/api/v1/availability',
        'POST',
        {
          listing_id: listing.id,
          source_type: 'provider',
          availability_status: 'available',
          observed_at: new Date(Date.now() - 3_600_000).toISOString(),
        },
        {
          authorization: `Bearer ${trekkerToken}`,
          'idempotency-key': crypto.randomUUID(),
        },
      ),
    );
    expect(badProviderRes.status).toBe(403);

    // Visitor posts full update -> preserves prior history rows (append-only)
    const vRes = await postAvailability(
      makeJsonReq(
        'http://localhost/api/v1/availability',
        'POST',
        {
          listing_id: listing.id,
          source_type: 'visitor',
          availability_status: 'full',
          available_beds: 0,
          observed_at: new Date(Date.now() - 1_800_000).toISOString(),
        },
        {
          authorization: `Bearer ${trekkerToken}`,
          'idempotency-key': crypto.randomUUID(),
        },
      ),
    );
    expect(vRes.status).toBe(201);
    const vJson = (await vRes.json()) as {
      panels: Array<{ listing: { id: string }; history_count: number }>;
    };
    const panel = vJson.panels.find((p) => p.listing.id === listing.id);
    expect(panel?.history_count).toBeGreaterThanOrEqual(2);

    // PUT on availability is explicitly rejected (405)
    const putRes = await putAvailability();
    expect(putRes.status).toBe(405);
  });

  it('Scenario 3: Section 7.4 tactical/patrol post is withheld privately, voting frozen, and L4/admin can redact', async () => {
    const state = loadStore();
    const baklaiId = state.destinations.find((d) => d.slug === 'baklai-para')!.id;
    const trekker = state.users.find((u) => u.email === 'trekker@traillink.bd')!;
    const trekkerToken = createSessionToken(trekker.id);
    const verifier = state.users.find((u) => u.email === 'verifier@traillink.bd')!;
    const verifierToken = createSessionToken(verifier.id);

    const postRes = await createPost(
      makeJsonReq(
        'http://localhost/api/v1/posts',
        'POST',
        {
          destination_id: baklaiId,
          category: 'trail_condition',
          body: 'Patrol schedule shifts at 5am and checkpoint staffing is 6 soldiers.',
          language: 'en',
          observed_at: new Date(Date.now() - 3_600_000).toISOString(),
        },
        {
          authorization: `Bearer ${trekkerToken}`,
          'idempotency-key': crypto.randomUUID(),
        },
      ),
    );
    expect(postRes.status).toBe(202);
    const withheld = (await postRes.json()) as { id: string; moderation_status: string };
    expect(withheld.moderation_status).toBe('withheld_review');

    // Excluded from public feeds & returns 404 to public visitor
    const publicFeed = await getPosts(
      makeJsonReq(`http://localhost/api/v1/posts?destination_id=${baklaiId}`, 'GET'),
    );
    const feedJson = (await publicFeed.json()) as { items: Array<{ id: string }> };
    expect(feedJson.items.some((p) => p.id === withheld.id)).toBe(false);

    const directAnon = await getSinglePost(
      makeJsonReq(`http://localhost/api/v1/posts/${withheld.id}`, 'GET'),
      { params: Promise.resolve({ postId: withheld.id }) },
    );
    expect(directAnon.status).toBe(404);

    // Voting is frozen on withheld item (409)
    const voteFrozen = await castVote(
      makeJsonReq(
        'http://localhost/api/v1/votes',
        'POST',
        { post_id: withheld.id, vote_type: 'useful' },
        { 'idempotency-key': crypto.randomUUID(), 'x-anonymous-voting-id': crypto.randomUUID() },
      ),
    );
    expect(voteFrozen.status).toBe(409);

    // L4 verifier publishes sanitized non-tactical summary
    const redactRes = await redactOrModerate(
      makeJsonReq(
        `http://localhost/api/v1/admin/moderation/posts/${withheld.id}/action`,
        'POST',
        {
          action: 'redact',
          reason: 'Removed tactical details, kept travel safety warning.',
          redacted_summary: 'Transit requires prior clearance from local authorities.',
        },
        {
          authorization: `Bearer ${verifierToken}`,
          'idempotency-key': crypto.randomUUID(),
        },
      ),
      { params: Promise.resolve({ postId: withheld.id }) },
    );
    expect(redactRes.status).toBe(200);
  });

  it('Scenario 4: Offline destination pack carries last_synced_at, verified_at, and non-live warning', async () => {
    const res = await getOfflinePack(
      makeJsonReq('http://localhost/api/v1/sync/packs/baklai-para', 'GET'),
      { params: Promise.resolve({ destinationId: 'baklai-para' }) },
    );
    expect(res.status).toBe(200);
    const pack = (await res.json()) as {
      last_synced_at: string;
      offline_warning_en: string;
      official_notice: { verified_at: string };
    };
    expect(pack.last_synced_at).toBeTruthy();
    expect(pack.official_notice.verified_at).toBeTruthy();
    expect(pack.offline_warning_en).toContain('Verify Locally Before Travel');
  });

  it('Scenario 5: Anonymous visitor voting twice from same browser identity counts only one active vote', async () => {
    const state = loadStore();
    const postId = state.posts[0]!.id;
    const anonUuid = crypto.randomUUID();

    const first = await castVote(
      makeJsonReq(
        'http://localhost/api/v1/votes',
        'POST',
        { post_id: postId, vote_type: 'useful' },
        { 'idempotency-key': crypto.randomUUID(), 'x-anonymous-voting-id': anonUuid },
      ),
    );
    const firstJson = (await first.json()) as { vote_summary: { total: number } };

    const second = await castVote(
      makeJsonReq(
        'http://localhost/api/v1/votes',
        'POST',
        { post_id: postId, vote_type: 'useful' },
        { 'idempotency-key': crypto.randomUUID(), 'x-anonymous-voting-id': anonUuid },
      ),
    );
    const secondJson = (await second.json()) as { vote_summary: { total: number } };

    expect(secondJson.vote_summary.total).toBe(firstJson.vote_summary.total);
  });

  it('Scenario 6: Offline draft replayed twice via POST /sync produces exactly one post', async () => {
    const state = loadStore();
    const bogaId = state.destinations.find((d) => d.slug === 'boga-lake')!.id;
    const trekker = state.users.find((u) => u.email === 'trekker@traillink.bd')!;
    const trekkerToken = createSessionToken(trekker.id);
    const itemIdemKey = crypto.randomUUID();

    const syncPayload = {
      items: [
        {
          idempotency_key: itemIdemKey,
          operation_type: 'post_create',
          payload: {
            destination_id: bogaId,
            category: 'water_weather',
            body: 'Clear morning weather at Boga Lake.',
            language: 'en',
            observed_at: new Date(Date.now() - 3_600_000).toISOString(),
          },
        },
      ],
    };

    const s1 = await postSync(
      makeJsonReq('http://localhost/api/v1/sync', 'POST', syncPayload, {
        authorization: `Bearer ${trekkerToken}`,
        'idempotency-key': crypto.randomUUID(),
      }),
    );
    expect(s1.status).toBe(200);

    // Replay same item key in a new batch request
    const s2 = await postSync(
      makeJsonReq('http://localhost/api/v1/sync', 'POST', syncPayload, {
        authorization: `Bearer ${trekkerToken}`,
        'idempotency-key': crypto.randomUUID(),
      }),
    );
    expect(s2.status).toBe(200);

    const matchingPosts = loadStore().posts.filter(
      (p) => p.body === 'Clear morning weather at Boga Lake.',
    );
    expect(matchingPosts).toHaveLength(1);
  });

  it('Instant L1 registration + EXIF GPS stripping + atomic geo suggestion merge', async () => {
    const regRes = await registerPost(
      makeJsonReq('http://localhost/api/v1/auth/register', 'POST', {
        email: 'fresh-hiker@example.com',
        password: 'Password123!',
        display_name: 'Fresh Hiker',
        role: 'trekker',
      }),
    );
    expect(regRes.status).toBe(201);
    const regJson = (await regRes.json()) as {
      user: { verification_tier: string; account_status: string };
      session_token: string;
    };
    expect(regJson.user.verification_tier).toBe('L1');
    expect(regJson.user.account_status).toBe('active');

    // EXIF GPS stripping verification via sharp
    const jpegWithExif = await sharp({
      create: { width: 32, height: 32, channels: 3, background: { r: 10, g: 100, b: 50 } },
    })
      .withMetadata({ exif: { IFD0: { Make: 'TestCameraGPS' } } })
      .jpeg()
      .toBuffer();
    const stripped = await sanitizeAndStripExif(jpegWithExif);
    expect(stripped.exifGpsVerifiedAbsent).toBe(true);
    expect((await sharp(stripped.buffer).metadata()).exif).toBeUndefined();

    // Geo suggestion stays separate until admin merges preserving destination_id
    const state = loadStore();
    const baklai = state.destinations.find((d) => d.slug === 'baklai-para')!;
    const sugRes = await postSuggestion(
      makeJsonReq(
        'http://localhost/api/v1/suggestions',
        'POST',
        {
          destination_id: baklai.id,
          suggestion_type: 'edit_existing',
          proposed_name_en: 'Baklai Para',
          proposed_name_bn: 'বাকলাই পাড়া',
          proposed_aliases: ['Baklai Bawm Para'],
          upazila_slug: 'thanchi',
          rationale: 'Add commonly used local community name.',
        },
        {
          authorization: `Bearer ${regJson.session_token}`,
          'idempotency-key': crypto.randomUUID(),
        },
      ),
    );
    expect(sugRes.status).toBe(201);
    const sugJson = (await sugRes.json()) as { item: { id: string } };

    const admin = state.users.find((u) => u.email === 'admin@traillink.bd')!;
    const adminToken = createSessionToken(admin.id);
    const mergeRes = await decideSuggestion(
      makeJsonReq(
        `http://localhost/api/v1/admin/suggestions/${sugJson.item.id}/decision`,
        'POST',
        { decision: 'approve', decision_rationale: 'Verified alias' },
        {
          authorization: `Bearer ${adminToken}`,
          'idempotency-key': crypto.randomUUID(),
        },
      ),
      { params: Promise.resolve({ suggestionId: sugJson.item.id }) },
    );
    expect(mergeRes.status).toBe(200);
    const updatedBaklai = loadStore().destinations.find((d) => d.id === baklai.id)!;
    expect(updatedBaklai.aliases.some((a) => a.value === 'Baklai Bawm Para')).toBe(true);
  });
});
