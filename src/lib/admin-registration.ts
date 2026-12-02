import type { BetterAuthOptions } from 'better-auth'
import { APIError, createAuthMiddleware } from 'better-auth/api'
import { createAdminAuthHooks, isAllowedAdminEmail } from './admin-auth.ts'

export type VerificationSender = NonNullable<
  NonNullable<BetterAuthOptions['emailVerification']>['sendVerificationEmail']
>

export function createAdminRegistrationOptions(
  allowedEmail: string | undefined,
  sendVerificationEmail: VerificationSender,
) {
  return {
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      autoSignIn: false,
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      expiresIn: 1800,
      sendVerificationEmail,
    },
    databaseHooks: createAdminAuthHooks(allowedEmail),
    rateLimit: {
      enabled: true,
      storage: 'database',
      window: 60,
      max: 20,
      customRules: {
        '/sign-up/email': { window: 60, max: 3 },
        '/send-verification-email': { window: 60, max: 3 },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (
          ctx.path !== '/sign-up/email' &&
          ctx.path !== '/send-verification-email'
        )
          return
        const body = ctx.body
        if (
          !body ||
          body.website !== '' ||
          !isAllowedAdminEmail(body.email, allowedEmail)
        ) {
          throw new APIError('BAD_REQUEST', {
            message: 'Unable to process this registration.',
          })
        }
        body.email = body.email.trim().toLowerCase()
        body.callbackURL = '/admin'
        if (ctx.path === '/sign-up/email') {
          if (
            typeof body.name !== 'string' ||
            !body.name.trim() ||
            body.name.trim().length > 100 ||
            typeof body.password !== 'string' ||
            body.password.length < 8 ||
            body.password.length > 128 ||
            body.confirmPassword !== body.password
          ) {
            throw new APIError('BAD_REQUEST', {
              message:
                'Check your name and matching passwords (8–128 characters).',
            })
          }
          body.name = body.name.trim()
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
  const path = new URL(request.url).pathname
  const allowed =
    request.method === 'GET'
      ? path === '/api/auth/verify-email'
      : request.method === 'POST' &&
        [
          '/api/auth/sign-up/email',
          '/api/auth/send-verification-email',
        ].includes(path)
  if (!allowed) return new Response(null, { status: 404 })
  try {
    const response = await handler(request)
    response.headers.set('Cache-Control', 'no-store')
    response.headers.set('Referrer-Policy', 'no-referrer')
    if (response.status >= 500)
      return Response.json(
        { message: 'Unable to complete the request. Please try again.' },
        { status: 503, headers: { 'Cache-Control': 'no-store' } },
      )
    return response
  } catch {
    return Response.json(
      { message: 'Unable to complete the request. Please try again.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    )
  }
}
