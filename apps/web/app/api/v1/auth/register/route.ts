import { type NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createSessionToken, setSessionCookie } from '@/auth/session';
import { apiError } from '@/server/errors';
import { parseJsonBody } from '@/server/http';
import {
  hashPassword,
  loadStore,
  newUuid,
  saveStore,
  toPrincipal,
  type StoredUser,
} from '@/server/store';

const RegisterSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6).max(128).optional(),
  display_name: z.string().min(2).max(80),
  role: z.enum(['trekker', 'organiser', 'provider', 'admin']).default('trekker'),
});

export async function POST(req: NextRequest): Promise<NextResponse> {
  const parsed = await parseJsonBody(req, RegisterSchema);
  if (!parsed.ok) return parsed.response;

  const { email, password, display_name, role } = parsed.data;
  if (role === 'admin') {
    return apiError(
      403,
      'SELF_ESCALATION_FORBIDDEN',
      'errors.http.403_forbidden_tier',
      'Cannot self-register as administrator.',
    );
  }

  const state = loadStore();
  const normalizedEmail = email.trim().toLowerCase();
  const existing = state.users.find((u) => u.email.toLowerCase() === normalizedEmail);
  if (existing) {
    return apiError(
      409,
      'IDEMPOTENCY_KEY_CONFLICT',
      'errors.http.409_frozen_item',
      'An account with this email already exists.',
    );
  }

  // Zero-friction Gate G1 onboarding: instant active L1 contributor access upon sign-up.
  // L3 Provider status still requires admin approval.
  const now = new Date().toISOString();
  const newUser: StoredUser = {
    id: newUuid(),
    email: normalizedEmail,
    password_hash: hashPassword(password ?? 'TrailLink123!'),
    display_name: display_name.trim(),
    role,
    verification_tier: 'L1',
    account_status: 'active',
    created_at: now,
    assigned_listing_ids: [],
  };

  state.users.push(newUser);
  state.verification_audit_logs.push({
    id: newUuid(),
    actor_id: newUser.id,
    target_user_id: newUser.id,
    action: 'instant_l1_register',
    previous_role: 'public',
    new_role: role,
    previous_tier: 'L0',
    new_tier: 'L1',
    reason: 'Instant sign-up provisioned active L1 contributor status (Gate G1)',
    created_at: now,
  });
  saveStore(state);

  const token = createSessionToken(newUser.id);
  const res = NextResponse.json(
    {
      user: toPrincipal(newUser),
      session_token: token,
    },
    { status: 201 },
  );
  setSessionCookie(res, token);
  return res;
}
