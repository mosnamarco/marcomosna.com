import {
  IMAGE_ACCEPT,
  MAX_IMAGE_BYTES,
  imageExtension,
  isMediaPath,
} from './media.ts'
import type { MediaBucket } from './media.ts'
import { hasCompleteImage } from './image-integrity.ts'

function error(message: string, status: number) {
  return Response.json(
    { message },
    {
      status,
      headers: {
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    },
  )
}

export async function handleImageUpload(
  request: Request,
  bucket: MediaBucket | undefined,
  authorize: () => Promise<boolean>,
) {
  if (request.method !== 'POST') return error('Method not allowed.', 405)
  if (request.headers.get('origin') !== new URL(request.url).origin)
    return error('Upload from this site’s admin page.', 403)
  try {
    if (!(await authorize()))
      return error('Log in as the admin before uploading.', 401)
    if (!bucket)
      return error(
        'Image storage is not configured. Bind the MEDIA_BUCKET R2 bucket.',
        503,
      )
    const type = request.headers.get('content-type') ?? ''
    if (!IMAGE_ACCEPT.split(',').includes(type))
      return error('Use a PNG, JPEG, WebP or GIF image.', 415)
    if (Number(request.headers.get('content-length')) > MAX_IMAGE_BYTES)
      return error('Images must be 5 MB or smaller.', 413)
    const reader = request.body?.getReader()
    if (!reader) return error('Choose an image to upload.', 400)
    const chunks: Uint8Array[] = []
    let size = 0
    try {
      for (
        let chunk = await reader.read();
        !chunk.done;
        chunk = await reader.read()
      ) {
        const { value } = chunk
        size += value.byteLength
        if (size > MAX_IMAGE_BYTES) {
          await reader.cancel()
          return error('Images must be 5 MB or smaller.', 413)
        }
        chunks.push(value)
      }
    } finally {
      reader.releaseLock()
    }
    const bytes = new Uint8Array(size)
    let offset = 0
    for (const chunk of chunks) {
      bytes.set(chunk, offset)
      offset += chunk.length
    }
    const extension = imageExtension(bytes, type)
    if (!extension || !hasCompleteImage(bytes, extension))
      return error('The file does not match a supported image format.', 415)
    const key = `${crypto.randomUUID()}.${extension}`
    await bucket.put(key, bytes, {
      httpMetadata: {
        contentType: type,
        cacheControl: 'public, max-age=31536000, immutable',
      },
    })
    return Response.json(
      { src: `/media/${key}` },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    )
  } catch {
    return error('Unable to upload the image. Please try again.', 503)
  }
}

export async function serveImage(
  request: Request,
  key: string,
  bucket: MediaBucket | undefined,
) {
  if (!isMediaPath(`/media/${key}`)) return error('Image not found.', 404)
  if (!bucket) return error('Image storage is unavailable.', 503)
  try {
    const image = await bucket.get(key)
    if (!image) return error('Image not found.', 404)
    const extension = key.split('.').pop()!
    const headers = new Headers({
      'Content-Type': extension === 'jpg' ? 'image/jpeg' : `image/${extension}`,
      'Content-Length': String(image.size),
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cache-Control': 'public, max-age=31536000, immutable',
      ETag: image.httpEtag,
    })
    if (request.headers.get('if-none-match') === image.httpEtag) {
      await image.body.cancel()
      headers.delete('Content-Length')
      return new Response(null, { status: 304, headers })
    }
    if (request.method === 'HEAD') {
      await image.body.cancel()
      return new Response(null, { headers })
    }
    return new Response(image.body, { headers })
  } catch {
    return error('Unable to load this image.', 503)
  }
}
