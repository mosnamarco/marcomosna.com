import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createVerificationEmailSender } from '../../src/lib/verification-email.ts'

const message = {
  user: {
    id: '1',
    name: 'Owner',
    email: 'owner@example.com',
    emailVerified: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  url: 'https://example.com/api/auth/verify-email?token=test-only',
  token: 'test-only',
}

test('Verification email: send the plain-text link through Resend and sanitize provider errors', async (t) => {
  let fail = false
  t.mock.method(
    globalThis,
    'fetch',
    async (_url: unknown, init: RequestInit) => {
      const payload = JSON.parse(init.body as string)
      assert.equal(payload.to, message.user.email)
      assert.ok(payload.text.includes(message.url))
      assert.ok(payload.text.includes('30 minutes'))
      return Response.json(
        fail
          ? { name: 'validation_error', message: 'private-provider-details' }
          : { id: 'test-id' },
        { status: fail ? 400 : 200 },
      )
    },
  )
  const send = createVerificationEmailSender(
    'test-only-key',
    'Admin <admin@example.com>',
  )
  await send(message)
  fail = true
  await assert.rejects(send(message), {
    message: 'Unable to send the verification email. Please retry.',
  })
  await assert.rejects(
    createVerificationEmailSender(undefined, undefined)(message),
    /not configured/,
  )
})

test('Verification email: return a safe error for network failures and missing delivery IDs', async (t) => {
  const send = createVerificationEmailSender(
    'test-only-key',
    'admin@example.com',
  )
  const fetch = t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('private-network-details')
  })
  await assert.rejects(send(message), {
    message: 'Unable to send the verification email. Please retry.',
  })
  fetch.mock.mockImplementation(async () => Response.json({}))
  await assert.rejects(send(message), {
    message: 'Unable to send the verification email. Please retry.',
  })
})
