import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import type { NextRequest, NextResponse } from 'next/server';

export const SESSION_COOKIE_NAME = 'tl_session';
export const ANON_VOTING_COOKIE_NAME = 'tl_anon_vid';
export const CLEARANCE_COOKIE_NAME = 'tl_vote_clearance';

interface SessionPayload {
  uid: string;
  exp: number;
}

function getSessionSecret(): string {
  return (
    process.env.SESSION_SIGNING_SECRET ||
    process.env.VOTING_TOKEN_SIGNING_SECRET ||
    'traillink-local-dev-session-secret-not-for-prod'
  );
}

function getVotingSigningSecret(): string {
  return (
    process.env.VOTING_TOKEN_SIGNING_SECRET || 'traillink-local-dev-voting-sign-secret-not-for-prod'
  );
}

function getVotingHmacSecret(): string {
  return process.env.VOTING_HMAC_SECRET || 'traillink-local-dev-voting-hmac-secret-not-for-prod';
}

function signString(value: string, secret: string): string {
  return createHmac('sha256', secret).update(value).digest('base64url');
}

function verifySignature(value: string, sig: string, secret: string): boolean {
  const expected = signString(value, secret);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function createSessionToken(userId: string, ttlSeconds = 7 * 24 * 3600): string {
  const payload: SessionPayload = {
    uid: userId,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = signString(encoded, getSessionSecret());
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined | null): string | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  if (!verifySignature(encoded, sig, getSessionSecret())) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.uid || typeof parsed.exp !== 'number') return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed.uid;
  } catch {
    return null;
  }
}

export function extractSessionUserId(req: NextRequest): string | null {
  const authHeader = req.headers.get('authorization');
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const verified = verifySessionToken(token);
    if (verified) return verified;
  }
  const cookieToken = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(cookieToken);
}

export function setSessionCookie(res: NextResponse, token: string): void {
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 7 * 24 * 3600,
  });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
}

/**
 * Anonymous Voting Identity (`T-109`):
 * - Signed `tl_anon_vid` cookie (`<uuid>.<hmac>`) or client-supplied `X-Anonymous-Voting-Id` UUID.
 * - Rejects malformed/tampered `tl_anon_vid` cookies (`invalidCookie: true`).
 * - Server hashes the raw UUID with `VOTING_HMAC_SECRET` before persistence.
 */
export function resolveAnonymousVotingIdentity(req: NextRequest): {
  rawToken: string;
  identityDigest: string;
  shouldSetCookie: boolean;
  invalidCookie: boolean;
} {
  const existingCookie = req.cookies.get(ANON_VOTING_COOKIE_NAME)?.value;
  if (existingCookie) {
    const dot = existingCookie.lastIndexOf('.');
    if (dot <= 0) {
      return { rawToken: '', identityDigest: '', shouldSetCookie: false, invalidCookie: true };
    }
    const rawUuid = existingCookie.slice(0, dot);
    const sig = existingCookie.slice(dot + 1);
    if (!verifySignature(rawUuid, sig, getVotingSigningSecret())) {
      return { rawToken: '', identityDigest: '', shouldSetCookie: false, invalidCookie: true };
    }
    return {
      rawToken: rawUuid,
      identityDigest: hashAnonymousVotingToken(rawUuid),
      shouldSetCookie: false,
      invalidCookie: false,
    };
  }

  const headerUuid = req.headers.get('x-anonymous-voting-id')?.trim();
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (headerUuid && uuidRegex.test(headerUuid)) {
    return {
      rawToken: headerUuid,
      identityDigest: hashAnonymousVotingToken(headerUuid),
      shouldSetCookie: true,
      invalidCookie: false,
    };
  }

  const freshUuid = randomUUID();
  return {
    rawToken: freshUuid,
    identityDigest: hashAnonymousVotingToken(freshUuid),
    shouldSetCookie: true,
    invalidCookie: false,
  };
}

export function hashAnonymousVotingToken(rawUuid: string): string {
  return createHmac('sha256', getVotingHmacSecret()).update(rawUuid).digest('hex');
}

export function setAnonymousVotingCookie(res: NextResponse, rawUuid: string): void {
  const sig = signString(rawUuid, getVotingSigningSecret());
  res.cookies.set(ANON_VOTING_COOKIE_NAME, `${rawUuid}.${sig}`, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 180 * 24 * 3600,
  });
}

export function computeEphemeralSubnetHash(req: NextRequest): string {
  const fwd = req.headers.get('x-forwarded-for') ?? req.headers.get('x-real-ip') ?? '127.0.0.1';
  const ip = fwd.split(',')[0]?.trim() ?? '127.0.0.1';
  // Coarse /24 prefix only; never store raw IP
  const coarse = ip.includes('.') ? ip.split('.').slice(0, 3).join('.') + '.0/24' : 'ipv6:/48';
  const hourBucket = new Date().toISOString().slice(0, 13);
  const salt = process.env.ROTATING_SUBNET_SALT_1H || 'local-hourly-salt';
  return createHmac('sha256', `${salt}:${hourBucket}`).update(coarse).digest('hex').slice(0, 24);
}
