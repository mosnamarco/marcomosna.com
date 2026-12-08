import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import { claimRecoveryRequest } from '../../src/lib/admin-recovery.ts'

const email = 'owner@example.com'
const loginRateLimitMigration = readFileSync(
  new URL(
    '../../src/prisma/migrations/20261203000000_login_rate_limit/migration.sql',
    import.meta.url,
  ),
  'utf8',
).replace('SERIAL', 'INTEGER')

test('Login allowance migration: preserve account counters without copying per-IP rows', () => {
  const database = new DatabaseSync(':memory:')
  try {
    database.exec(`
      CREATE TABLE ratelimit (key TEXT, count INTEGER, "lastRequest" BIGINT);
      INSERT INTO ratelimit VALUES ('admin-login:owner@example.com:day', 8, 1800000000000);
      INSERT INTO ratelimit VALUES ('127.0.0.1/sign-in/magic-link', 2, 1800000000000);
    `)
    database.exec(loginRateLimitMigration)
    const rows = database.prepare('SELECT * FROM loginratelimit').all()
    assert.equal(rows.length, 1)
    assert.equal(rows[0].key, 'admin-login:owner@example.com:day')
    assert.equal(rows[0].count, 8)
    assert.equal(rows[0].lastRequest, 1800000000000)
  } finally {
    database.close()
  }
})

function transactionFor(
  database: DatabaseSync,
): Parameters<typeof claimRecoveryRequest>[0] {
  let previous = Promise.resolve()
  return (run) => {
    const next = previous.then(async () => {
      database.exec('BEGIN')
      try {
        await run(
          async (query, ...values) =>
            database
              .prepare(query)
              .all(
                Object.fromEntries(
                  values.map((value, index) => ['$' + (index + 1), value]),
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
}

test('Login allowance: exact cooldown, hourly/daily caps, rollback, and database errors', async (t) => {
  const database = new DatabaseSync(':memory:')
  database.exec(
    'CREATE TABLE ratelimit (key TEXT, count INTEGER, "lastRequest" BIGINT)',
  )
  database.exec(loginRateLimitMigration)
  t.after(() => database.close())
  const base = 1800000000000
  let now = base
  t.mock.method(Date, 'now', () => now)
  const transaction = transactionFor(database)
  const claim = () => claimRecoveryRequest(transaction, email)
  assert.equal(await claim(), 0)
  now += 59999
  assert.equal(await claim(), 1)
  now += 1
  assert.equal(await claim(), 0)
  for (let i = 2; i < 5; i++) {
    now = base + i * 60000
    assert.equal(await claim(), 0)
  }
  now = base + 5 * 60000
  assert.equal(await claim(), 3300)
  assert.equal(
    database
      .prepare('SELECT count FROM loginratelimit WHERE key = ?')
      .get('admin-login:' + email + ':day')!.count,
    5,
  )
  now = base + 3600000
  for (let i = 0; i < 5; i++) {
    assert.equal(await claim(), 0)
    now += 60000
  }
  assert.equal(await claim(), Math.ceil((base + 86400000 - now) / 1000))
  now = base + 86400000 - 1
  assert.equal(await claim(), 1)
  now += 1
  assert.equal(await claim(), 0)
  await assert.rejects(
    claimRecoveryRequest(async () => {
      throw new Error('unavailable')
    }, email),
  )
})
