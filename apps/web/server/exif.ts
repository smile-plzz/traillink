/**
 * Media Upload Validation & EXIF/GPS Metadata Stripping (`FR-POST-04`, `TM-05`).
 * Re-encodes JPEG/PNG/WebP uploads via `sharp` so 100% of EXIF, GPS, IPTC, and XMP tags are absent.
 */

export const MAX_IMAGE_UPLOAD_BYTES = 1_572_864; // 1.5 MB compressed upload cap (Gate G1)

export interface StrippedImageResult {
  buffer: Buffer;
  mimeType: 'image/webp' | 'image/jpeg' | 'image/png';
  width: number;
  height: number;
  exifStrippedAt: string;
  exifGpsVerifiedAbsent: true;
}

export function detectImageMagicBytes(
  buf: Buffer,
): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  // WebP: RIFF .... WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

export async function sanitizeAndStripExif(rawBuffer: Buffer): Promise<StrippedImageResult> {
  if (rawBuffer.byteLength > MAX_IMAGE_UPLOAD_BYTES) {
    throw new Error('PAYLOAD_TOO_LARGE');
  }
  const detected = detectImageMagicBytes(rawBuffer);
  if (!detected) {
    throw new Error('UNSUPPORTED_MEDIA_TYPE');
  }

  const sharpMod = await import('sharp');
  const sharpFn = sharpMod.default;

  const pipeline = sharpFn(rawBuffer, { limitInputPixels: 25_000_000 }).rotate();
  const cleanBuffer = await pipeline.webp({ quality: 80 }).toBuffer();
  const meta = await sharpFn(cleanBuffer).metadata();

  // Double-verify EXIF buffer is absent after re-encoding
  if (meta.exif) {
    throw new Error('EXIF_STRIP_FAILED');
  }

  return {
    buffer: cleanBuffer,
    mimeType: 'image/webp',
    width: meta.width ?? 0,
    height: meta.height ?? 0,
    exifStrippedAt: new Date().toISOString(),
    exifGpsVerifiedAbsent: true,
  };
}
