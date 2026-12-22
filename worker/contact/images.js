export const MAX_TOTAL_ATTACHMENT_BYTES = 12 * 1024 * 1024;
export const SKIP_MAX_DIMENSION = 2560;
export const SKIP_MAX_BYTES = 1_500_000;
export const TARGET_MAX_OUTPUT_BYTES = 2_500_000;

const RESIZE_ATTEMPTS = [
  { maxSide: 2560, quality: 88 },
  { maxSide: 2560, quality: 84 },
  { maxSide: 2560, quality: 80 },
  { maxSide: 2176, quality: 84 },
  { maxSide: 1792, quality: 84 },
];

const RASTER_IMAGE_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.gif',
  '.avif',
  '.heic',
  '.heif',
  '.bmp',
  '.tif',
  '.tiff',
]);

function bytesToStream(bytes) {
  return new ReadableStream({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });
}

export function bytesToBase64(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const chunk = bytes.subarray(offset, offset + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export function sanitizeFilename(name) {
  const leaf = String(name || '')
    .split(/[\\/]/)
    .pop()
    .trim();
  const cleaned = leaf.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/^\.+/, '');
  return cleaned || 'attachment';
}

export function toJpegFilename(name) {
  const safe = sanitizeFilename(name);
  const dot = safe.lastIndexOf('.');
  const base = dot > 0 ? safe.slice(0, dot) : safe;
  return `${base}.jpg`;
}

function getExtension(name) {
  const safe = sanitizeFilename(name).toLowerCase();
  const dot = safe.lastIndexOf('.');
  return dot > 0 ? safe.slice(dot) : '';
}

export function isRasterImageFile(file) {
  const mime = String(file?.type || '').toLowerCase();
  if (mime === 'image/svg+xml') return false;
  if (mime.startsWith('image/')) return true;
  return RASTER_IMAGE_EXTENSIONS.has(getExtension(file?.name));
}

async function resizeImageAttachment(file, rawBytes, imagesBinding) {
  let info;
  try {
    info = await imagesBinding.info(bytesToStream(rawBytes));
  } catch {
    return null;
  }

  const width = Number(info?.width || 0);
  const height = Number(info?.height || 0);
  const maxDimension = Math.max(width, height);

  if (maxDimension > 0 && maxDimension <= SKIP_MAX_DIMENSION && rawBytes.byteLength <= SKIP_MAX_BYTES) {
    return {
      filename: sanitizeFilename(file.name),
      type: file.type || info?.format || 'application/octet-stream',
      bytes: rawBytes,
    };
  }

  let selected = null;
  for (const attempt of RESIZE_ATTEMPTS) {
    const output = await imagesBinding
      .input(bytesToStream(rawBytes))
      .transform({
        width: attempt.maxSide,
        height: attempt.maxSide,
        fit: 'scale-down',
        background: '#ffffff',
      })
      .output({
        format: 'image/jpeg',
        quality: attempt.quality,
      });
    const outBytes = new Uint8Array(await output.response().arrayBuffer());
    selected = { bytes: outBytes, maxSide: attempt.maxSide };
    if (outBytes.byteLength <= TARGET_MAX_OUTPUT_BYTES) break;
  }

  if (!selected) return null;

  const wasResized = maxDimension > selected.maxSide;
  if (!wasResized && selected.bytes.byteLength >= rawBytes.byteLength) {
    return {
      filename: sanitizeFilename(file.name),
      type: file.type || info?.format || 'application/octet-stream',
      bytes: rawBytes,
    };
  }

  return {
    filename: toJpegFilename(file.name),
    type: 'image/jpeg',
    bytes: selected.bytes,
  };
}

export async function processAttachments(files, imagesBinding) {
  const attachments = [];
  let totalBytes = 0;

  for (const file of files) {
    if (!file || typeof file.arrayBuffer !== 'function') continue;
    const rawSize = Number(file.size || 0);
    if (rawSize <= 0) continue;

    const rawBytes = new Uint8Array(await file.arrayBuffer());
    if (rawBytes.byteLength <= 0) continue;

    let prepared = null;

    if (imagesBinding && isRasterImageFile(file)) {
      prepared = await resizeImageAttachment(file, rawBytes, imagesBinding);
    }

    if (!prepared) {
      prepared = {
        filename: sanitizeFilename(file.name),
        type: file.type || 'application/octet-stream',
        bytes: rawBytes,
      };
    }

    const preparedSize = prepared.bytes.byteLength;
    if (preparedSize <= 0 || totalBytes + preparedSize > MAX_TOTAL_ATTACHMENT_BYTES) continue;
    totalBytes += preparedSize;

    attachments.push({
      filename: prepared.filename,
      type: prepared.type,
      content: bytesToBase64(prepared.bytes),
      disposition: 'attachment',
    });
  }

  return attachments;
}
