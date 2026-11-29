import { type NextRequest, NextResponse } from 'next/server';
import { loadStore, queryExploreDestinations } from '@/server/store';

export async function GET(req: NextRequest): Promise<NextResponse> {
  const state = loadStore();
  const url = req.nextUrl;
  const q = url.searchParams.get('q') ?? undefined;
  const upazila = url.searchParams.get('upazila') ?? undefined;
  const difficulty = url.searchParams.get('difficulty') ?? undefined;
  const access_status = url.searchParams.get('access_status') ?? undefined;
  const has_accommodation = url.searchParams.get('has_accommodation') === 'true';

  const items = queryExploreDestinations(state, {
    q,
    upazila,
    difficulty,
    access_status,
    has_accommodation,
  });

  return NextResponse.json({
    items,
    total: items.length,
    safety_disclaimer_en: 'A mapped route or pin is not entry permission or a guarantee of safety.',
    safety_disclaimer_bn: 'মানচিত্রে প্রদর্শিত রুট বা পিন প্রবেশের অনুমতি বা নিরাপত্তার নিশ্চয়তা দেয় না।',
  });
}
