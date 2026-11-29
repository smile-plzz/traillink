import { type NextRequest, NextResponse } from 'next/server';
import { computeCapabilitiesSummary } from '@/auth/rbac';
import { getStoreAndPrincipal } from '@/server/http';

export async function GET(req: NextRequest): Promise<NextResponse> {
  const { principal } = getStoreAndPrincipal(req);
  return NextResponse.json(computeCapabilitiesSummary(principal));
}
