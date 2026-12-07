import type { BetterAuthOptions } from 'better-auth'
import { APIError, createAuthMiddleware } from 'better-auth/api'
import { magicLink } from 'better-auth/plugins/magic-link'
import { createAdminAuthHooks, isAllowedAdminEmail } from './admin-auth.ts'
import { securityHeaders } from './security-headers.ts'

const authHeaders = {
  ...securityHeaders,
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
}

export function createAdminRegistrationOptions(
  allowedEmail: string | undefined,
  sendLoginEmail: (data: { email: string; url: string }) => Promise<void>,
  claimRecovery: (email: string) => Promise<number>,
  verifyLogin: (token: string, hostname: string) => Promise<boolean>,
) {
  return {
    plugins: [
      magicLink({
        disableSignUp: false,
        expiresIn: 900,
        rateLimit: { window: 60, max: 5 },
        storeToken: 'hashed',
        sendMagicLink: sendLoginEmail,
      }),
    ],
    emailAndPassword: { enabled: false },
    databaseHooks: createAdminAuthHooks(allowedEmail),
    rateLimit: {
      enabled: true,
      storage: 'database',
      window: 60,
      max: 20,
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path === '/sign-in/magic-link') {
          if (
            ctx.headers?.get('origin') !== new URL(ctx.context.baseURL).origin
          )
            throw new APIError('FORBIDDEN', { message: 'Invalid origin.' })

          const token = ctx.body?.turnstileToken
          if (
            typeof token !== 'string' ||
            !token ||
            token.length > 2048 ||
            !(await verifyLogin(token, new URL(ctx.context.baseURL).hostname))
          )
            throw new APIError('FORBIDDEN', {
              message:
                'Complete security verification before requesting a login link.',
            })

          const email = allowedEmail?.trim().toLowerCase()
          if (!email || !isAllowedAdminEmail(email, allowedEmail))
            throw new APIError('BAD_REQUEST', {
              message: 'Email login is unavailable.',
            })
          const account =
            await ctx.context.internalAdapter.findUserByEmail(email)
          if (
            !account &&
            (await ctx.context.internalAdapter.countTotalUsers()) > 0
          )
            throw new APIError('BAD_REQUEST', {
              message: 'Email login is unavailable.',
            })
          const retryAfter = await claimRecovery(email)
          if (retryAfter) {
            throw new APIError(
              'TOO_MANY_REQUESTS',
              {
                message:
                  'Too many login-link requests. Please wait before trying again.',
              },
              { 'Retry-After': String(retryAfter) },
            )
          }
          return {
            context: {
              body: {
                email,
                name: 'Admin',
                callbackURL: '/admin',
                errorCallbackURL: '/admin',
              },
            },
          }
        }
      }),
    },
    logger: { disabled: true },
    onAPIError: { throw: true },
  } satisfies BetterAuthOptions
}

export async function handleAdminAuthRequest(
  request: Request,
  handler: (request: Request) => Promise<Response>,
) {
  const url = new URL(request.url)
  const path = url.pathname
  const verification = path === '/api/auth/magic-link/verify'
  const allowed =
    request.method === 'GET'
      ? verification
      : request.method === 'POST' &&
        (verification || path === '/api/auth/sign-in/magic-link')
  if (!allowed) return new Response(null, { status: 404, headers: authHeaders })
  if (verification) {
    const token = url.searchParams.get('token')
    const headers = authHeaders
    if (!token || token.length > 512)
      return new Response(null, {
        status: 303,
        headers: { ...headers, Location: '/admin?error=invalid_token' },
      })
    if (request.method === 'GET')
      return new Response(null, {
        status: 303,
        headers: {
          ...headers,
          Location: `/admin?${new URLSearchParams({ token })}`,
        },
      })
    if (request.headers.get('origin') !== url.origin)
      return new Response(null, { status: 403, headers })
    // Only an explicit same-origin POST may consume the emailed token.
    url.search = new URLSearchParams({
      token,
      callbackURL: '/admin',
      errorCallbackURL: '/admin',
    }).toString()
    request = new Request(url, { headers: request.headers })
  }
  try {
    const response = await handler(request)
    for (const [name, value] of Object.entries(authHeaders))
      response.headers.set(name, value)
    if (response.status >= 500)
      return Response.json(
        { message: 'Unable to complete the request. Please try again.' },
        { status: 503, headers: authHeaders },
      )
    return response
  } catch {
    return Response.json(
      { message: 'Unable to complete the request. Please try again.' },
      { status: 503, headers: authHeaders },
    )
  }
}
