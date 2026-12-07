import { createFileRoute } from '@tanstack/react-router'
import { env } from 'cloudflare:workers'
import { createDb } from '../prisma/db'
import { getAuthBaseURL } from '../lib/auth-url'
import { handleInquiry } from '../lib/inquiry'
import { claimInquiryLimits } from '../lib/inquiry-rate-limit'
import { readEmailTemplate } from '../lib/inquiry-template-store'
import {
  createInquirySender,
  verifyInquiryToken,
} from '../lib/inquiry-delivery'

function configuration() {
  const siteKey = process.env.TURNSTILE_SITE_KEY?.trim()
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim()
  const apiKey = process.env.RESEND_API_KEY?.trim()
  const from = process.env.RESEND_FROM_EMAIL?.trim()
  const notificationRecipient = process.env.NOTIFICATION_RECIPIENT?.trim()
  if (!siteKey || !secret || !apiKey || !from || !notificationRecipient)
    return null
  return { siteKey, secret, apiKey, from, notificationRecipient }
}
const unavailable = () =>
  Response.json(
    {
      message:
        'Online inquiries are unavailable. Please email hello@marcomosna.com.',
    },
    { status: 503, headers: { 'Cache-Control': 'no-store' } },
  )

export const Route = createFileRoute('/api/inquiry')({
  server: {
    handlers: {
      GET: () => {
        const config = configuration()
        return config
          ? Response.json(
              { siteKey: config.siteKey },
              { headers: { 'Cache-Control': 'no-store' } },
            )
          : unavailable()
      },
      POST: async ({ request }) => {
        let database: ReturnType<typeof createDb> | undefined
        try {
          const config = configuration()
          if (!config) return unavailable()
          const development = env.AUTH_ENV === 'development'
          // Only trust Cloudflare's injected client IP in production, never X-Forwarded-For.
          const ip = development
            ? '127.0.0.1'
            : 'cf' in request && request.cf
              ? (request.headers.get('cf-connecting-ip') ?? '')
              : ''
          return await handleInquiry(request, {
            origin: new URL(
              getAuthBaseURL(process.env.BETTER_AUTH_URL, !development),
            ).origin,
            ip,
            secret: config.secret,
            claim: (limits) => {
              database ??= createDb(env.HYPERDRIVE.connectionString)
              return claimInquiryLimits(
                (run) =>
                  database!.$transaction((tx) =>
                    run((sql, ...values) => tx.$queryRawUnsafe(sql, ...values)),
                  ),
                limits,
              )
            },
            verify: (token, remoteIp, hostname) =>
              verifyInquiryToken(config.secret, token, remoteIp, hostname),
            send: createInquirySender(
              config.apiKey,
              config.from,
              config.notificationRecipient,
              {
                loadTemplate: () => {
                  database ??= createDb(env.HYPERDRIVE.connectionString)
                  return readEmailTemplate(database, env.MEDIA_BUCKET)
                },
                bucket: env.MEDIA_BUCKET,
                origin: new URL(
                  getAuthBaseURL(process.env.BETTER_AUTH_URL, !development),
                ).origin,
              },
            ),
          })
        } catch {
          return unavailable()
        } finally {
          if (database) await database.$disconnect().catch(() => {})
        }
      },
    },
  },
})
