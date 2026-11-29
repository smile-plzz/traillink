import { type NextRequest, NextResponse } from 'next/server';
import { loadStore } from '@/server/store';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ noticeId: string }> },
): Promise<NextResponse> {
  const { noticeId } = await context.params;
  const state = loadStore();
  const current = state.access_notices.find((n) => n.id === noticeId);
  const destId = current?.destination_id;
  const history = destId
    ? state.access_notices
        .filter((n) => n.destination_id === destId)
        .sort((a, b) => new Date(b.verified_at).getTime() - new Date(a.verified_at).getTime())
    : [];

  return NextResponse.json({ history });
}
