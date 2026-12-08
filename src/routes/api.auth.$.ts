import { createFileRoute } from '@tanstack/react-router'
import { env } from 'cloudflare:workers'
import { createAuth } from '../lib/auth'
import { handleAdminAuthRequest } from '../lib/admin-registration'
import { createDb } from '../prisma/db'

async function handle({ request }: { request: Request }) {
  return handleAdminAuthRequest(request, async (authRequest) => {
    if (!process.env.BETTER_AUTH_API_KEY?.trim())
      throw new Error('Authentication security is not configured')
    const database = createDb(env.HYPERDRIVE.connectionString)
    try {
      return await createAuth(database).handler(authRequest)
    } finally {
      await database.$disconnect()
    }
  })
}

export const Route = createFileRoute('/api/auth/$')({
  server: { handlers: { GET: handle, POST: handle } },
})
