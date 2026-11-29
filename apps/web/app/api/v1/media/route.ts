import { type NextRequest, NextResponse } from 'next/server';
import { canContributeCommunity } from '@/auth/rbac';
import { apiError } from '@/server/errors';
import { MAX_IMAGE_UPLOAD_BYTES, sanitizeAndStripExif } from '@/server/exif';
import { getStoreAndPrincipal, requireIdempotencyKey } from '@/server/http';
import { newUuid, saveStore } from '@/server/store';

export async function GET(req: NextRequest): Promise<NextResponse> {
  const { state } = getStoreAndPrincipal(req);
  const destinationId = req.nextUrl.searchParams.get('destination_id');

  // Strict FR-01.05 / B-03 isolation: only expose media in public-media linked to published posts
  const publishedPostIds = new Set(
    state.posts
      .filter(
        (p) =>
          p.moderation_status === 'published' ||
          (p.moderation_status === 'restricted' && p.is_sanitized_summary),
      )
      .map((p) => p.id),
  );

  const items = state.media.filter(
    (m) =>
      m.storage_bucket === 'public-media' &&
      m.post_id !== null &&
      publishedPostIds.has(m.post_id) &&
      (!destinationId || m.destination_id === destinationId),
  );

  return NextResponse.json({ items });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const { state, principal } = getStoreAndPrincipal(req);
  if (!principal.is_authenticated || !principal.user_id) {
    return apiError(401, 'UNAUTHORIZED', 'errors.http.401_unauthorized', 'Sign in required.');
  }
  if (!canContributeCommunity(principal)) {
    return apiError(
      403,
      'INSUFFICIENT_VERIFICATION_TIER',
      'errors.http.403_forbidden_tier',
      'Forbidden.',
    );
  }

  const idem = requireIdempotencyKey(req);
  if (!idem.ok) return idem.response;

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return apiError(
      400,
      'BAD_REQUEST',
      'errors.http.422_validation_failed',
      'Multipart form data required.',
    );
  }

  const file = formData.get('file');
  const rawDestId = formData.get('destination_id');
  const destinationId = typeof rawDestId === 'string' ? rawDestId : '';
  if (!(file instanceof File)) {
    return apiError(
      422,
      'VALIDATION_ERROR',
      'errors.http.422_validation_failed',
      'Image file missing.',
    );
  }
  if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
    return apiError(
      413,
      'PAYLOAD_TOO_LARGE',
      'errors.client.image_too_large',
      'Image exceeds 1.5 MB compressed upload limit.',
    );
  }

  const rawBuf = Buffer.from(await file.arrayBuffer());
  try {
    const clean = await sanitizeAndStripExif(rawBuf);
    const asset = {
      id: newUuid(),
      uploader_id: principal.user_id,
      destination_id: destinationId,
      post_id: null,
      storage_bucket: 'private-quarantine' as const, // Held private until linked to published post
      mime_type: clean.mimeType,
      file_size_bytes: clean.buffer.byteLength,
      width: clean.width,
      height: clean.height,
      data_url: `data:${clean.mimeType};base64,${clean.buffer.toString('base64')}`,
      exif_stripped_at: clean.exifStrippedAt,
      exif_gps_verified_absent: clean.exifGpsVerifiedAbsent,
      cleared_for_restricted_post: false,
      created_at: new Date().toISOString(),
    };
    state.media.push(asset);
    saveStore(state);
    return NextResponse.json(
      {
        id: asset.id,
        mime_type: asset.mime_type,
        file_size_bytes: asset.file_size_bytes,
        width: asset.width,
        height: asset.height,
        exif_gps_verified_absent: asset.exif_gps_verified_absent,
        storage_bucket: asset.storage_bucket,
      },
      { status: 201 },
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'UPLOAD_FAILED';
    if (msg === 'PAYLOAD_TOO_LARGE') {
      return apiError(
        413,
        'PAYLOAD_TOO_LARGE',
        'errors.client.image_too_large',
        'Image too large.',
      );
    }
    return apiError(
      422,
      'UNSUPPORTED_MEDIA_TYPE',
      'errors.client.unsupported_mime_type',
      'Only valid JPEG, PNG, and WebP images are supported.',
    );
  }
}
