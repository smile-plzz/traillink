import { type NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createSessionToken, setSessionCookie } from '@/auth/session';
import { apiError } from '@/server/errors';
import { parseJsonBody } from '@/server/http';
import { loadStore, toPrincipal, verifyPassword } from '@/server/store';

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(req: NextRequest): Promise<NextResponse> {
  const parsed = await parseJsonBody(req, LoginSchema);
  if (!parsed.ok) return parsed.response;

  const state = loadStore();
  const user = state.users.find(
    (u) => u.email.toLowerCase() === parsed.data.email.trim().toLowerCase(),
  );
  if (!user || !verifyPassword(parsed.data.password, user.password_hash)) {
    return apiError(
      401,
      'UNAUTHORIZED',
      'errors.http.401_unauthorized',
      'Invalid email or password.',
    );
  }
  if (user.account_status === 'suspended' || user.account_status === 'revoked') {
    return apiError(
      403,
      'FORBIDDEN_ROLE',
      'errors.http.403_forbidden_tier',
      `Account is ${user.account_status}.`,
    );
  }

  const token = createSessionToken(user.id);
  const res = NextResponse.json({
    user: toPrincipal(user),
    session_token: token,
  });
  setSessionCookie(res, token);
  return res;
}
