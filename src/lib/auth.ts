import { betterAuth } from 'better-auth'
import { dash, sentinel } from '@better-auth/infra'
import { env } from 'cloudflare:workers'
import { prismaAdapter } from 'better-auth/adapters/prisma'
import type { PrismaClient } from '../prisma/generated/client'
import { getAuthBaseURL } from './auth-url'
import { createAdminRegistrationOptions } from './admin-registration'
import { createLoginEmailSender } from './verification-email'
import { claimRecoveryRequest } from './admin-recovery'

export function createAuth(database: PrismaClient) {
  const baseURL = getAuthBaseURL(
    process.env.BETTER_AUTH_URL,
    env.AUTH_ENV !== 'development',
  )
  const sendSetupEmail = createLoginEmailSender(
    process.env.RESEND_API_KEY,
    process.env.RESEND_FROM_EMAIL,
  )
  return betterAuth({
    ...createAdminRegistrationOptions(
      process.env.ALLOWED_EMAIL_LOGIN,
      ({ email, url }) =>
        sendSetupEmail({ email, url: new URL(url, baseURL).href }),
      (email) =>
        claimRecoveryRequest(
          (run) =>
            database.$transaction((tx) =>
              run((query, ...values) => tx.$queryRawUnsafe(query, ...values)),
            ),
          email,
        ),
      [
        dash(),
        sentinel({
          apiKey: process.env.BETTER_AUTH_API_KEY,
          security: {
            emailNormalization: { enabled: false },
            credentialStuffing: {
              enabled: true,
              thresholds: { challenge: 3, block: 5 },
            },
            compromisedPassword: { enabled: true, action: 'block' },
          },
        }),
      ],
    ),
    database: prismaAdapter(database, {
      provider: 'postgresql',
      transaction: true,
    }),
    advanced: {
      database: { generateId: 'serial' },
      ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] },
    },
    baseURL,
    secret: process.env.BETTER_AUTH_SECRET,
  })
}
