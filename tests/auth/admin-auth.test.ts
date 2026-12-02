import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import { betterAuth } from 'better-auth'
import { getMigrations } from 'better-auth/db/migration'
import {
  createAdminAuthHooks,
  getAdminPageState,
  isAllowedAdminEmail,
} from '../../src/lib/admin-auth.ts'

const allowed = 'owner@example.com'

test('Authorization: allow setup only before the first user and require an allowed session afterward', () => {
  assert.equal(getAdminPageState(0, undefined, allowed), 'setup')
  for (const count of [1, 2]) {
    assert.equal(getAdminPageState(count, undefined, allowed), 'denied')
    assert.equal(
      getAdminPageState(count, 'other@example.com', allowed),
      'denied',
    )
    assert.equal(getAdminPageState(count, allowed, undefined), 'denied')
    assert.equal(
      getAdminPageState(count, ' Owner@Example.com ', allowed, true),
      'admin',
    )
  }
})

test('Authorization: deny unverified sessions and show verification for pending accounts', async () => {
  assert.equal(getAdminPageState(1, allowed, allowed, false), 'denied')
  assert.equal(getAdminPageState(1, undefined, allowed, false, true), 'verify')
  const unverified = context()
  unverified!.context.internalAdapter.findUserById = async () => ({
    ...user,
    emailVerified: false,
  })
  assert.equal(await hooks.session.create.before(session, unverified), false)
})
const hooks = createAdminAuthHooks(allowed)
type Context = Parameters<typeof hooks.user.create.before>[1]
const user = {
  id: 'owner',
  email: allowed,
  name: 'Owner',
  emailVerified: true,
  createdAt: new Date(),
  updatedAt: new Date(),
}
const session = {
  id: 'session',
  userId: user.id,
  token: 'test-token',
  expiresAt: new Date(Date.now() + 60000),
  createdAt: new Date(),
  updatedAt: new Date(),
}
function context(count = 0, email: string | null = allowed): Context {
  const fixture = {
    context: {
      internalAdapter: {
        countTotalUsers: async () => count,
        findUserById: async (id: string) => {
          assert.equal(id, user.id)
          return email === null ? null : { ...user, email }
        },
      },
    },
  }
  return fixture as Context
}

test('Admin allowlist: normalize valid emails and reject missing or invalid configuration', () => {
  assert.equal(
    isAllowedAdminEmail(' Owner@Example.com ', ' OWNER@example.com '),
    true,
  )
  for (const email of [
    undefined,
    '',
    'other@example.com',
    'owner+tag@example.com',
    'owner@example.com.evil',
    'owner @example.com',
    'owner@example.com\nextra',
  ]) {
    assert.equal(isAllowedAdminEmail(email, allowed), false)
  }
  for (const config of [undefined, '', ' ', 'invalid', 'a@@example.com']) {
    assert.equal(isAllowedAdminEmail(config, config), false)
  }
})

test('Admin registration: allow only the first approved user and normalize their email', async () => {
  assert.deepEqual(
    await hooks.user.create.before(
      { ...user, email: ' Owner@Example.com ' },
      context(),
    ),
    { data: { ...user, email: allowed } },
  )
  assert.equal(await hooks.user.create.before(user, context(1)), false)
  assert.equal(
    await hooks.user.create.before(
      { ...user, email: 'other@example.com' },
      context(),
    ),
    false,
  )
  assert.equal(await hooks.user.create.before(user, null), false)
  assert.equal(
    await createAdminAuthHooks(undefined).user.create.before(user, context()),
    false,
  )
})

test('Session creation: require a verified, allowed user loaded from the database', async () => {
  assert.notEqual(await hooks.session.create.before(session, context()), false)
  assert.equal(
    await hooks.session.create.before(session, context(1, 'other@example.com')),
    false,
  )
  assert.equal(
    await hooks.session.create.before(session, context(1, null)),
    false,
  )
  assert.equal(await hooks.session.create.before(session, null), false)
  assert.equal(
    await createAdminAuthHooks(undefined).session.create.before(
      session,
      context(),
    ),
    false,
  )
})

test('Account updates: reject email changes outside the admin allowlist', async () => {
  assert.equal(
    await hooks.user.update.before({ email: 'other@example.com' }),
    false,
  )
  assert.deepEqual(
    await hooks.user.update.before({ email: ' Owner@Example.com ' }),
    { data: { email: allowed } },
  )
  assert.notEqual(await hooks.user.update.before({ name: 'New name' }), false)
})

test('Auth database failures: reject user and session creation', async () => {
  const failing = {
    context: {
      internalAdapter: {
        countTotalUsers: async () => {
          throw new Error('unavailable')
        },
        findUserById: async () => {
          throw new Error('unavailable')
        },
      },
    },
  } as unknown as Context
  await assert.rejects(hooks.user.create.before(user, failing), /unavailable/)
  await assert.rejects(
    hooks.session.create.before(session, failing),
    /unavailable/,
  )
})

test('Admin registration: reject unauthorized emails and prevent concurrent duplicate accounts', async (t) => {
  const database = new DatabaseSync(':memory:')
  t.after(() => database.close())
  const options = {
    database,
    baseURL: 'http://localhost:5173',
    secret: 'test-only-secret-for-isolated-admin-auth-tests',
    emailAndPassword: { enabled: true, autoSignIn: false },
    databaseHooks: createAdminAuthHooks(allowed),
    logger: { disabled: true },
  }
  await (await getMigrations(options)).runMigrations()
  const auth = betterAuth(options)
  const signup = (email: string) =>
    auth.api.signUpEmail({
      body: { email, password: 'test-only-password-123', name: 'Owner' },
    })
  await assert.rejects(signup('other@example.com'))
  const results = await Promise.allSettled([signup(allowed), signup(allowed)])
  assert.ok(results.some((result) => result.status === 'fulfilled'))
  assert.equal(await (await auth.$context).internalAdapter.countTotalUsers(), 1)
  assert.equal(
    database.prepare('SELECT count(*) AS count FROM account').get()!.count,
    1,
  )
  database.prepare('UPDATE "user" SET "emailVerified" = 1').run()

  // A changed allowlist must not permit another registration while any user exists.
  const changed = betterAuth({
    ...options,
    databaseHooks: createAdminAuthHooks('new@example.com'),
  })
  await assert.rejects(
    changed.api.signUpEmail({
      body: {
        email: 'new@example.com',
        password: 'test-only-password-123',
        name: 'New owner',
      },
    }),
  )
  await assert.rejects(
    changed.api.signInEmail({
      body: { email: allowed, password: 'test-only-password-123' },
    }),
  )
  const signedIn = await auth.api.signInEmail({
    body: { email: allowed, password: 'test-only-password-123' },
  })
  assert.ok(signedIn.token)
})
