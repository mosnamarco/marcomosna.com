import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  handleInquiry,
  inquiryEmail,
  validateInquiry,
} from '../../src/lib/inquiry.ts'

test('Inquiry email: reject trailing local dots and oversized domain labels before delivery', () => {
  for (const email of ['alice.@example.com', `alice@${'a'.repeat(64)}.com`]) {
    assert.throws(() => validateInquiry({ ...input, email }), /valid email/)
  }
  assert.equal(
    validateInquiry({ ...input, email: `alice@${'a'.repeat(63)}.com` }).email,
    `alice@${'a'.repeat(63)}.com`,
  )
})

const input = {
  email: 'visitor@example.com',
  projectType: 'A website from scratch',
  projectDetails: 'A small business website.',
  token: 'test-token',
}
const request = (body: unknown = input, origin = 'https://example.com') =>
  new Request('https://example.com/api/inquiry', {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
function dependencies() {
  const calls: string[] = []
  return {
    calls,
    origin: 'https://example.com',
    ip: '192.0.2.1',
    secret: 'test-only-secret',
    claim: async () => {
      calls.push('claim')
      return 0
    },
    verify: async () => {
      calls.push('verify')
      return true
    },
    send: async () => {
      calls.push('send')
    },
  }
}
test('Inquiry: require same origin, bounded valid input and verification before email', async () => {
  for (const req of [
    request(input, 'https://evil.example'),
    request({ ...input, email: 'a@example.com,b@example.com' }),
    request({ ...input, projectDetails: '' }),
    request({ ...input, token: '' }),
    request({ ...input, projectType: 'anything' }),
  ]) {
    const deps = dependencies()
    assert.ok((await handleInquiry(req, deps)).status >= 400)
    assert.equal(deps.calls.includes('send'), false)
  }
  const deps = dependencies()
  assert.equal((await handleInquiry(request(), deps)).status, 200)
  assert.deepEqual(deps.calls, ['claim', 'verify', 'claim', 'send'])
})
test('Inquiry: denied quotas, failed verification and provider failures fail closed', async () => {
  const limited = dependencies()
  limited.claim = async () => 120
  const result = await handleInquiry(request(), limited)
  assert.equal(result.status, 429)
  assert.equal(result.headers.get('retry-after'), '120')
  assert.equal(limited.calls.includes('send'), false)
  const invalid = dependencies()
  invalid.verify = async () => false
  assert.equal((await handleInquiry(request(), invalid)).status, 400)
  assert.equal(invalid.calls.includes('send'), false)
  for (const key of ['claim', 'verify', 'send'] as const) {
    const deps = dependencies()
    deps[key] = async () => {
      throw new Error('private-key')
    }
    const response = await handleInquiry(request(), deps)
    assert.equal(response.status, 503)
    assert.doesNotMatch(await response.text(), /private-key/)
  }
})
test('Inquiry email: quote all submitted details and escape markup', () => {
  const email = inquiryEmail({
    ...input,
    projectDetails: '<img src=x onerror=alert(1)>\nSecond line',
  })
  assert.match(email.text, /Thank you for contacting/)
  assert.match(email.text, /> Project type: A website from scratch/)
  assert.match(email.text, /> Email: visitor@example.com/)
  assert.match(email.text, /> Second line/)
  assert.match(email.html, /<blockquote/)
  assert.match(email.html, /&lt;img/)
  assert.doesNotMatch(email.html, /<img/)
})

test('Inquiry: trim custom-domain addresses and normalize/escape content without domain blocklists', async () => {
  const clean = validateInquiry({
    ...input,
    email: '  USER@vouris.com  ',
    projectDetails: '  Hello\r\n\u0000world\t  ',
  })
  assert.equal(clean.email, 'user@vouris.com')
  assert.equal(clean.projectDetails, 'Hello\nworld')
  assert.equal(
    validateInquiry({ ...input, email: 'user@temporary.example' }).email,
    'user@temporary.example',
  )
  assert.throws(() =>
    validateInquiry({
      ...input,
      email: 'user@example.com\r\nBcc: other@example.com',
    }),
  )
  assert.throws(() =>
    validateInquiry({ ...input, projectDetails: 'x'.repeat(4001) }),
  )
  const deps = dependencies()
  assert.equal(
    (
      await handleInquiry(
        request({ ...input, projectDetails: 'x'.repeat(25000) }),
        deps,
      )
    ).status,
    400,
  )
  assert.equal(deps.calls.length, 0)
})
