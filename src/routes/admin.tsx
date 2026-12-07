import { createFileRoute } from '@tanstack/react-router'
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
import { useState } from 'react'
import ContentManager from '../components/ContentManager'
import Turnstile from '../components/Turnstile'
import { readContent } from '../lib/content-store.server'
import type { SiteContent } from '../lib/content'

const requireAdmin = createServerFn({ method: 'GET' }).handler(async () => {
  setResponseHeaders(
    new Headers({ ...securityHeaders, 'Cache-Control': 'private, no-store' }),
  )
  const database = createDb(env.HYPERDRIVE.connectionString)
  try {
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
      siteKey: process.env.TURNSTILE_SITE_KEY?.trim() ?? '',
    }
  } finally {
    await database.$disconnect()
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
  const { adminPage, content, contentError, siteKey } = Route.useRouteContext()
  const { error, token } = Route.useSearch()
  const [pending, setPending] = useState(false)
  const [turnstileToken, setTurnstileToken] = useState('')
  const [resetKey, setResetKey] = useState(0)
  const [status, setStatus] = useState(
    error ? 'That login link could not be used. Request a new one below.' : '',
  )
  if (adminPage !== 'admin' && token) {
    return (
      <main
        className="policy-page admin-setup"
        aria-labelledby="confirm-heading"
      >
        <h1 id="confirm-heading">Confirm admin login</h1>
        <p>Continue to use your single-use login link.</p>
        <form
          className="inquiry-form max-w-md"
          method="post"
          action={`/api/auth/magic-link/verify?${new URLSearchParams({ token })}`}
        >
          <button type="submit">Log in</button>
        </form>
      </main>
    )
  }
  if (adminPage !== 'admin') {
    return (
      <main className="policy-page admin-setup" aria-labelledby="login-heading">
        <h1 id="login-heading">Admin login</h1>
        <p>
          We’ll email a single-use login link to the admin account. Links expire
          in 15 minutes. Wait one minute between requests, with a maximum of
          five per hour and ten per day.
        </p>
        <form
          className="inquiry-form max-w-md"
          aria-labelledby="login-heading"
          aria-describedby="login-status"
          aria-busy={pending}
          onSubmit={async (event) => {
            event.preventDefault()
            if (pending || !turnstileToken) return
            setPending(true)
            setStatus('')
            try {
              const response = await fetch('/api/auth/sign-in/magic-link', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ turnstileToken }),
                signal: AbortSignal.timeout(20000),
              })
              if (response.ok) {
                setStatus(
                  'Login email sent. Check your inbox and spam folder. Open it in the browser you want to sign in to. The link expires in 15 minutes. Wait at least one minute before requesting another.',
                )
              } else {
                const retryAfter = Number(
                  response.headers.get('Retry-After') ??
                    response.headers.get('X-Retry-After'),
                )
                setStatus(
                  response.status === 429
                    ? Number.isFinite(retryAfter) && retryAfter > 0
                      ? `Too many requests. You can request another link after ${new Date(Date.now() + retryAfter * 1000).toLocaleString()}. Check your inbox for an existing link.`
                      : 'Too many requests. Please wait before requesting another link.'
                    : 'Unable to send the login email. Please try again later.',
                )
              }
            } catch {
              setStatus('Unable to connect. Please try again.')
            } finally {
              setPending(false)
              setTurnstileToken('')
              setResetKey((value) => value + 1)
            }
          }}
        >
          {siteKey ? (
            <Turnstile
              siteKey={siteKey}
              resetKey={resetKey}
              onToken={setTurnstileToken}
              action="admin-login"
            />
          ) : (
            <p role="status">
              Login verification is unavailable. Configure Turnstile before
              requesting a login link.
            </p>
          )}
          <button type="submit" disabled={pending || !turnstileToken}>
            {pending ? 'Please wait…' : 'Send login link'}
          </button>
          <p id="login-status" role="status">
            {status}
          </p>
        </form>
      </main>
    )
  }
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
