import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';

export type ApiErrorCode =
  | 'BAD_REQUEST'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN_ROLE'
  | 'INSUFFICIENT_VERIFICATION_TIER'
  | 'L4_VERIFIER_REQUIRED'
  | 'PROVIDER_NOT_LINKED'
  | 'SELF_ESCALATION_FORBIDDEN'
  | 'NOT_FOUND'
  | 'IDEMPOTENCY_KEY_MISSING'
  | 'IDEMPOTENCY_KEY_CONFLICT'
  | 'IDEMPOTENCY_PAYLOAD_MISMATCH'
  | 'STALE_REVISION'
  | 'NOTICE_SUPERSEDED'
  | 'VOTING_FROZEN_ON_MODERATED_ITEM'
  | 'VOTER_IDENTITY_BLOCKED'
  | 'INVALID_ANON_VOTING_COOKIE'
  | 'PAYLOAD_TOO_LARGE'
  | 'UNSUPPORTED_MEDIA_TYPE'
  | 'VALIDATION_ERROR'
  | 'FUTURE_OBSERVED_AT'
  | 'OUT_OF_BANDARBAN_BOUNDS'
  | 'TACTICAL_CONTENT_PROHIBITED'
  | 'CHALLENGE_REQUIRED'
  | 'RATE_LIMIT_EXCEEDED'
  | 'INTERNAL_ERROR';

export interface ErrorEnvelope {
  error: {
    code: ApiErrorCode;
    message_key: string;
    message: string;
    details?: Record<string, unknown>;
    request_id: string;
  };
}

export function apiError(
  status: number,
  code: ApiErrorCode,
  messageKey: string,
  message: string,
  details?: Record<string, unknown>,
  extraHeaders?: Record<string, string>,
): NextResponse<ErrorEnvelope> {
  const body: ErrorEnvelope = {
    error: {
      code,
      message_key: messageKey,
      message,
      ...(details ? { details } : {}),
      request_id: randomUUID(),
    },
  };

  const headers = new Headers(extraHeaders);
  return NextResponse.json(body, { status, headers });
}
