import { createFileRoute, notFound } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import {
  getRequestHeaders,
  setResponseHeader,
} from '@tanstack/react-start/server'
import { env } from 'cloudflare:workers'
import { createAuth } from '../lib/auth'
import { createDb } from '../prisma/db'
import { getAdminPageState } from '../lib/admin-auth'
import { useState } from 'react'
import { getPasswordConfirmationError } from '../lib/password-confirmation'

const requireAdmin = createServerFn({ method: 'GET' }).handler(async () => {
  setResponseHeader('Cache-Control', 'private, no-store')
  const database = createDb(env.HYPERDRIVE.connectionString)
  try {
    const auth = createAuth(database)
    const userCount = await (
      await auth.$context
    ).internalAdapter.countTotalUsers()
    const session = await auth.api.getSession({
      headers: getRequestHeaders(),
      query: { disableCookieCache: true, disableRefresh: true },
    })
    const unverifiedCount = await database.user.count({
      where: { emailVerified: false },
    })

    // Recheck existing sessions to prevent unwanted access to the personal site's admin panel.
    const adminPage = getAdminPageState(
      userCount,
      session?.user.email,
      process.env.ALLOWED_EMAIL_LOGIN,
      session?.user.emailVerified === true,
      userCount > 0 && unverifiedCount === userCount,
    )
    if (adminPage === 'denied') {
      throw notFound()
    }
    return { adminPage }
  } finally {
    await database.$disconnect()
  }
})

export const Route = createFileRoute('/admin')({
  validateSearch: (search: Record<string, unknown>) => ({
    error: typeof search.error === 'string' ? search.error : undefined,
  }),
  ssr: true,
  beforeLoad: () => requireAdmin(),
  headers: () => ({ 'Cache-Control': 'private, no-store' }),
  head: () => ({
    meta: [
      { title: 'Admin | Marco Mosna' },
      { name: 'robots', content: 'noindex, nofollow' },
    ],
  }),
  component: RouteComponent,
})

function RouteComponent() {
  const { adminPage } = Route.useRouteContext()
  const { error } = Route.useSearch()
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(adminPage === 'verify')
  const [pending, setPending] = useState(false)
  const [status, setStatus] = useState(
    error
      ? 'That verification link could not be used. Request a new one below.'
      : '',
  )
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const confirmationError = getPasswordConfirmationError(password, confirmation)
  if (adminPage === 'setup' || adminPage === 'verify') {
    return (
      <main className="policy-page admin-setup" aria-labelledby="setup-heading">
        <h1 id="setup-heading">
          {sent ? 'Verify your email' : 'Create admin account'}
        </h1>
        <p>
          {sent
            ? 'Check your inbox for a verification link. You must verify your email before accessing the admin page.'
            : 'Set up your account to manage the site. We’ll email you a verification link.'}
        </p>
        <form
          className="inquiry-form max-w-md"
          method="post"
          aria-labelledby="setup-heading"
          aria-describedby="setup-status"
          aria-busy={pending}
          onSubmit={async (event) => {
            event.preventDefault()
            if (pending) return
            const fields = new FormData(event.currentTarget)
            setPending(true)
            setStatus('')
            try {
              const response = await fetch(
                `/api/auth/${sent ? 'send-verification-email' : 'sign-up/email'}`,
                {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    email,
                    website: fields.get('website'),
                    callbackURL: '/admin',
                    ...(sent
                      ? {}
                      : {
                          name: fields.get('name'),
                          password,
                          confirmPassword: confirmation,
                        }),
                  }),
                },
              )
              if (!response.ok) {
                setStatus(
                  response.status === 429
                    ? 'Too many attempts. Wait a minute before trying again.'
                    : 'Unable to complete the request. Check your details and try again. If you already registered, request another verification email below.',
                )
                return
              }
              setSent(true)
              setPassword('')
              setConfirmation('')
              setStatus(
                'Verification requested. Check your inbox and spam folder. If no email arrives, you can request another link here.',
              )
            } catch {
              setStatus('Unable to connect. Please try again.')
            } finally {
              setPending(false)
            }
          }}
        >
          <div className="profile-extra" aria-hidden="true">
            <label htmlFor="admin-website">Website</label>
            <input
              id="admin-website"
              name="website"
              type="text"
              autoComplete="off"
              tabIndex={-1}
            />
          </div>
          <fieldset className="inquiry-form min-w-0" disabled={pending}>
            <legend>Account details</legend>
            {!sent && (
              <>
                <label htmlFor="admin-name">Name</label>
                <input
                  id="admin-name"
                  name="name"
                  autoComplete="name"
                  maxLength={100}
                  required
                />
              </>
            )}
            <label htmlFor="admin-email">Email</label>
            <input
              id="admin-email"
              name="email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              maxLength={254}
              required
            />
            {!sent && (
              <>
                <label htmlFor="admin-password">Password</label>
                <input
                  id="admin-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  aria-describedby="admin-password-help"
                  minLength={8}
                  maxLength={128}
                  required
                />
                <p id="admin-password-help">Use at least 8 characters.</p>
                <label htmlFor="admin-confirm-password">Confirm password</label>
                <input
                  id="admin-confirm-password"
                  name="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  value={confirmation}
                  onChange={(event) => setConfirmation(event.target.value)}
                  ref={(input) => {
                    input?.setCustomValidity(confirmationError)
                  }}
                  aria-invalid={confirmationError !== ''}
                  aria-describedby="admin-confirm-password-error"
                  minLength={8}
                  maxLength={128}
                  required
                />
                <p id="admin-confirm-password-error" role="status">
                  {confirmationError}
                </p>
              </>
            )}
          </fieldset>
          <button
            type="submit"
            disabled={pending}
            aria-describedby="setup-status"
          >
            {pending
              ? 'Please wait…'
              : sent
                ? 'Resend verification email'
                : 'Create account'}{' '}
            <span aria-hidden="true">→</span>
          </button>
          {!sent && (
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setSent(true)
                setPassword('')
                setConfirmation('')
                setStatus(
                  'Enter your email to request another verification link.',
                )
              }}
            >
              Already registered? Resend verification
            </button>
          )}
          <p id="setup-status" role="status">
            {status}
          </p>
        </form>
      </main>
    )
  }
  return <div>Hello "/admin"!</div>
}
