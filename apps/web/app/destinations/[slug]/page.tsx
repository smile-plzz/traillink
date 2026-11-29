import { notFound } from 'next/navigation';
import React from 'react';
import {
  DestinationDetailClient,
  type DestinationDetailPayload,
} from '../../../explore/DestinationDetailClient';
import {
  buildDualSourceAvailability,
  getActiveNoticeForDestination,
  loadStore,
  serializePostForPublic,
} from '../../../server/store';

export const dynamic = 'force-dynamic';

export default async function DestinationDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<React.JSX.Element> {
  const { slug } = await params;
  const state = loadStore();
  const destination = state.destinations.find((d) => d.slug === slug || d.id === slug);
  if (!destination) {
    notFound();
  }

  const official_notice = getActiveNoticeForDestination(state, destination.id);
  const routes = state.routes.filter(
    (r) =>
      r.moderation_status === 'published' &&
      r.is_public &&
      r.stops.some((s) => s.destination_id === destination.id),
  );
  const availability_panels = buildDualSourceAvailability(state, destination.id);
  const recent_posts = state.posts
    .filter(
      (p) =>
        p.destination_id === destination.id &&
        (p.moderation_status === 'published' ||
          p.moderation_status === 'flagged' ||
          (p.moderation_status === 'restricted' && p.is_sanitized_summary)),
    )
    .sort((a, b) => new Date(b.observed_at).getTime() - new Date(a.observed_at).getTime())
    .map((p) => serializePostForPublic(state, p, null));

  const payload: DestinationDetailPayload = {
    destination,
    official_notice,
    routes,
    availability_panels,
    recent_posts,
    media_gallery: recent_posts.flatMap((p) => p.media),
  };

  return <DestinationDetailClient slug={destination.slug} initialData={payload} />;
}
