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
  context: { params: Promise<{ slug: string }> },
): Promise<NextResponse> {
  const { slug } = await context.params;
  const state = loadStore();
  const destination = state.destinations.find((d) => d.slug === slug || d.id === slug);
  if (!destination) {
    return apiError(404, 'NOT_FOUND', 'errors.http.404_not_found', 'Destination not found.');
  }

  const notice = getActiveNoticeForDestination(state, destination.id);
  const routes = state.routes.filter(
    (r) =>
      r.moderation_status === 'published' &&
      r.stops.some((s) => s.destination_id === destination.id),
  );
  const availability = buildDualSourceAvailability(state, destination.id);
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
    snapshot_generated_at: now,
    last_synced_at: now,
    offline_warning_en: 'Cached Offline Notice — Verify Locally Before Travel',
    offline_warning_bn: 'অফলাইনে সংরক্ষিত নোটিশ — ভ্রমণের আগে স্থানীয়ভাবে যাচাই করুন',
    destination,
    official_notice: notice,
    routes,
    availability_summary: availability,
    recent_posts: posts,
  });
}
