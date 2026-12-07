import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { claimInquiryLimits } from '../../src/lib/inquiry-rate-limit.ts'
import { handleInquiry } from '../../src/lib/inquiry.ts'

test('Inquiry quotas: atomic shared counters, replay protection, expiry, and cleanup', async () => {
  const database = new DatabaseSync(':memory:')
  database.exec(
    readFileSync(
      new URL(
        '../../src/prisma/migrations/20261204010000_inquiry_rate_limit/migration.sql',
        import.meta.url,
      ),
      'utf8',
    ).replace('SERIAL', 'INTEGER'),
  )
  let previous = Promise.resolve()
  const transaction: Parameters<typeof claimInquiryLimits>[0] = (run) => {
    const next = previous.then(async () => {
      database.exec('BEGIN')
      try {
        await run(
          async (sql, ...values) =>
            database
              .prepare(sql)
              .all(
                Object.fromEntries(
                  values.map((value, index) => [`$${index + 1}`, value]),
                ),
              ) as Array<{ lastRequest: number }>,
        )
        database.exec('COMMIT')
      } catch (error) {
        database.exec('ROLLBACK')
        throw error
      }
    })
    previous = next.catch(() => {})
    return next
  }
  try {
    const now = 1800000000000
    const limits = [
      { key: 'a-global', duration: 60000, max: 10 },
      { key: 'b-recipient', duration: 60000, max: 1 },
    ]
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        claimInquiryLimits(transaction, limits, now),
      ),
    )
    assert.equal(results.filter((value) => value === 0).length, 1)
    assert.equal(
      database
        .prepare('SELECT count FROM inquiryratelimit WHERE key = ?')
        .get('a-global')?.count,
      1,
    )
    assert.equal(await claimInquiryLimits(transaction, limits, now + 59000), 1)
    assert.equal(await claimInquiryLimits(transaction, limits, now + 60000), 0)
    await claimInquiryLimits(
      transaction,
      [{ key: 'later', duration: 60000, max: 1 }],
      now + 86460000,
    )
    assert.equal(
      database.prepare('SELECT count(*) AS total FROM inquiryratelimit').get()
        ?.total,
      1,
    )

    let sent = 0
    const makeRequest = (email: string) =>
      new Request('https://example.com/api/inquiry', {
        method: 'POST',
        headers: {
          origin: 'https://example.com',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          email,
          projectType: 'A website from scratch',
          projectDetails: 'Hello',
          token: 'same-token',
        }),
      })
    const deps = {
      origin: 'https://example.com',
      ip: '192.0.2.1',
      secret: 'test-secret',
      claim: (rules: Parameters<typeof claimInquiryLimits>[1]) =>
        claimInquiryLimits(transaction, rules, now + 86460000),
      verify: async () => true,
      send: async () => {
        sent++
      },
    }
    const responses = await Promise.all([
      handleInquiry(makeRequest('one@example.com'), deps),
      handleInquiry(makeRequest('two@example.com'), deps),
    ])
    assert.deepEqual(responses.map((r) => r.status).sort(), [200, 429])
    assert.equal(sent, 1)
    const keys = database
      .prepare('SELECT key FROM inquiryratelimit')
      .all()
      .map((row) => row.key)
      .join(' ')
    assert.doesNotMatch(keys, /one@example|192\.0\.2\.1|same-token/)
  } finally {
    database.close()
  }
})
