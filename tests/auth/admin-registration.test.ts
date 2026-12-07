import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import { betterAuth } from 'better-auth'
import { getMigrations } from 'better-auth/db/migration'
import { claimRecoveryRequest } from '../../src/lib/admin-recovery.ts'
import {
  createAdminRegistrationOptions,
  handleAdminAuthRequest,
} from '../../src/lib/admin-registration.ts'

const email = 'owner@example.com'
const secret = 'test-only-secret-for-admin-registration-123'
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

function confirmLink(url: string) {
  return new Request(url, {
    method: 'POST',
    headers: { origin: new URL(url).origin },
  })
}

test('Email scanners: GET does not consume a link; only same-origin confirmation creates a session', async (t) => {
  const messages: string[] = []
  const { database, auth, request } = await fixture(async (url) => {
    messages.push(url)
  })
  t.after(() => database.close())
  await request('sign-in/magic-link', {})
  const scanned = await handleAdminAuthRequest(
    new Request(messages[0]),
    auth.handler,
  )
  assert.equal(scanned.headers.get('set-cookie'), null)
  assert.match(scanned.headers.get('location')!, /^\/admin\?token=/)
  for (const origin of ['', 'https://untrusted.example']) {
    const rejected = await handleAdminAuthRequest(
      new Request(messages[0], { method: 'POST', headers: { origin } }),
      auth.handler,
    )
    assert.equal(rejected.status, 403)
  }
  const confirmed = await handleAdminAuthRequest(
    confirmLink(messages[0]),
    auth.handler,
  )
  assert.ok(confirmed.headers.get('set-cookie'))
})

async function fixture(
  send: (url: string) => Promise<void>,
  rateLimit = false,
  verify = async (token: string) => token === 'test-proof',
) {
  const database = new DatabaseSync(':memory:')
  const transaction = transactionFor(database)
  const registration = createAdminRegistrationOptions(
    email,
    async ({ url }) => send(url),
    (recipient) => claimRecoveryRequest(transaction, recipient),
    verify,
  )
  const options = {
    ...registration,
    advanced: { database: { generateId: 'serial' as const } },
    rateLimit: { ...registration.rateLimit, enabled: rateLimit },
    database,
    baseURL: 'http://localhost:5173',
    secret,
  }
  await (
    await getMigrations({
      ...options,
      rateLimit: { ...options.rateLimit, enabled: true },
    })
  ).runMigrations()
  database.exec(loginRateLimitMigration)
  const auth = betterAuth(options)
  const request = (path: string, data: unknown) =>
    handleAdminAuthRequest(
      new Request(`http://localhost:5173/api/auth/${path}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'http://localhost:5173',
          'cf-connecting-ip': '127.0.0.1',
        },
        body: JSON.stringify({
          turnstileToken: 'test-proof',
          ...(data as object),
        }),
      }),
      auth.handler,
    )
  return { database, auth, request }
}

test('Login verification: invalid, missing and unavailable proofs never consume the email allowance', async (t) => {
  let sent = 0
  const { database, request } = await fixture(
    async () => {
      sent++
    },
    false,
    async (token) => {
      if (token === 'unavailable') throw new Error('private-verifier-error')
      return token === 'test-proof'
    },
  )
  t.after(() => database.close())
  for (const turnstileToken of [
    undefined,
    '',
    'invalid',
    'unavailable',
    'x'.repeat(2049),
  ]) {
    const response = await request('sign-in/magic-link', { turnstileToken })
    assert.ok(
      response.status >= 400,
      `Rejected proof: ${String(turnstileToken).slice(0, 20)}`,
    )
    assert.doesNotMatch(await response.text(), /private-verifier-error/)
    assert.equal(
      database.prepare('SELECT count(*) AS count FROM loginratelimit').get()!
        .count,
      0,
    )
    assert.equal(sent, 0)
  }
  assert.equal((await request('sign-in/magic-link', {})).status, 200)
  assert.equal(sent, 1)
})

test('Auth endpoints: reject unsupported methods and paths before calling the handler', async () => {
  for (const [method, path] of [
    ['POST', 'sign-up/email'],
    ['POST', 'sign-in/email'],
    ['POST', 'send-verification-email'],
    ['GET', 'verify-email'],
    ['GET', 'sign-up/email'],
    ['GET', 'send-verification-email'],
    ['POST', 'verify-email'],
    ['PUT', 'sign-up/email'],
    ['POST', 'sign-out'],
    ['POST', 'delete-user'],
    ['POST', 'change-email'],
    ['GET', 'get-session'],
  ]) {
    const response = await handleAdminAuthRequest(
      new Request(`http://localhost:5173/api/auth/${path}`, { method }),
      async () => {
        assert.fail('Blocked requests must never reach the auth handler')
      },
    )
    assert.equal(response.status, 404, `${method} ${path}`)
  }
})

