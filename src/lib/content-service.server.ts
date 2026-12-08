import { env } from 'cloudflare:workers'
import {
  getRequestHeaders,
  getRequestUrl,
  setResponseHeaders,
  setResponseStatus,
} from '@tanstack/react-start/server'
import { createDb } from '../prisma/db'
import { createAuth } from './auth'
import { getAdminPageState } from './admin-auth'
import {
  ContentConflict,
  readContent,
  writeContent,
} from './content-store.server'
import { validateContent } from './content'
import { securityHeaders } from './security-headers'
import { defaultContent } from '../data/default-content'
import { logServerError } from './server-logger.server'

export async function loadPublicContent() {
  let database: ReturnType<typeof createDb> | undefined
  try {
    database = createDb(env.HYPERDRIVE.connectionString)
    return await readContent(database)
  } catch (error) {
    // Keep the existing portfolio available until the additive content migration is applied.
    if (
      error &&
      typeof error === 'object' &&
      'code' in error &&
      error.code === 'P2021'
    )
      return defaultContent
    logServerError('content.load')
    setResponseStatus(503)
    setResponseHeaders(new Headers({ 'Cache-Control': 'private, no-store' }))
    return null
  } finally {
    await database?.$disconnect().catch(() => {
      logServerError('content.cleanup')
    })
  }
}

export async function saveAdminContent(input: unknown) {
  setResponseHeaders(
    new Headers({ ...securityHeaders, 'Cache-Control': 'private, no-store' }),
  )
  const headers = getRequestHeaders()
  if (headers.get('origin') !== getRequestUrl().origin)
    return {
      ok: false as const,
      message: 'Please save from this site’s admin page.',
    }
  let database: ReturnType<typeof createDb> | undefined
  try {
    database = createDb(env.HYPERDRIVE.connectionString)
    const session = await createAuth(database).api.getSession({
      headers,
      query: { disableCookieCache: true, disableRefresh: true },
    })
    if (
      getAdminPageState(
        session?.user.email,
        process.env.ALLOWED_EMAIL_LOGIN,
        session?.user.emailVerified === true,
      ) !== 'admin'
    )
      return {
        ok: false as const,
        message: 'Your admin session has expired. Log in again before saving.',
      }
    let content
    try {
      content = validateContent(input)
    } catch (error) {
      return {
        ok: false as const,
        message:
          error instanceof Error ? error.message : 'Check the content fields.',
      }
    }
    return { ok: true as const, content: await writeContent(database, content) }
  } catch (error) {
    if (!(error instanceof ContentConflict)) logServerError('content.save')
    return {
      ok: false as const,
      message:
        error instanceof ContentConflict
          ? error.message
          : 'Unable to save content. Your edits are still here. Please try again.',
    }
  } finally {
    await database?.$disconnect().catch(() => {
      logServerError('content.cleanup')
    })
  }
}
