export const MAX_IMAGE_BYTES = 5 * 1024 * 1024
export const IMAGE_ACCEPT = 'image/png,image/jpeg,image/webp,image/gif'

export function isMediaPath(value: string) {
  return /^\/media\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp|gif)$/.test(
    value,
  )
}

export function imageExtension(bytes: Uint8Array, type: string) {
  const starts = (...signature: number[]) =>
    signature.every((byte, index) => bytes[index] === byte)
  if (type === 'image/png' && starts(137, 80, 78, 71, 13, 10, 26, 10))
    return 'png'
  if (type === 'image/jpeg' && starts(255, 216, 255)) return 'jpg'
  if (
    type === 'image/gif' &&
    ['GIF87a', 'GIF89a'].includes(new TextDecoder().decode(bytes.slice(0, 6)))
  )
    return 'gif'
  if (
    type === 'image/webp' &&
    starts(82, 73, 70, 70) &&
    new TextDecoder().decode(bytes.slice(8, 12)) === 'WEBP'
  )
    return 'webp'
  return null
}

export interface MediaBucket {
  put: (
    key: string,
    value: Uint8Array,
    options: {
      httpMetadata: { contentType: string; cacheControl: string }
    },
  ) => Promise<unknown>
  get: (key: string) => Promise<{
    body: ReadableStream<Uint8Array>
    httpEtag: string
    size: number
  } | null>
}