test('Auth responses: prevent caching, sanitize server errors, and preserve redirects and cookies', async () => {
  const request = confirmLink(
    'http://localhost:5173/api/auth/magic-link/verify?token=test-only',
  )
  for (const handler of [
    async () => {
      throw new Error('private-database-details')
    },
    async () => new Response('private-database-details', { status: 500 }),
  ]) {
    const response = await handleAdminAuthRequest(request, handler)
    assert.equal(response.status, 503)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    assert.deepEqual(await response.json(), {
      message: 'Unable to complete the request. Please try again.',
    })
  }
  const response = await handleAdminAuthRequest(
    request,
    async () =>
      new Response(null, {
        status: 302,
        headers: { location: '/admin', 'set-cookie': 'test-only=value' },
      }),
  )
  assert.equal(response.status, 302)
  assert.equal(response.headers.get('location'), '/admin')
  assert.equal(response.headers.get('set-cookie'), 'test-only=value')
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.equal(response.headers.get('referrer-policy'), 'no-referrer')
})

test('Email login: account-wide cooldown, single-use link, and fifteen-minute expiry', async (t) => {
  const messages: string[] = []
  const { database, auth, request } = await fixture(async (url) => {
    messages.push(url)
  })
  t.after(() => database.close())
  assert.equal((await request('sign-in/magic-link', {})).status, 200)
  assert.equal(messages.length, 1)
  const token = database
    .prepare("SELECT * FROM verification WHERE identifier LIKE 'magic-link:%'")
    .get()!
  const expiresAt = new Date(token.expiresAt as string).getTime()
  assert.ok(expiresAt - Date.now() > 890000, String(token.expiresAt))
  assert.ok(expiresAt - Date.now() <= 900000)
  assert.ok(
    !String(token.identifier).includes(
      new URL(messages[0]).searchParams.get('token')!,
    ),
  )
  const responses = await Promise.all([
    request('sign-in/magic-link', {}),
    request('sign-in/magic-link', {}),
  ])
  assert.deepEqual(
    responses.map((r) => r.status),
    [429, 429],
  )
  assert.equal(messages.length, 1)
  assert.ok(Number(responses[0].headers.get('retry-after')) > 0)
  const verified = await handleAdminAuthRequest(
    confirmLink(messages[0]),
    auth.handler,
  )
  assert.ok(verified.headers.get('set-cookie'))
  assert.equal(
    (
      await handleAdminAuthRequest(confirmLink(messages[0]), auth.handler)
    ).headers.get('set-cookie'),
    null,
  )
  database
    .prepare(
      "UPDATE loginratelimit SET lastRequest = 0 WHERE key LIKE 'admin-login:%'",
    )
    .run()
  assert.equal((await request('sign-in/magic-link', {})).status, 200)
  database
    .prepare(
      "UPDATE verification SET expiresAt = 0 WHERE identifier LIKE 'magic-link:%'",
    )
    .run()
  const expired = await handleAdminAuthRequest(
    confirmLink(messages[1]),
    auth.handler,
  )
  assert.equal(expired.headers.get('set-cookie'), null)
  assert.match(expired.headers.get('location')!, /error=/)
})

test('Email login: independent browser sessions and outstanding links remain usable', async (t) => {
  const messages: string[] = []
  const { database, auth, request } = await fixture(async (url) => {
    messages.push(url)
  })
  t.after(() => database.close())
  assert.equal((await request('sign-in/magic-link', {})).status, 200)
  database
    .prepare('UPDATE loginratelimit SET "lastRequest" = 0 WHERE key = ?')
    .run(`admin-login:${email}:minute`)
  assert.equal((await request('sign-in/magic-link', {})).status, 200)
  const sessions = []
  for (const url of messages) {
    const response = await handleAdminAuthRequest(
      confirmLink(url),
      auth.handler,
    )
    const cookie = response.headers
      .getSetCookie()
      .map((value) => value.split(';')[0])
      .join('; ')
    const session = await auth.api.getSession({
      headers: new Headers({ cookie }),
      query: { disableRefresh: true },
    })
    assert.ok(session)
    assert.ok(session.session.expiresAt.getTime() - Date.now() > 604790000)
    assert.ok(session.session.expiresAt.getTime() - Date.now() <= 604800000)
    sessions.push(session.session.id)
  }
  assert.equal(new Set(sessions).size, 2)
  assert.equal(
    database.prepare('SELECT count(*) AS count FROM session').get()!.count,
    2,
  )
})

test('Email login: per-IP attempt limits return a retry delay without sending more mail', async (t) => {
  const messages: string[] = []
  const { database, request } = await fixture(async (url) => {
    messages.push(url)
  }, true)
  t.after(() => database.close())
  for (let i = 0; i < 5; i++) await request('sign-in/magic-link', {})
  const denied = await request('sign-in/magic-link', {})
  assert.equal(denied.status, 429)
  assert.ok(Number(denied.headers.get('x-retry-after')) > 0)
  assert.equal(messages.length, 1)
})

