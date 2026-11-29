import type { FreshnessState, VerificationLabel } from '@design/tokens';

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

export function computeNoticeFreshness(params: {
  verifiedAt: string | null;
  effectiveUntil: string | null;
  restrictionType: string;
  nowMs?: number;
}): {
  freshness_state: FreshnessState;
  is_expired: boolean;
  verification_status: VerificationLabel;
} {
  const now = params.nowMs ?? Date.now();
  if (params.restrictionType === 'unverified' || !params.verifiedAt) {
    return {
      freshness_state: 'stale',
      is_expired: false,
      verification_status: 'unverified',
    };
  }

  const verifiedMs = new Date(params.verifiedAt).getTime();
  const ageDays = Math.max(0, (now - verifiedMs) / DAY_MS);

  if (params.effectiveUntil) {
    const untilMs = new Date(params.effectiveUntil).getTime();
    if (now >= untilMs) {
      return {
        freshness_state: 'stale',
        is_expired: true,
        verification_status: 'outdated',
      };
    }
    if (untilMs - now <= 24 * HOUR_MS || ageDays > 7) {
      return {
        freshness_state: 'aging',
        is_expired: false,
        verification_status: 'officially_verified',
      };
    }
    return {
      freshness_state: 'fresh',
      is_expired: false,
      verification_status: 'officially_verified',
    };
  }

  if (ageDays > 14) {
    return {
      freshness_state: 'stale',
      is_expired: false,
      verification_status: 'outdated',
    };
  }
  if (ageDays > 7) {
    return {
      freshness_state: 'aging',
      is_expired: false,
      verification_status: 'officially_verified',
    };
  }
  return {
    freshness_state: 'fresh',
    is_expired: false,
    verification_status: 'officially_verified',
  };
}

export function computePostFreshness(
  category: string,
  observedAt: string,
  nowMs = Date.now(),
): FreshnessState {
  const ageHours = Math.max(0, (nowMs - new Date(observedAt).getTime()) / HOUR_MS);
  const ageDays = ageHours / 24;

  switch (category) {
    case 'water_weather':
      if (ageHours > 96) return 'stale';
      if (ageHours > 48) return 'aging';
      return 'fresh';
    case 'sensitive_safety':
      if (ageDays > 7) return 'stale';
      if (ageHours > 48) return 'aging';
      return 'fresh';
    case 'trail_condition':
      if (ageDays > 14) return 'stale';
      if (ageDays > 7) return 'aging';
      return 'fresh';
    case 'transport':
      if (ageDays > 21) return 'stale';
      if (ageDays > 7) return 'aging';
      return 'fresh';
    case 'general_note':
    default:
      if (ageDays > 90) return 'stale';
      if (ageDays > 30) return 'aging';
      return 'fresh';
  }
}

export function computeAvailabilityFreshness(
  observedAt: string | null | undefined,
  nowMs = Date.now(),
): FreshnessState {
  if (!observedAt) return 'stale';
  const ageHours = Math.max(0, (nowMs - new Date(observedAt).getTime()) / HOUR_MS);
  if (ageHours > 96) return 'stale';
  if (ageHours > 48) return 'aging';
  return 'fresh';
}
