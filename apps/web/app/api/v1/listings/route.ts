import { type NextRequest, NextResponse } from 'next/server';
import { buildDualSourceAvailability, loadStore } from '@/server/store';

export async function GET(req: NextRequest): Promise<NextResponse> {
  const state = loadStore();
  const destId = req.nextUrl.searchParams.get('destination_id');
  if (destId) {
    const dest = state.destinations.find((d) => d.id === destId || d.slug === destId);
    const items = dest ? buildDualSourceAvailability(state, dest.id) : [];
    return NextResponse.json({
      items,
      no_booking_notice_en: 'Information only — TrailLink does not support bookings or payments.',
      no_booking_notice_bn: 'শুধুমাত্র তথ্য — ট্রেইললিংকে কোনো বুকিং বা পেমেন্ট ব্যবস্থা নেই।',
    });
  }

  const allItems = state.destinations.flatMap((d) =>
    buildDualSourceAvailability(state, d.id).map((panel) => ({
      ...panel,
      destination_slug: d.slug,
      destination_name_en: d.name_en,
      destination_name_bn: d.name_bn,
    })),
  );
  return NextResponse.json({
    items: allItems,
    no_booking_notice_en: 'Information only — TrailLink does not support bookings or payments.',
    no_booking_notice_bn: 'শুধুমাত্র তথ্য — ট্রেইললিংকে কোনো বুকিং বা পেমেন্ট ব্যবস্থা নেই।',
  });
}
