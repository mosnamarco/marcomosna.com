import type { InquiryLimit } from './inquiry.ts'

type Query = (
  sql: string,
  ...values: Array<string | number>
) => Promise<Array<{ lastRequest: number | bigint }>>
type Transaction = (run: (query: Query) => Promise<void>) => Promise<void>
class Limited extends Error {
  readonly retryAfter: number
  constructor(retryAfter: number) {
    super('Inquiry rate limit reached')
    this.retryAfter = retryAfter
  }
}

export async function claimInquiryLimits(
  transaction: Transaction,
  limits: InquiryLimit[],
  now = Date.now(),
) {
  try {
    await transaction(async (query) => {
      // Separate table from auth counters. Keep at most the longest window (24h).
      await query(
        'DELETE FROM inquiryratelimit WHERE "lastRequest" <= $1',
        now - 86400000,
      )
      for (const limit of [...limits].sort((a, b) =>
        a.key.localeCompare(b.key),
      )) {
        const rows = await query(
          `INSERT INTO inquiryratelimit (key, count, "lastRequest") VALUES ($1, 1, $2)
          ON CONFLICT (key) DO UPDATE SET
          count = CASE WHEN inquiryratelimit."lastRequest" <= $3 THEN 1 ELSE inquiryratelimit.count + 1 END,
          "lastRequest" = CASE WHEN inquiryratelimit."lastRequest" <= $3 THEN $2 ELSE inquiryratelimit."lastRequest" END
          WHERE inquiryratelimit."lastRequest" <= $3 OR inquiryratelimit.count < $4
          RETURNING "lastRequest"`,
          limit.key,
          now,
          now - limit.duration,
          limit.max,
        )
        if (!rows.length) {
          const [row] = await query(
            'SELECT "lastRequest" FROM inquiryratelimit WHERE key = $1',
            limit.key,
          )
          throw new Limited(
            Math.max(
              1,
              Math.ceil(
                (Number(row.lastRequest) + limit.duration - now) / 1000,
              ),
            ),
          )
        }
      }
    })
    return 0
  } catch (error) {
    if (error instanceof Limited) return error.retryAfter
    throw error
  }
}
