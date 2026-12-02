import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createLoginEmailSender } from '../../src/lib/verification-email.ts'

const message = {
  email: 'owner@example.com',
  url: 'https://example.com/api/auth/magic-link/verify?token=test-only',
}

test('Login email: send the fifteen-minute link and hide provider errors', async (t) => {
  let fail = false
  t.mock.method(
    globalThis,
    'fetch',
    async (_url: unknown, init: RequestInit) => {
      const payload = JSON.parse(init.body as string)
      assert.equal(payload.to, message.email)
      assert.ok(payload.text.includes(message.url))
      assert.match(payload.text, /15 minutes/)
      return Response.json(
        fail
          ? { name: 'validation_error', message: 'private-provider-details' }
          : { id: 'test-id' },
        { status: fail ? 400 : 200 },
      )
    },
  )
  const send = createLoginEmailSender('test-only-key', 'admin@example.com')
  await send(message)
  fail = true
  await assert.rejects(send(message), {
    message: 'Unable to send the login email. Please try again later.',
  })
  await assert.rejects(
    createLoginEmailSender(undefined, undefined)(message),
    /not configured/,
  )
})

test('Login email: hide network failures and missing delivery IDs', async (t) => {
  const send = createLoginEmailSender('test-only-key', 'admin@example.com')
  const fetch = t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('private-network-details')
  })
  await assert.rejects(send(message), {
    message: 'Unable to send the login email. Please try again later.',
  })
  fetch.mock.mockImplementation(async () => Response.json({}))
  await assert.rejects(send(message), {
    message: 'Unable to send the login email. Please try again later.',
  })
})
