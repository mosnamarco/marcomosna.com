import { useState } from 'react'

export default function AdminAuthForm({
  token,
  error,
}: {
  token?: string
  error?: string
}) {
  const [recovery, setRecovery] = useState(false)
  const [pending, setPending] = useState(false)
  const [passwordSaved, setPasswordSaved] = useState(false)
  const [status, setStatus] = useState(
    error ? 'That setup link could not be used. Request another below.' : '',
  )
  const title = token
    ? 'Set your admin password'
    : recovery
      ? 'Request a password setup link'
      : 'Admin login'
  if (passwordSaved)
    return (
      <main className="policy-page admin-setup" aria-labelledby="saved-heading">
        <h1 id="saved-heading">Password saved</h1>
        <p role="status">
          Your password is ready. Sign in with your admin email and new
          password.
        </p>
        <a className="admin-auth-secondary" href="/admin">
          Continue to sign in
        </a>
      </main>
    )
  return (
    <main className="policy-page admin-setup" aria-labelledby="login-heading">
      <h1 id="login-heading">{title}</h1>
      <p>
        {token
          ? 'Choose a password of 12–128 characters. This verifies your email; sign in afterwards.'
          : recovery
            ? 'Enter the admin email. Use this for first-time setup or a forgotten password. The single-use link expires in 15 minutes.'
            : 'Sign in with your admin email and password.'}
      </p>
      <form
        className="inquiry-form max-w-md"
        aria-labelledby="login-heading"
        aria-describedby="login-status"
        aria-busy={pending}
        onSubmit={async (event) => {
          event.preventDefault()
          if (pending) return
          const data = new FormData(event.currentTarget)
          const email = String(data.get('email') ?? '').trim()
          const password = String(data.get('password') ?? '')
          if (token && password !== data.get('confirmPassword')) {
            setStatus('Passwords do not match.')
            return
          }
          setPending(true)
          setStatus('')
          try {
            // Sentinel collects the page URL. Keep the bearer token only in this form.
            if (token)
              window.history.replaceState(window.history.state, '', '/admin')
            // Load fingerprinting only when an admin submits an authentication request.
            const { authClient } = await import('../lib/auth-client')
            const result = token
              ? await authClient.resetPassword({ token, newPassword: password })
              : recovery
                ? await authClient.requestPasswordReset({
                    email,
                    redirectTo: '/admin',
                  })
                : await authClient.signIn.email({
                    email,
                    password,
                    callbackURL: '/admin',
                  })
            if (result.error) {
              setStatus(
                result.error.status === 429
                  ? 'Too many requests. Please wait before trying again.'
                  : token
                    ? 'Unable to set this password. Use a strong, unique password or request a fresh setup link.'
                    : recovery
                      ? 'Unable to send the setup email. Check the admin email and try again later.'
                      : 'Unable to sign in. Check your credentials or use a password setup link.',
              )
            } else if (token) {
              setPasswordSaved(true)
            } else if (recovery) {
              setStatus(
                'Setup email sent. Check your inbox and spam folder. The link expires in 15 minutes. If it does not arrive, wait at least one minute before trying again.',
              )
            } else {
              window.location.assign('/admin')
            }
          } catch {
            setStatus('Unable to connect. Please try again.')
          } finally {
            setPending(false)
          }
        }}
      >
        {!token && (
          <>
            <label htmlFor="admin-email">Admin email</label>
            <input
              id="admin-email"
              name="email"
              type="email"
              autoComplete="username"
              required
              disabled={pending}
            />
          </>
        )}
        {(!recovery || token) && (
          <>
            <label htmlFor="admin-password">
              {token ? 'New password' : 'Password'}
            </label>
            <input
              id="admin-password"
              name="password"
              type="password"
              autoComplete={token ? 'new-password' : 'current-password'}
              minLength={token ? 12 : undefined}
              maxLength={128}
              required
              disabled={pending}
            />
          </>
        )}
        {token && (
          <>
            <label htmlFor="admin-confirm">Confirm password</label>
            <input
              id="admin-confirm"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              required
              disabled={pending}
            />
          </>
        )}
        <button type="submit" disabled={pending}>
          {pending
            ? token
              ? 'Saving password…'
              : recovery
                ? 'Sending setup email…'
                : 'Signing in…'
            : token
              ? 'Save password'
              : recovery
                ? 'Send setup link'
                : 'Sign in'}
        </button>
        <p
          id="login-status"
          className="admin-auth-status"
          role="status"
          aria-atomic="true"
        >
          {status}
        </p>
      </form>
      {token ? (
        <a className="admin-auth-secondary" href="/admin">
          Back to login / request a new link
        </a>
      ) : (
        <div className="admin-auth-alternative">
          {!recovery && <p>First time or forgot password?</p>}
          <button
            className="admin-auth-secondary"
            type="button"
            disabled={pending}
            onClick={() => {
              setRecovery(!recovery)
              setStatus('')
            }}
          >
            {recovery ? 'Back to password login' : 'Set or reset password'}
          </button>
        </div>
      )}
    </main>
  )
}
