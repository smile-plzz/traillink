import { NextResponse } from 'next/server';
import { loadStore } from '@/server/store';

export async function GET(): Promise<NextResponse> {
  const state = loadStore();
  return NextResponse.json({
    status: 'ok',
    service: 'traillink-api',
    mode: process.env.NEXT_PUBLIC_SUPABASE_URL ? 'supabase' : 'local-seeded',
    destinations_count: state.destinations.length,
    timestamp: new Date().toISOString(),
  });
}
