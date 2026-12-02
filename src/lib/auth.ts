import { betterAuth } from 'better-auth'
import { env } from 'cloudflare:workers'
import { prismaAdapter } from 'better-auth/adapters/prisma'
import type { PrismaClient } from '../prisma/generated/client'
import { getAuthBaseURL } from './auth-url'
import { createAdminRegistrationOptions } from './admin-registration'
import { createVerificationEmailSender } from './verification-email'

export function createAuth(database: PrismaClient) {
  return betterAuth({
    ...createAdminRegistrationOptions(
      process.env.ALLOWED_EMAIL_LOGIN,
      createVerificationEmailSender(
        process.env.RESEND_API_KEY,
        process.env.RESEND_FROM_EMAIL,
      ),
    ),
    database: prismaAdapter(database, {
      provider: 'postgresql',
      transaction: true,
    }),
    advanced: {
      database: { generateId: 'serial' },
      ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] },
    },
    baseURL: getAuthBaseURL(
      process.env.BETTER_AUTH_URL,
      env.AUTH_ENV !== 'development',
    ),
    secret: process.env.BETTER_AUTH_SECRET,
  })
}
