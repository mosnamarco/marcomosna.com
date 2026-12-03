declare module 'cloudflare:workers' {
  import type { MediaBucket } from '#/lib/media'

  export const env: {
    AUTH_ENV?: string
    HYPERDRIVE: { connectionString: string }
    MEDIA_BUCKET?: MediaBucket
  }
}
