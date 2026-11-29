import { describe, expect, it } from 'vitest';
import enMessages from '@/i18n/messages/en.json';
import bnMessages from '@/i18n/messages/bn.json';
import seedJson from '@db/seed/bandarban-seed.json';
import { searchDestinations } from '@/i18n/transliteration';
import { evaluateSection74Sensitivity } from '@/server/sensitivity';
import {
  canAppointTier,
  canContributeCommunity,
  canCreateRouteProposal,
  canPublishOfficialNotice,
  canSubmitProviderAvailability,
  computeCapabilitiesSummary,
} from '@/auth/rbac';
import { computeNoticeFreshness, computePostFreshness } from '@/server/freshness';
import { ANONYMOUS_PRINCIPAL, type AuthPrincipal } from '@/auth/types';

function flattenKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...flattenKeys(v as Record<string, unknown>, full));
    } else {
      keys.push(full);
    }
  }
  return keys.sort();
}

describe('Bilingual & Transliteration Search (FR-LANG, FR-GEO-03)', () => {
  const corpus = seedJson.destinations.map((d) => ({
    destination_id: d.id,
    slug: d.slug,
    name_en: d.name_en,
    name_bn: d.name_bn,
    upazila_slug: d.upazila_slug,
    aliases: d.aliases,
  }));

  it('resolves Baklai Para across English, alternate spelling, and Bangla', () => {
    for (const q of ['Baklai Para', 'Boklai Para', 'বাকলাই পাড়া', 'baklai']) {
      const res = searchDestinations(corpus, q);
      expect(res[0]?.item.slug).toBe('baklai-para');
    }
  });

  it('resolves Tajingdong / Tazingdong, Boarding / Boparding / Boardinghpara, and Keokradong / Kewkradong', () => {
    expect(searchDestinations(corpus, 'Tazingdong')[0]?.item.slug).toBe('tajingdong');
    expect(searchDestinations(corpus, 'Boparding')[0]?.item.slug).toBe('boarding-para');
    expect(searchDestinations(corpus, 'Boardinghpara')[0]?.item.slug).toBe('boarding-para');
    expect(searchDestinations(corpus, 'kewkradong')[0]?.item.slug).toBe('keokradong');
    expect(searchDestinations(corpus, 'বগালেক')[0]?.item.slug).toBe('boga-lake');
  });

  it('maintains 100% key parity between en.json and bn.json and avoids forbidden "live" copy', () => {
    const enKeys = flattenKeys(enMessages);
    const bnKeys = flattenKeys(bnMessages);
    expect(enKeys).toEqual(bnKeys);

    // Ensure "live" is not used as a status label in notices/availability/offline
    expect(JSON.stringify(enMessages.notices).toLowerCase()).not.toContain('"live');
    expect(JSON.stringify(enMessages.availability).toLowerCase()).not.toContain(
      'live availability',
    );
    expect(enMessages.common.trust.cached_not_live.toLowerCase()).not.toMatch(/\blive\b(?!.*not)/);
  });
});

describe('Section 7.4 Sensitivity Classifier (FR-POST-07, FR-POST-08)', () => {
  it('withholds English, Bangla, and Banglish tactical/patrol/circumvention details', () => {
    expect(
      evaluateSection74Sensitivity({
        body: 'Army convoy and patrol team spotted with checkpoint staffing count at 4am.',
      }).isSensitive,
    ).toBe(true);

    expect(
      evaluateSection74Sensitivity({
        body: 'চেকপোস্ট এড়িয়ে লুকিয়ে যাওয়ার পথ আছে এবং সেনা টহল চলছে।',
      }).isSensitive,
    ).toBe(true);

    expect(
      evaluateSection74Sensitivity({
        body: 'Sena tohol cholche checkpost er piche.',
      }).isSensitive,
    ).toBe(true);
  });

  it('allows ordinary administrative permit & trail condition reports', () => {
    const normal = evaluateSection74Sensitivity({
      category: 'trail_condition',
      body: 'Ruma Bazar registration office requires NID copy before 2 PM; trail to Darjeeling Para is dry.',
    });
    expect(normal.isSensitive).toBe(false);
  });
});

describe('Two-Axis RBAC & Verification Matrix (FR-VER, G-01)', () => {
  const trekkerL1: AuthPrincipal = {
    user_id: 'u1',
    email: 't@example.com',
    display_name: 'Trekker',
    role: 'trekker',
    verification_tier: 'L1',
    account_status: 'active',
    created_at: new Date().toISOString(),
    assigned_listing_ids: [],
    is_authenticated: true,
  };

  const organiserL1: AuthPrincipal = {
    ...trekkerL1,
    user_id: 'u2',
    role: 'organiser',
  };

  const adminL1: AuthPrincipal = {
    ...trekkerL1,
    user_id: 'u3',
    role: 'admin',
  };

  const verifierL4: AuthPrincipal = {
    ...adminL1,
    user_id: 'u4',
    verification_tier: 'L4',
  };

  const providerL3: AuthPrincipal = {
    ...trekkerL1,
    user_id: 'u5',
    role: 'provider',
    verification_tier: 'L3',
    assigned_listing_ids: ['listing-1'],
  };

  it('grants identical capabilities to organiser and trekker (FR-VER-03)', () => {
    expect(computeCapabilitiesSummary(organiserL1).capabilities).toEqual(
      computeCapabilitiesSummary(trekkerL1).capabilities,
    );
  });

  it('enforces Gate G1 L1+ route proposals & denies L0 contributions', () => {
    expect(canContributeCommunity(ANONYMOUS_PRINCIPAL)).toBe(false);
    expect(canCreateRouteProposal(trekkerL1)).toBe(true);
  });

  it('strictly separates admin role from L4 notice publishing authority', () => {
    expect(canPublishOfficialNotice(adminL1)).toBe(false);
    expect(canPublishOfficialNotice(verifierL4)).toBe(true);
  });

  it('enforces L3 provider listing ownership and single-admin vs dual-admin L4 bootstrap', () => {
    expect(canSubmitProviderAvailability(providerL3, 'listing-1')).toBe(true);
    expect(canSubmitProviderAvailability(providerL3, 'listing-other')).toBe(false);
    expect(canAppointTier(adminL1, adminL1.user_id!, 'L4', 1).allowed).toBe(true);
    expect(canAppointTier(adminL1, adminL1.user_id!, 'L4', 2).allowed).toBe(false);
  });
});

describe('Freshness Windows (POL-TRUST-001)', () => {
  it('marks expired official notices outdated without changing restriction status', () => {
    const expired = computeNoticeFreshness({
      verifiedAt: new Date(Date.now() - 10 * 86_400_000).toISOString(),
      effectiveUntil: new Date(Date.now() - 3_600_000).toISOString(),
      restrictionType: 'closed',
    });
    expect(expired.is_expired).toBe(true);
    expect(expired.freshness_state).toBe('stale');
    expect(expired.verification_status).toBe('outdated');
  });

  it('evaluates 48h water_weather freshness correctly', () => {
    expect(
      computePostFreshness('water_weather', new Date(Date.now() - 12 * 3_600_000).toISOString()),
    ).toBe('fresh');
    expect(
      computePostFreshness('water_weather', new Date(Date.now() - 60 * 3_600_000).toISOString()),
    ).toBe('aging');
    expect(
      computePostFreshness('water_weather', new Date(Date.now() - 120 * 3_600_000).toISOString()),
    ).toBe('stale');
  });
});
