type Query = (
  query: string,
  ...values: Array<string | number>
) => Promise<Array<{ lastRequest: number | bigint }>>
type Transaction = (run: (query: Query) => Promise<void>) => Promise<void>

class LoginRateLimit extends Error {
  readonly retryAfter: number
  constructor(retryAfter: number) {
    super('Login request limit reached')
    this.retryAfter = retryAfter
  }
}

export async function claimRecoveryRequest(
  transaction: Transaction,
  email: string,
) {
  const now = Date.now()
  try {
    await transaction(async (query) => {
      let retryAfter = 0
      // Fixed windows start with the first accepted request; denial rolls back every counter.
      for (const [name, duration, max] of [
        ['minute', 60000, 1],
        ['hour', 3600000, 5],
        ['day', 86400000, 10],
      ] as const) {
        const key = `admin-login:${email}:${name}`
        const rows = await query(
          `
          INSERT INTO loginratelimit (key, count, "lastRequest") VALUES ($1, 1, $2)
          ON CONFLICT (key) DO UPDATE SET
            count = CASE WHEN loginratelimit."lastRequest" <= $3 THEN 1 ELSE loginratelimit.count + 1 END,
            "lastRequest" = CASE WHEN loginratelimit."lastRequest" <= $3 THEN $2 ELSE loginratelimit."lastRequest" END
          WHERE loginratelimit."lastRequest" <= $3 OR loginratelimit.count < $4
          RETURNING "lastRequest"
        `,
          key,
          now,
          now - duration,
          max,
        )
        if (!rows.length) {
          const [row] = await query(
            'SELECT "lastRequest" FROM loginratelimit WHERE key = $1',
            key,
          )
          retryAfter = Math.max(
            retryAfter,
            1,
            Math.ceil((Number(row.lastRequest) + duration - now) / 1000),
          )
        }
      }
      if (retryAfter) throw new LoginRateLimit(retryAfter)
    })
    return 0
  } catch (error) {
    if (error instanceof LoginRateLimit) return error.retryAfter
    throw error
  }
}
