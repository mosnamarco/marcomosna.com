import type { BetterAuthOptions } from 'better-auth'

function normalizeEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const email = value.trim().toLowerCase()
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ? email
    : null
}

export function isAllowedAdminEmail(email: unknown, allowedEmail: unknown) {
  const allowed = normalizeEmail(allowedEmail)
  return allowed !== null && normalizeEmail(email) === allowed
}

export function getAdminPageState(
  userCount: number,
  sessionEmail: unknown,
  allowedEmail: unknown,
  sessionVerified = false,
  hasUnverifiedUser = false,
) {
  if (userCount === 0) return 'setup'
  if (sessionVerified && isAllowedAdminEmail(sessionEmail, allowedEmail))
    return 'admin'
  return hasUnverifiedUser ? 'verify' : 'denied'
}

export function createAdminAuthHooks(allowedEmail: string | undefined) {
  return {
    user: {
      create: {
        before: async (user, context) => {
          // Prevent accidental account creation for this personal site's admin panel.
          if (!context || !isAllowedAdminEmail(user.email, allowedEmail))
            return false
          if ((await context.context.internalAdapter.countTotalUsers()) > 0)
            return false
          // Concurrent attempts share one canonical email and the database's unique email constraint.
          return { data: { ...user, email: normalizeEmail(user.email)! } }
        },
      },
      update: {
        before: async (user) => {
          if (user.email === undefined) return
          if (!isAllowedAdminEmail(user.email, allowedEmail)) return false
          return { data: { ...user, email: normalizeEmail(user.email)! } }
        },
      },
    },
    session: {
      create: {
        before: async (session, context) => {
          // Prevent unwanted logins, including direct auth requests for existing accounts.
          if (!context) return false
          const user = await context.context.internalAdapter.findUserById(
            session.userId,
          )
          return (
            user?.emailVerified === true &&
            isAllowedAdminEmail(user.email, allowedEmail)
          )
        },
      },
    },
  } satisfies NonNullable<BetterAuthOptions['databaseHooks']>
}
