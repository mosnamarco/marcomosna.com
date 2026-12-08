import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { createServerFn } from '@tanstack/react-start'
import {
  getRequestHeaders,
  setResponseHeaders,
} from '@tanstack/react-start/server'
import { env } from 'cloudflare:workers'
import { createAuth } from '../lib/auth'
import { createDb } from '../prisma/db'
import { getAdminPageState } from '../lib/admin-auth'
import { securityHeaders } from '../lib/security-headers'
import ContentManager from '../components/ContentManager'
import AdminAuthForm from '../components/AdminAuthForm'
import { readContent } from '../lib/content-store.server'
import { logServerError } from '../lib/server-logger.server'
import type { SiteContent } from '../lib/content'

const requireAdmin = createServerFn({ method: 'GET' }).handler(async () => {
  setResponseHeaders(
    new Headers({ ...securityHeaders, 'Cache-Control': 'private, no-store' }),
  )
  let database: ReturnType<typeof createDb> | undefined
  try {
    database = createDb(env.HYPERDRIVE.connectionString)
    const auth = createAuth(database)
    const session = await auth.api.getSession({
      headers: getRequestHeaders(),
      query: { disableCookieCache: true, disableRefresh: true },
    })

    // Recheck existing sessions to prevent unwanted access to the personal site's admin panel.
    const adminPage = getAdminPageState(
      session?.user.email,
      process.env.ALLOWED_EMAIL_LOGIN,
      session?.user.emailVerified === true,
    )
    let content: SiteContent | null = null
    let contentError = ''
    if (adminPage === 'admin') {
      try {
        content = await readContent(database)
      } catch {
        contentError =
          'Content could not be loaded. Check that the content database migration has been applied, then reload this page.'
      }
    }
    return {
      adminPage,
      content,
      contentError,
    }
  } catch {
    logServerError('admin.session')
    return {
      adminPage: 'unavailable' as const,
      content: null,
      contentError: 'Admin is temporarily unavailable. Please try again later.',
    }
  } finally {
    await database?.$disconnect().catch(() => {
      logServerError('admin.cleanup')
    })
  }
})

export const Route = createFileRoute('/admin')({
  validateSearch: (search: Record<string, unknown>) => ({
    error: typeof search.error === 'string' ? search.error : undefined,
    token:
      typeof search.token === 'string' && search.token.length <= 512
        ? search.token
        : undefined,
  }),
  ssr: true,
  beforeLoad: () => requireAdmin(),
  headers: () => ({
    ...securityHeaders,
    'Cache-Control': 'private, no-store',
    'Referrer-Policy': 'no-referrer',
  }),
  head: () => ({
    meta: [
      { title: 'Admin | Marco Mosna' },
      { name: 'robots', content: 'noindex, nofollow' },
    ],
  }),
  component: RouteComponent,
})

function RouteComponent() {
  const { adminPage, content, contentError } = Route.useRouteContext()
  const { error, token } = Route.useSearch()
  // Keep the token while Sentinel's URL scrub updates router search state.
  const [setupToken] = useState(token)
  if (adminPage === 'unavailable')
    return (
      <main className="policy-page" aria-labelledby="admin-unavailable-heading">
        <h1 id="admin-unavailable-heading">Admin unavailable</h1>
        <p role="alert">{contentError}</p>
        <a href="/admin">Try again</a>
      </main>
    )
  if (setupToken || adminPage !== 'admin')
    return <AdminAuthForm token={setupToken} error={error} />
  if (!content)
    return (
      <main className="policy-page" aria-labelledby="content-heading">
        <h1 id="content-heading">Content manager</h1>
        <p role="alert">{contentError}</p>
        <a href="/admin">Reload content manager</a>
      </main>
    )
  return <ContentManager initialContent={content} />
}
