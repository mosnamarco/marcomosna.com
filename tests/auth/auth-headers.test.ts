import assert from 'node:assert/strict'
import { test } from 'node:test'
import { handleAdminAuthRequest } from '../../src/lib/admin-registration.ts'

test('Auth headers protect success, redirects, denials, and failures', async (t) => {
  const errorLog = t.mock.method(console, 'error', () => {})
  for (const [path, method, origin, status] of [
    ['sign-in/email', 'POST', 'http://localhost:5173', 200],
    ['sign-out', 'POST', 'http://localhost:5173', 404],
    ['magic-link/verify', 'GET', '', 403],
    ['magic-link/verify?token=example', 'GET', '', 403],
    ['reset-password', 'POST', 'https://other.example', 403],
    ['sign-in/email', 'POST', 'http://localhost:5173', 500],
    ['sign-in/email', 'POST', 'http://localhost:5173', 503],
  ] as const) {
    const response = await handleAdminAuthRequest(
      new Request(`http://localhost:5173/api/auth/${path}`, {
        method,
        headers: { origin },
      }),
      async () => {
        if (status === 503) throw new Error('private details')
        return new Response(null, { status })
      },
    )
    assert.equal(response.status, status === 500 ? 503 : status)
    if (response.status === 503) {
      assert.deepEqual(await response.json(), {
        message: 'Unable to complete the request. Please try again.',
      })
    }
    assert.equal(response.headers.get('cache-control'), 'no-store')
    assert.equal(response.headers.get('referrer-policy'), 'no-referrer')
    assert.equal(response.headers.get('x-frame-options'), 'DENY')
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff')
    assert.match(
      response.headers.get('content-security-policy') ?? '',
      /frame-ancestors 'none'/,
    )
  }
  assert.deepEqual(
    errorLog.mock.calls.map((call) => call.arguments),
    [
      ['Admin authentication request failed.'],
      ['Admin authentication request failed.'],
    ],
  )
})

test('Dash requests reach the handler without a same-origin header', async () => {
  for (const origin of [undefined, 'https://dash.better-auth.com']) {
    for (const method of ['GET', 'POST']) {
      let called = false
      const response = await handleAdminAuthRequest(
        new Request('https://example.com/api/auth/dash/validate', {
          method,
          headers: origin ? { origin } : {},
        }),
        async () => {
          called = true
          return new Response(null, { status: 401 })
        },
      )
      assert.equal(called, true)
      assert.equal(response.status, 401)
      assert.equal(response.headers.get('cache-control'), 'no-store')
    }
  }
})

test('Non-Dash auth paths still require the same origin', async () => {
  for (const path of [
    'sign-in/email',
    'reset-password',
    'request-password-reset',
    'sign-out',
    'dash-evil/validate',
    'dash',
  ]) {
    for (const origin of [undefined, 'https://other.example']) {
      const response = await handleAdminAuthRequest(
        new Request(`https://example.com/api/auth/${path}`, {
          method: 'POST',
          headers: origin ? { origin } : {},
        }),
        async () => {
          assert.fail('Origin rejection must happen before the handler')
        },
      )
      assert.equal(response.status, 403)
    }
  }
})
