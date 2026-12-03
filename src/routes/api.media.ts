import { createFileRoute } from '@tanstack/react-router'
import { env } from 'cloudflare:workers'
import { createAuth } from '../lib/auth'
import { createDb } from '../prisma/db'
import { getAdminPageState } from '../lib/admin-auth'
import { handleImageUpload } from '../lib/media-handler'

export const Route = createFileRoute('/api/media')({
  server: {
    handlers: {
      POST: ({ request }) =>
        handleImageUpload(request, env.MEDIA_BUCKET, async () => {
          const database = createDb(env.HYPERDRIVE.connectionString)
          try {
            const session = await createAuth(database).api.getSession({
              headers: request.headers,
              query: { disableCookieCache: true, disableRefresh: true },
            })
            return (
              getAdminPageState(
                session?.user.email,
                process.env.ALLOWED_EMAIL_LOGIN,
                session?.user.emailVerified === true,
              ) === 'admin'
            )
          } finally {
            await database.$disconnect()
          }
        }),
    },
  },
})
