export const MAX_IMAGE_BYTES = 5 * 1024 * 1024
export const IMAGE_ACCEPT = 'image/png,image/jpeg,image/webp,image/gif'

export type ImageVariant = 'project' | 'portrait' | 'icon'

export function responsiveImage(
  src: string,
  variant: ImageVariant,
): { src: string; srcSet?: string; sizes?: string } {
  // Only transform our immutable uploads; keep local previews, external sources
  // and animated GIFs unchanged.
  if (!isMediaPath(src) || src.endsWith('.gif')) return { src }
  const url = (width: number) => {
    const geometry =
      variant === 'project'
        ? `width=${width},height=${(width * 9) / 16},fit=cover`
        : variant === 'icon'
          ? `width=${width},height=${width},fit=scale-down`
          : `width=${width},fit=scale-down`
    return `/cdn-cgi/image/${geometry},quality=80,format=auto${src}`
  }
  if (variant === 'icon') return { src: url(44) }
  const widths = variant === 'project' ? [480, 768, 1280] : [480, 800, 1200]
  return {
    src: url(widths[1]),
    srcSet: widths.map((width) => `${url(width)} ${width}w`).join(', '),
    sizes:
      variant === 'project'
        ? '(min-width: 1096px) 296px, (min-width: 961px) calc((100vw - 208px) / 3), (min-width: 601px) calc((100vw - 128px) / 2), calc(100vw - 64px)'
        : '(max-width: 960px) 100vw, 50vw',
  }
}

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
