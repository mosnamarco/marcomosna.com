import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import { betterAuth } from 'better-auth'
import { createEmailVerificationToken } from 'better-auth/api'
import { getMigrations } from 'better-auth/db/migration'
import {
  createAdminRegistrationOptions,
  handleAdminAuthRequest,
} from '../../src/lib/admin-registration.ts'

const email = 'owner@example.com'
const body = {
  email,
  name: 'Owner',
  password: 'test-password-123',
  confirmPassword: 'test-password-123',
  website: '',
}
const secret = 'test-only-secret-for-admin-registration-123'

async function fixture(
  send: (url: string) => Promise<void>,
  rateLimit = false,
) {
  const database = new DatabaseSync(':memory:')
  const registration = createAdminRegistrationOptions(email, async ({ url }) =>
    send(url),
  )
  const options = {
    ...registration,
    rateLimit: { ...registration.rateLimit, enabled: rateLimit },
    database,
    baseURL: 'http://localhost:5173',
    secret,
  }
  await (await getMigrations(options)).runMigrations()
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
        body: JSON.stringify(data),
      }),
      auth.handler,
    )
  return { database, auth, request }
}

test('Email signup: hash the password and create a session only after email verification', async (t) => {
  const messages: string[] = []
  const { database, auth, request } = await fixture(async (url) => {
    messages.push(url)
  })
  t.after(() => database.close())
  const response = await request('sign-up/email', body)
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('set-cookie'), null)
  assert.equal((await response.json()).token, null)
  const account = database.prepare('SELECT password FROM account').get()!
  assert.ok(account.password)
  assert.notEqual(account.password, body.password)
  assert.equal(
    database.prepare('SELECT emailVerified FROM user').get()!.emailVerified,
    0,
  )
  await assert.rejects(
    auth.api.signInEmail({ body: { email, password: body.password } }),
  )
  assert.equal(messages.length, 1)
  assert.equal(new URL(messages[0]).searchParams.get('callbackURL'), '/admin')
  const expiredToken = await createEmailVerificationToken(
    secret,
    email,
    undefined,
    -1,
  )
  const expired = await handleAdminAuthRequest(
    new Request(
      `http://localhost:5173/api/auth/verify-email?token=${expiredToken}&callbackURL=/admin`,
    ),
    auth.handler,
  )
  assert.equal(expired.status, 302)
  assert.ok(expired.headers.get('location')?.includes('error='))
  assert.equal(expired.headers.get('set-cookie'), null)
  const verified = await handleAdminAuthRequest(
    new Request(messages[0]),
    auth.handler,
  )
  assert.equal(verified.status, 302)
  assert.ok(verified.headers.get('set-cookie'))
  const cookie = verified.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ')
  const session = await auth.api.getSession({
    headers: new Headers({ cookie }),
  })
  assert.equal(session?.user.emailVerified, true)
  assert.equal(session.user.email, email)
  await request('sign-up/email', body)
  assert.equal(
    database.prepare('SELECT count(*) AS count FROM user').get()!.count,
    1,
  )
})

test('Email signup: reject invalid fields, bots, unauthorized origins, and forged verification links', async (t) => {
  const { database, auth, request } = await fixture(async () => {})
  t.after(() => database.close())
  const crossOrigin = await handleAdminAuthRequest(
    new Request('http://localhost:5173/api/auth/sign-up/email', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'https://untrusted.example',
      },
      body: JSON.stringify(body),
    }),
    auth.handler,
  )
  assert.equal(crossOrigin.status, 403)
  for (const changes of [
    { name: ' ' },
    { name: 'x'.repeat(101) },
    { email: 'other@example.com' },
    { website: 'bot' },
    { website: undefined },
    { confirmPassword: 'different' },
    { password: 'short', confirmPassword: 'short' },
  ]) {
    assert.equal(
      (await request('sign-up/email', { ...body, ...changes })).status,
      400,
    )
  }
  assert.equal(
    database.prepare('SELECT count(*) AS count FROM user').get()!.count,
    0,
  )
  const invalid = await handleAdminAuthRequest(
    new Request(
      'http://localhost:5173/api/auth/verify-email?token=invalid&callbackURL=/admin',
    ),
    auth.handler,
  )
  assert.equal(invalid.status, 302)
  assert.equal(invalid.headers.get('set-cookie'), null)
  assert.ok(invalid.headers.get('location')?.includes('error='))
  assert.equal((await request('sign-in/email', body)).status, 404)
})

