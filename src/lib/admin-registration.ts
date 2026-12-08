import type { BetterAuthOptions, BetterAuthPlugin } from 'better-auth'
import { APIError, createAuthMiddleware } from 'better-auth/api'
import { createAdminAuthHooks, isAllowedAdminEmail } from './admin-auth.ts'
import { securityHeaders } from './security-headers.ts'

const authHeaders = {
  ...securityHeaders,
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
}

export function createAdminRegistrationOptions(
  allowedEmail: string | undefined,
  sendSetupEmail: (data: { email: string; url: string }) => Promise<void>,
  claimRecovery: (email: string) => Promise<number>,
  securityPlugins: BetterAuthPlugin[] = [],
) {
  return {
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      autoSignIn: false,
      requireEmailVerification: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      resetPasswordTokenExpiresIn: 900,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, token }) => {
        if (!isAllowedAdminEmail(user.email, allowedEmail))
          throw new Error('Admin setup unavailable')
        // Link scanners may open this page; only a password POST consumes the token.
        await sendSetupEmail({
          email: user.email,
          url: '/admin?' + new URLSearchParams({ token }),
        })
      },
    },
    databaseHooks: {
      ...createAdminAuthHooks(allowedEmail),
      verification: {
        delete: {
          before: async (verification, ctx) => {
            // Better Auth consumes reset tokens inside the password transaction.
            // Use its internal adapter so verification joins that same transaction.
            if (ctx?.path !== '/reset-password') return
            if (
              verification.identifier !== 'reset-password:' + ctx.body?.token ||
              verification.expiresAt <= new Date()
            )
              return // Ignore expired-token cleanup; it does not prove ownership.
            const user = await ctx.context.internalAdapter.findUserById(
              verification.value,
            )
            if (!user || !isAllowedAdminEmail(user.email, allowedEmail))
              throw new APIError('BAD_REQUEST', {
                message: 'Invalid setup link.',
              })
            const updated = await ctx.context.internalAdapter.updateUser(
              user.id,
              { emailVerified: true },
            )
            if (!updated.emailVerified)
              throw new Error('Unable to verify admin email')
          },
        },
      },
    },
    rateLimit: {
      enabled: true,
      storage: 'database',
      window: 60,
      max: 20,
      customRules: {
        '/sign-in/email': { window: 60, max: 5 },
        '/request-password-reset': { window: 60, max: 3 },
        '/reset-password': { window: 60, max: 5 },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path === '/sign-up/email')
          throw new APIError('FORBIDDEN', {
            message: 'Registration is disabled.',
          })
        if (
          [
            '/sign-in/email',
            '/request-password-reset',
            '/reset-password',
          ].includes(ctx.path)
        ) {
          if (
            ctx.headers?.get('origin') !== new URL(ctx.context.baseURL).origin
          )
            throw new APIError('FORBIDDEN', { message: 'Invalid origin.' })
        }
        if (
          ctx.path === '/sign-in/email' ||
          ctx.path === '/request-password-reset'
        ) {
          if (!isAllowedAdminEmail(ctx.body?.email, allowedEmail))
            throw new APIError('BAD_REQUEST', {
              message: 'Unable to authenticate.',
            })
          const email = allowedEmail!.trim().toLowerCase()
          return {
            context: {
              body: {
                ...ctx.body,
                email,
                ...(ctx.path === '/request-password-reset'
                  ? { redirectTo: '/admin' }
                  : { callbackURL: '/admin' }),
              },
            },
          }
        }
        if (ctx.path === '/reset-password') {
          const token = ctx.body?.token
          if (typeof token !== 'string' || !token || token.length > 512)
            throw new APIError('BAD_REQUEST', {
              message: 'Invalid setup link.',
            })
          const verification =
            await ctx.context.internalAdapter.findVerificationValue(
              'reset-password:' + token,
            )
          const user =
            verification && verification.expiresAt > new Date()
              ? await ctx.context.internalAdapter.findUserById(
                  verification.value,
                )
              : null
          if (!user || !isAllowedAdminEmail(user.email, allowedEmail))
            throw new APIError('BAD_REQUEST', {
              message: 'Invalid setup link.',
            })
        }
      }),
    },
    // Plugin hooks run in array order, after the side-effect-free application guard.
    plugins: [
      ...securityPlugins,
      {
        id: 'admin-recovery',
        hooks: {
          before: [
            {
              matcher: (ctx) => ctx.path === '/request-password-reset',
              handler: createAuthMiddleware(async (ctx) => {
                const email = allowedEmail!.trim().toLowerCase()
                const retryAfter = await claimRecovery(email)
                if (retryAfter)
                  throw new APIError(
                    'TOO_MANY_REQUESTS',
                    {
                      message:
                        'Please wait before requesting another setup link.',
                    },
                    { 'Retry-After': String(retryAfter) },
                  )
                const existing =
                  await ctx.context.internalAdapter.findUserByEmail(email)
                if (!existing) {
                  if ((await ctx.context.internalAdapter.countTotalUsers()) > 0)
                    throw new APIError('BAD_REQUEST', {
                      message: 'Admin setup unavailable.',
                    })
                  // Pending user only: no password, verified identity, or session yet.
                  await ctx.context.internalAdapter.createUser(
                    { email, name: 'Admin', emailVerified: false },
                    { method: 'email-password' },
                  )
                }
              }),
            },
          ],
        },
      },
    ],
    logger: { disabled: true },
    onAPIError: { throw: true },
  } satisfies BetterAuthOptions
}

export async function handleAdminAuthRequest(
  request: Request,
  handler: (request: Request) => Promise<Response>,
) {
  const url = new URL(request.url)
  const allowed =
    request.method === 'POST' &&
    [
      '/api/auth/sign-in/email',
      '/api/auth/request-password-reset',
      '/api/auth/reset-password',
      '/api/auth/sign-out',
    ].includes(url.pathname)
  if (!allowed) return new Response(null, { status: 404, headers: authHeaders })
  if (request.headers.get('origin') !== url.origin)
    return new Response(null, { status: 403, headers: authHeaders })
  try {
    const response = await handler(request)
    if (response.status >= 500) throw new Error('Auth unavailable')
    for (const [name, value] of Object.entries(authHeaders))
      response.headers.set(name, value)
    return response
  } catch {
    // No raw exceptions: provider errors can contain tokens, credentials or SQL.
    console.error('Admin authentication request failed.')
    return Response.json(
      { message: 'Unable to complete the request. Please try again.' },
      { status: 503, headers: authHeaders },
    )
  }
}
