import type { NextRequest } from 'next/server';
import { type z } from 'zod';
import { extractSessionUserId, resolveAnonymousVotingIdentity } from '../auth/session';
import { ANONYMOUS_PRINCIPAL, type AuthPrincipal } from '../auth/types';
import { apiError } from './errors';
import { createIdempotencyHelper, loadStore, toPrincipal, type TrailLinkStoreState } from './store';

export const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const BANDARBAN_BOUNDS = {
  minLng: 91.95,
  maxLng: 92.85,
  minLat: 20.9,
  maxLat: 22.55,
} as const;

export function isWithinBandarbanBounds(lat: number, lng: number): boolean {
  return (
    lat >= BANDARBAN_BOUNDS.minLat &&
    lat <= BANDARBAN_BOUNDS.maxLat &&
    lng >= BANDARBAN_BOUNDS.minLng &&
    lng <= BANDARBAN_BOUNDS.maxLng
  );
}

export function isFutureIsoDate(iso: string): boolean {
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) return true;
  // Allow 5 minutes of minor clock skew
  return ms > Date.now() + 5 * 60 * 1000;
}

export function resolveRequestPrincipal(
  req: NextRequest,
  state: TrailLinkStoreState,
): AuthPrincipal {
  const userId = extractSessionUserId(req);
  if (!userId) return ANONYMOUS_PRINCIPAL;
  const user = state.users.find((u) => u.id === userId);
  return toPrincipal(user);
}

export function requireIdempotencyKey(
  req: NextRequest,
  bodyKey?: string | null,
): { ok: true; key: string } | { ok: false; response: ReturnType<typeof apiError> } {
  const headerKey = req.headers.get('idempotency-key')?.trim();
  const key = headerKey || bodyKey?.trim() || '';
  if (!key || !UUID_V4_REGEX.test(key)) {
    return {
      ok: false,
      response: apiError(
        400,
        'IDEMPOTENCY_KEY_MISSING',
        'errors.http.422_validation_failed',
        'A valid UUIDv4 Idempotency-Key header is required on mutating requests.',
      ),
    };
  }
  return { ok: true, key };
}

export async function parseJsonBody<T>(
  req: NextRequest,
  schema: z.ZodType<T, z.ZodTypeDef, unknown>,
): Promise<{ ok: true; data: T } | { ok: false; response: ReturnType<typeof apiError> }> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return {
      ok: false,
      response: apiError(
        400,
        'BAD_REQUEST',
        'errors.http.422_validation_failed',
        'Invalid JSON body.',
      ),
    };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      response: apiError(
        422,
        'VALIDATION_ERROR',
        'errors.http.422_validation_failed',
        'Request validation failed.',
        { issues: parsed.error.issues },
      ),
    };
  }
  return { ok: true, data: parsed.data };
}

export function checkIdempotency(
  state: TrailLinkStoreState,
  principal: AuthPrincipal,
  req: NextRequest,
  idempotencyKey: string,
  endpoint: string,
  payload: unknown,
) {
  const anon = resolveAnonymousVotingIdentity(req);
  const actorScope = principal.user_id
    ? `user:${principal.user_id}`
    : `anon:${anon.identityDigest || 'public'}`;
  return {
    actorScope,
    check: createIdempotencyHelper(state, actorScope, idempotencyKey, endpoint, payload),
  };
}

export function getStoreAndPrincipal(req: NextRequest) {
  const state = loadStore();
  const principal = resolveRequestPrincipal(req, state);
  return { state, principal };
}
