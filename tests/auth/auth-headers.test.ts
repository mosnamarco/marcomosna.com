import assert from 'node:assert/strict'
import { test } from 'node:test'
import { handleAdminAuthRequest } from '../../src/lib/admin-registration.ts'

test('Auth headers protect success, redirects, denials, and failures', async () => {
  for (const [path, method, origin, status] of [
    ['sign-in/magic-link', 'POST', 'http://localhost:5173', 200],
    ['sign-out', 'POST', 'http://localhost:5173', 404],
    ['magic-link/verify', 'GET', '', 303],
    ['magic-link/verify?token=example', 'GET', '', 303],
    ['magic-link/verify?token=example', 'POST', 'https://other.example', 403],
    ['sign-in/magic-link', 'POST', 'http://localhost:5173', 500],
    ['sign-in/magic-link', 'POST', 'http://localhost:5173', 503],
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
    assert.equal(response.headers.get('cache-control'), 'no-store')
    assert.equal(response.headers.get('referrer-policy'), 'no-referrer')
    assert.equal(response.headers.get('x-frame-options'), 'DENY')
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff')
    assert.match(
      response.headers.get('content-security-policy') ?? '',
      /frame-ancestors 'none'/,
    )
  }
})
