import { type NextRequest, NextResponse } from 'next/server';
import { apiError } from '@/server/errors';
import { getStoreAndPrincipal } from '@/server/http';
import {
  buildDualSourceAvailability,
  getActiveNoticeForDestination,
  serializePostForPublic,
} from '@/server/store';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> },
): Promise<NextResponse> {
  const { slug } = await context.params;
  const { state, principal } = getStoreAndPrincipal(req);
  const destination = state.destinations.find((d) => d.slug === slug || d.id === slug);
  if (!destination) {
    return apiError(404, 'NOT_FOUND', 'errors.http.404_not_found', 'Destination not found.');
  }

  const officialNotice = getActiveNoticeForDestination(state, destination.id);
  const noticeHistory = state.access_notices
    .filter((n) => n.destination_id === destination.id && !n.is_active)
    .sort((a, b) => new Date(b.verified_at).getTime() - new Date(a.verified_at).getTime());

  const routes = state.routes
    .filter(
      (r) =>
        r.moderation_status === 'published' &&
        r.is_public &&
        r.stops.some((s) => s.destination_id === destination.id),
    )
    .map((r) => ({
      ...r,
      disclaimer_en: 'A mapped route or pin is not entry permission or a guarantee of safety.',
      disclaimer_bn: 'মানচিত্রে প্রদর্শিত রুট বা পিন প্রবেশের অনুমতি বা নিরাপত্তার নিশ্চয়তা দেয় না।',
    }));

  const availabilityPanels = buildDualSourceAvailability(state, destination.id);

  // Strictly exclude withheld_review / under_review / hidden / removed posts from public destination feed
  const sortMode = req.nextUrl.searchParams.get('sort') ?? 'recent';
  const rawPosts = state.posts.filter(
    (p) =>
      p.destination_id === destination.id &&
      (p.moderation_status === 'published' ||
        p.moderation_status === 'flagged' ||
        (p.moderation_status === 'restricted' && p.is_sanitized_summary)),
  );

  const serializedPosts = rawPosts.map((p) => serializePostForPublic(state, p, principal.user_id));

  serializedPosts.sort((a, b) => {
    if (sortMode === 'useful') {
      return b.vote_summary.useful - a.vote_summary.useful;
    }
    return new Date(b.observed_at).getTime() - new Date(a.observed_at).getTime();
  });

  const gallery = serializedPosts.flatMap((p) => p.media);

  return NextResponse.json({
    destination,
    official_notice: officialNotice,
    notice_history: noticeHistory,
    routes,
    availability_panels: availabilityPanels,
    recent_posts: serializedPosts,
    media_gallery: gallery,
    revisions: state.destination_revisions.filter((r) => r.destination_id === destination.id),
  });
}
