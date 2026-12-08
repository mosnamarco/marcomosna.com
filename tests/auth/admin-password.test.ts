import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { betterAuth } from 'better-auth'
import { APIError, createAuthMiddleware } from 'better-auth/api'
import { getMigrations } from 'better-auth/db/migration'
import {
  createAdminRegistrationOptions,
  handleAdminAuthRequest,
} from '../../src/lib/admin-registration.ts'

const email = 'owner@example.com'
const password = 'test-only-strong-password-123'

async function fixture(blockRecovery = false) {
  let claims = 0
  const database = new DatabaseSync(':memory:')
  const messages: string[] = []
  let denyRecovery = false
  const options = {
    ...createAdminRegistrationOptions(
      email,
      async ({ url }) => {
        messages.push(url)
      },
      async () => {
        claims++
        return denyRecovery ? 60 : 0
      },
      blockRecovery
        ? [
            {
              id: 'test-security',
              hooks: {
                before: [
                  {
                    matcher: (ctx) => ctx.path === '/request-password-reset',
                    handler: createAuthMiddleware(async () => {
                      throw new APIError('FORBIDDEN', { message: 'Blocked' })
                    }),
                  },
                ],
              },
            },
          ]
        : [],
    ),
    database,
    baseURL: 'https://example.com',
    secret: 'test-only-secret-for-admin-password-tests',
    advanced: { database: { generateId: 'serial' as const } },
  }
  await (await getMigrations(options)).runMigrations()
  database.exec(
    readFileSync(
      new URL(
        '../../src/prisma/migrations/20261208000000_credential_identity/migration.sql',
        import.meta.url,
      ),
      'utf8',
    ),
  )
  const auth = betterAuth(options)
  const request = (
    path: string,
    body: unknown = {},
    origin = 'https://example.com',
  ) =>
    handleAdminAuthRequest(
      new Request(`https://example.com/api/auth/${path}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin,
          'cf-connecting-ip': '192.0.2.1',
        },
        body: JSON.stringify(body),
      }),
      auth.handler,
    )
  return {
    database,
    auth,
    messages,
    request,
    claims: () => claims,
    limit: () => {
      denyRecovery = true
    },
  }
}

test('Password setup: emailed proof precedes password creation; no automatic login; password login succeeds', async (t) => {
  const f = await fixture()
  t.after(() => f.database.close())
  assert.equal(
    (await f.request('request-password-reset', { email, redirectTo: '/admin' }))
      .status,
    200,
  )
  assert.equal(f.messages.length, 1)
  assert.equal(
    f.database.prepare('SELECT emailVerified FROM user').get()!.emailVerified,
    0,
  )
  assert.equal(
    f.database.prepare('SELECT count(*) AS n FROM account').get()!.n,
    0,
  )
  const token = new URL(f.messages[0], 'https://example.com').searchParams.get(
    'token',
  )!
  const result = await f.request('reset-password', {
    token,
    newPassword: password,
  })
  assert.equal(result.status, 200, await result.clone().text())
  assert.equal(result.headers.get('set-cookie'), null)
  assert.equal(
    f.database.prepare('SELECT emailVerified FROM user').get()!.emailVerified,
    1,
  )
  assert.notEqual(
    f.database.prepare('SELECT password FROM account').get()!.password,
    password,
  )
  const login = await f.request('sign-in/email', { email, password })
  assert.equal(login.status, 200, await login.clone().text())
  assert.ok(login.headers.get('set-cookie'))
  assert.ok(
    (await f.request('reset-password', { token, newPassword: password }))
      .status >= 400,
  )
})

test('Password auth: deny public signup, magic links, wrong origin, non-admin email and invalid tokens', async (t) => {
  const f = await fixture()
  t.after(() => f.database.close())
  for (const path of [
    'sign-up/email',
    'sign-in/magic-link',
    'set-password',
    'change-email',
  ]) {
    const response = await f.request(path, { email, password, name: 'Admin' })
    assert.ok(response.status >= 400 && response.status < 500, path)
  }
  assert.equal(
    (
      await f.request(
        'request-password-reset',
        { email },
        'https://evil.example',
      )
    ).status,
    403,
  )
  assert.ok(
    (
      await f.request('request-password-reset', {
        email: 'attacker@example.com',
      })
    ).status >= 400,
  )
  assert.ok(
    (
      await f.request('sign-in/email', {
        email: 'attacker@example.com',
        password,
      })
    ).status >= 400,
  )
  assert.ok(
    (
      await f.request('reset-password', {
        token: 'fake',
        newPassword: password,
      })
    ).status >= 400,
  )
  assert.equal(f.messages.length, 0)
  assert.equal(f.database.prepare('SELECT count(*) AS n FROM user').get()!.n, 0)
})

test('Password setup: recovery limits prevent email and account creation', async (t) => {
  const f = await fixture()
  t.after(() => f.database.close())
  f.limit()
  const result = await f.request('request-password-reset', { email })
  assert.equal(result.status, 429)
  assert.equal(f.messages.length, 0)
  assert.equal(f.database.prepare('SELECT count(*) AS n FROM user').get()!.n, 0)
})

test('Password setup: weak passwords and expired tokens cannot verify the pending user', async (t) => {
  const f = await fixture()
  t.after(() => f.database.close())
  await f.request('request-password-reset', { email })
  const token = new URL(f.messages[0], 'https://example.com').searchParams.get(
    'token',
  )!
  assert.ok(
    (await f.request('reset-password', { token, newPassword: 'short' }))
      .status >= 400,
  )
  assert.equal(
    f.database.prepare('SELECT emailVerified FROM user').get()!.emailVerified,
    0,
  )
  f.database
    .prepare('UPDATE verification SET expiresAt = ?')
    .run(Date.now() - 60000)
  assert.ok(
    (await f.request('reset-password', { token, newPassword: password }))
      .status >= 400,
  )
  assert.equal(
    f.database.prepare('SELECT count(*) AS n FROM account').get()!.n,
    0,
  )
})

test('Password recovery: replaces credentials and revokes existing sessions', async (t) => {
  const f = await fixture()
  t.after(() => f.database.close())
  const reset = async (newPassword: string) => {
    assert.equal(
      (await f.request('request-password-reset', { email })).status,
      200,
    )
    const token = new URL(
      f.messages.at(-1)!,
      'https://example.com',
    ).searchParams.get('token')!
    assert.equal(
      (await f.request('reset-password', { token, newPassword })).status,
      200,
    )
  }
  await reset(password)
  assert.equal(
    (await f.request('sign-in/email', { email, password })).status,
    200,
  )
  assert.equal(
    f.database.prepare('SELECT count(*) AS n FROM session').get()!.n,
    1,
  )
  const replacement = 'another-test-only-password-456'
  await reset(replacement)
  assert.equal(
    f.database.prepare('SELECT count(*) AS n FROM session').get()!.n,
    0,
  )
  assert.equal(
    (await f.request('sign-in/email', { email, password })).status,
    401,
  )
  assert.equal(
    (await f.request('sign-in/email', { email, password: replacement })).status,
    200,
  )
})

test('Blocked recovery does not consume quota or create a pending user', async (t) => {
  const f = await fixture(true)
  t.after(() => f.database.close())
  assert.equal(
    (await f.request('request-password-reset', { email })).status,
    403,
  )
  assert.equal(f.claims(), 0)
  assert.equal(f.database.prepare('SELECT count(*) AS n FROM user').get()!.n, 0)
  assert.equal(f.messages.length, 0)
})

test('Verification failure rolls back password creation and preserves setup token for retry', async (t) => {
  const f = await fixture()
  t.after(() => f.database.close())
  await f.request('request-password-reset', { email })
  const token = new URL(f.messages[0], 'https://example.com').searchParams.get(
    'token',
  )!
  f.database.exec(
    "CREATE TRIGGER fail_verification BEFORE UPDATE OF emailVerified ON user WHEN NEW.emailVerified = 1 BEGIN SELECT RAISE(ABORT, 'simulated write failure'); END",
  )
  assert.equal(
    (await f.request('reset-password', { token, newPassword: password }))
      .status,
    503,
  )
  assert.equal(
    f.database.prepare('SELECT count(*) AS n FROM account').get()!.n,
    0,
  )
  assert.equal(
    f.database.prepare('SELECT count(*) AS n FROM verification').get()!.n,
    1,
  )
  assert.equal(
    f.database.prepare('SELECT emailVerified FROM user').get()!.emailVerified,
    0,
  )
  f.database.exec('DROP TRIGGER fail_verification')
  assert.equal(
    (await f.request('reset-password', { token, newPassword: password }))
      .status,
    200,
  )
  assert.equal(
    (await f.request('sign-in/email', { email, password })).status,
    200,
  )
})

test('Expired-token cleanup during setup does not verify users or block a valid token', async (t) => {
  const f = await fixture()
  t.after(() => f.database.close())
  await f.request('request-password-reset', { email })
  f.database
    .prepare('UPDATE verification SET expiresAt = ?')
    .run(Date.now() - 60000)
  await f.request('request-password-reset', { email })
  const token = new URL(
    f.messages.at(-1)!,
    'https://example.com',
  ).searchParams.get('token')!
  assert.equal(
    f.database.prepare('SELECT emailVerified FROM user').get()!.emailVerified,
    0,
  )
  assert.equal(
    (await f.request('reset-password', { token, newPassword: password }))
      .status,
    200,
  )
})

test('Password write failure also rolls back email verification and token consumption', async (t) => {
  const f = await fixture()
  t.after(() => f.database.close())
  await f.request('request-password-reset', { email })
  const token = new URL(f.messages[0], 'https://example.com').searchParams.get(
    'token',
  )!
  f.database.exec(
    "CREATE TRIGGER fail_password BEFORE INSERT ON account BEGIN SELECT RAISE(ABORT, 'simulated password failure'); END",
  )
  assert.equal(
    (await f.request('reset-password', { token, newPassword: password }))
      .status,
    503,
  )
  assert.equal(
    f.database.prepare('SELECT emailVerified FROM user').get()!.emailVerified,
    0,
  )
  assert.equal(
    f.database.prepare('SELECT count(*) AS n FROM verification').get()!.n,
    1,
  )
  f.database.exec('DROP TRIGGER fail_password')
  assert.equal(
    (await f.request('reset-password', { token, newPassword: password }))
      .status,
    200,
  )
})
