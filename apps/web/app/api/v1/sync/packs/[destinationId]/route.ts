import { type NextRequest, NextResponse } from 'next/server';
import { apiError } from '@/server/errors';
import {
  buildDualSourceAvailability,
  getActiveNoticeForDestination,
  loadStore,
  serializePostForPublic,
} from '@/server/store';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ destinationId: string }> },
): Promise<NextResponse> {
  const { destinationId } = await context.params;
  const state = loadStore();
  const destination = state.destinations.find(
    (d) => d.id === destinationId || d.slug === destinationId,
  );
  if (!destination) {
    return apiError(404, 'NOT_FOUND', 'errors.http.404_not_found', 'Destination not found.');
  }

  const officialNotice = getActiveNoticeForDestination(state, destination.id);
  const routes = state.routes.filter(
    (r) =>
      r.moderation_status === 'published' &&
      r.is_public &&
      r.stops.some((s) => s.destination_id === destination.id),
  );
  const availabilitySummary = buildDualSourceAvailability(state, destination.id);
  const posts = state.posts
    .filter(
      (p) =>
        p.destination_id === destination.id &&
        (p.moderation_status === 'published' ||
          (p.moderation_status === 'restricted' && p.is_sanitized_summary)),
    )
    .slice(0, 20)
    .map((p) => serializePostForPublic(state, p, null));

  const now = new Date().toISOString();
  return NextResponse.json({
    pack_version: 1,
    destination_id: destination.id,
    slug: destination.slug,
    snapshot_generated_at: now,
    last_synced_at: now,
    offline_warning_en: 'Cached Offline Notice — Verify Locally Before Travel',
    offline_warning_bn: 'অফলাইনে সংরক্ষিত নোটিশ — ভ্রমণের আগে স্থানীয়ভাবে যাচাই করুন',
    route_disclaimer_en: 'A mapped route or pin is not entry permission or a guarantee of safety.',
    route_disclaimer_bn: 'মানচিত্রে প্রদর্শিত রুট বা পিন প্রবেশের অনুমতি বা নিরাপত্তার নিশ্চয়তা দেয় না।',
    destination,
    official_notice: officialNotice,
    routes,
    availability_summary: availabilitySummary,
    recent_posts: posts,
  });
}