test('Login allowance: native limiter cleanup preserves hourly and daily counters', async (t) => {
  let sent = 0
  const { database, request } = await fixture(async () => {
    sent++
  }, true)
  t.after(() => database.close())
  const base = Date.now()
  let now = base
  t.mock.method(Date, 'now', () => now)
  for (let hour = 0; hour < 2; hour++) {
    for (let minute = 0; minute < 5; minute++) {
      now = base + hour * 3600000 + minute * 61000
      assert.equal((await request('sign-in/magic-link', {})).status, 200)
    }
    now += 61000
    assert.equal((await request('sign-in/magic-link', {})).status, 429)
  }
  now = base + 2 * 3600000
  assert.equal((await request('sign-in/magic-link', {})).status, 429)
  assert.equal(sent, 10)
})

test('Forgot login: no account on delivery failure, no arbitrary recipients, and delivery failure consumes the allowance', async (t) => {
  let fail = false
  const messages: string[] = []
  const { database, request } = await fixture(async (url) => {
    if (fail) throw new Error('private-provider-details')
    messages.push(url)
  })
  t.after(() => database.close())
  fail = true
  const response = await request('sign-in/magic-link', {
    email: 'attacker@example.com',
  })
  assert.equal(response.status, 503)
  assert.ok(!(await response.text()).includes('private-provider-details'))
  assert.equal((await request('sign-in/magic-link', {})).status, 429)
  assert.equal(
    database.prepare('SELECT count(*) AS count FROM user').get()!.count,
    0,
  )
})

test('Forgot login: reject cross-origin requests before consuming the allowance', async (t) => {
  const messages: string[] = []
  const { database, auth, request } = await fixture(async (url) => {
    messages.push(url)
  })
  t.after(() => database.close())
  const response = await handleAdminAuthRequest(
    new Request('http://localhost:5173/api/auth/sign-in/magic-link', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'https://untrusted.example',
      },
      body: '{}',
    }),
    auth.handler,
  )
  assert.equal(response.status, 403)
  assert.equal(
    database
      .prepare(
        "SELECT count(*) AS count FROM loginratelimit WHERE key LIKE 'admin-login:%'",
      )
      .get()!.count,
    0,
  )
  const responses = await Promise.all([
    request('sign-in/magic-link', {}),
    request('sign-in/magic-link', {}),
  ])
  assert.deepEqual(responses.map((result) => result.status).sort(), [200, 429])
  assert.equal(messages.length, 1)
  const verified = await handleAdminAuthRequest(
    confirmLink(messages[0]),
    auth.handler,
  )
  assert.ok(verified.headers.get('set-cookie'))
  assert.equal(
    database.prepare('SELECT emailVerified FROM user').get()!.emailVerified,
    1,
  )
})

test('Login allowance: exact cooldown, hourly/daily caps, rollback, and database errors', async (t) => {
  const { database } = await fixture(async () => {})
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

test('Email-only authentication: bootstrap after verification, reuse the account, and reject password login', async (t) => {
  const messages: string[] = []
  const { database, auth, request } = await fixture(async (url) => {
    messages.push(url)
  })
  t.after(() => database.close())
  await request('sign-in/magic-link', {
    email: 'attacker@example.com',
    name: 'Attacker',
  })
  assert.equal(
    database.prepare('SELECT count(*) AS count FROM user').get()!.count,
    0,
  )
  const verified = await handleAdminAuthRequest(
    confirmLink(messages[0]),
    auth.handler,
  )
  const cookie = verified.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ')
  const headers = new Headers({ cookie })
  const session = await auth.api.getSession({ headers })
  assert.equal(session?.user.email, email)
  assert.equal(session.user.emailVerified, true)
  assert.equal(
    database.prepare('SELECT count(*) AS count FROM account').get()!.count,
    0,
  )
  await assert.rejects(
    auth.api.signInEmail({ body: { email, password: 'old-password' } }),
  )
  assert.equal(
    await auth.api.getSession({
      headers: new Headers({ cookie: 'better-auth.session_token=forged' }),
    }),
    null,
  )
  await auth.api.signOut({ headers })
  assert.equal(await auth.api.getSession({ headers }), null)
  database.prepare('UPDATE loginratelimit SET lastRequest = 0').run()
  await request('sign-in/magic-link', {})
  const next = await handleAdminAuthRequest(
    confirmLink(messages[1]),
    auth.handler,
  )
  assert.ok(next.headers.get('set-cookie'))
  assert.equal(
    database.prepare('SELECT count(*) AS count FROM user').get()!.count,
    1,
  )
  const nextCookie = next.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ')
  database.prepare('UPDATE session SET expiresAt = 0').run()
  assert.equal(
    await auth.api.getSession({ headers: new Headers({ cookie: nextCookie }) }),
    null,
  )
  database.prepare("UPDATE user SET email = 'different@example.com'").run()
  database.prepare('UPDATE loginratelimit SET lastRequest = 0').run()
  assert.equal((await request('sign-in/magic-link', {})).status, 400)
})
