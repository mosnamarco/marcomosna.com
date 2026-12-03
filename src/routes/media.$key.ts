import { createFileRoute } from '@tanstack/react-router'
import { env } from 'cloudflare:workers'
import { serveImage } from '../lib/media-handler'

export const Route = createFileRoute('/media/$key')({
  server: {
    handlers: {
      GET: ({ request, params }) =>
        serveImage(request, params.key, env.MEDIA_BUCKET),
      HEAD: ({ request, params }) =>
        serveImage(request, params.key, env.MEDIA_BUCKET),
    },
  },
})