test('Email verification: preserve unverified accounts after delivery failure and allow retry', async (t) => {
  let fail = true
  let deliveries = 0
  const { database, request } = await fixture(async () => {
    if (fail) throw new Error('provider-private-details')
    deliveries++
  })
  t.after(() => database.close())
  await request('sign-up/email', body)
  assert.equal(
    database.prepare('SELECT emailVerified FROM user').get()!.emailVerified,
    0,
  )
  const failed = await request('send-verification-email', {
    email,
    website: '',
  })
  assert.equal(failed.status, 503)
  assert.ok(!(await failed.text()).includes('provider-private-details'))
  fail = false
  assert.equal(
    (await request('send-verification-email', { email, website: '' })).status,
    200,
  )
  assert.equal(deliveries, 1)
})

test('Signup rate limit: reject the fourth request within one minute', async (t) => {
  const { database, request } = await fixture(async () => {}, true)
  t.after(() => database.close())
  for (let attempt = 0; attempt < 3; attempt++) {
    assert.equal(
      (await request('sign-up/email', { ...body, website: 'bot' })).status,
      400,
    )
  }
  assert.equal((await request('sign-up/email', body)).status, 429)
})

test('Authentication: accept valid credentials and reject invalid, expired, or revoked sessions', async (t) => {
  const messages: string[] = []
  const { database, auth, request } = await fixture(async (url) => {
    messages.push(url)
  })
  t.after(() => database.close())
  await request('sign-up/email', body)
  await handleAdminAuthRequest(new Request(messages[0]), auth.handler)
  for (const credentials of [
    { email, password: 'wrong-password' },
    { email: 'missing@example.com', password: body.password },
  ]) {
    await assert.rejects(auth.api.signInEmail({ body: credentials }))
  }
  const login = await auth.api.signInEmail({
    body: { email, password: body.password },
    asResponse: true,
  })
  assert.equal(login.status, 200)
  const cookie = login.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ')
  const headers = new Headers({ cookie })
  const session = await auth.api.getSession({ headers })
  assert.equal(session?.user.email, email)
  assert.equal(await auth.api.getSession({ headers: new Headers() }), null)
  assert.equal(
    await auth.api.getSession({
      headers: new Headers({ cookie: 'better-auth.session_token=forged' }),
    }),
    null,
  )
  await auth.api.signOut({ headers })
  assert.equal(await auth.api.getSession({ headers }), null)
  assert.equal(
    database
      .prepare('SELECT count(*) AS count FROM session WHERE token = ?')
      .get(session.session.token)!.count,
    0,
  )

  const nextLogin = await auth.api.signInEmail({
    body: { email, password: body.password },
    asResponse: true,
  })
  const nextCookie = nextLogin.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ')
  database.prepare('UPDATE session SET expiresAt = ?').run(0)
  assert.equal(
    await auth.api.getSession({ headers: new Headers({ cookie: nextCookie }) }),
    null,
  )
})

test('Signup validation: reject malformed fields and oversized passwords without side effects', async (t) => {
  let deliveries = 0
  const { database, request } = await fixture(async () => {
    deliveries++
  })
  t.after(() => database.close())
  for (const changes of [
    { email: null },
    { email: 123 },
    { name: null },
    { name: 123 },
    { password: null },
    { password: 123 },
    { confirmPassword: undefined },
    { website: null },
    { website: false },
    { password: 'x'.repeat(129), confirmPassword: 'x'.repeat(129) },
  ]) {
    const response = await request('sign-up/email', { ...body, ...changes })
    assert.equal(response.status, 400, JSON.stringify(changes))
    assert.equal(response.headers.get('set-cookie'), null)
  }
  for (const table of ['user', 'account', 'session']) {
    assert.equal(
      database.prepare(`SELECT count(*) AS count FROM ${table}`).get()!.count,
      0,
    )
  }
  assert.equal(deliveries, 0)
})

test('Verification resend: validate recipient and honeypot and reject the fourth request', async (t) => {
  let deliveries = 0
  const { database, request } = await fixture(async () => {
    deliveries++
  }, true)
  t.after(() => database.close())
  await request('sign-up/email', body)
  for (const data of [
    { email: 'other@example.com', website: '' },
    { email, website: 'bot' },
  ]) {
    assert.equal((await request('send-verification-email', data)).status, 400)
  }
  assert.equal(deliveries, 1)
  assert.equal(
    (await request('send-verification-email', { email, website: '' })).status,
    200,
  )
  assert.equal(deliveries, 2)
  assert.equal(
    (await request('send-verification-email', { email, website: '' })).status,
    429,
  )
  assert.equal(deliveries, 2)
})

test('Auth endpoints: reject unsupported methods and paths before calling the handler', async () => {
  for (const [method, path] of [
    ['GET', 'sign-up/email'],
    ['GET', 'send-verification-email'],
    ['POST', 'verify-email'],
    ['PUT', 'sign-up/email'],
    ['POST', 'sign-in/email'],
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
  const request = new Request(
    'http://localhost:5173/api/auth/verify-email?token=test-only',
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
