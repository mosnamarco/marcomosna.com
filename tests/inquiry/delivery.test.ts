import assert from 'node:assert/strict'
import { test } from 'node:test'
import { defaultEmailTemplate } from '../../src/lib/inquiry-template.ts'
import { ownerInquiryEmail } from '../../src/lib/inquiry.ts'
import {
  createInquirySender,
  verifyInquiryToken,
} from '../../src/lib/inquiry-delivery.ts'

test('Resend: missing, null, empty and whitespace notification recipients send neither email', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('Unexpected provider access')
  })
  for (const recipient of [undefined, null, '', '  \n\t']) {
    await assert.rejects(
      createInquirySender(
        'fake-key',
        'hello@example.com',
        recipient,
      )(
        {
          email: 'visitor@example.com',
          projectType: 'A website from scratch',
          projectDetails: 'Hello',
          token: 'proof',
        },
        'test-key',
      ),
      /not configured/,
    )
  }
  assert.equal(fetchMock.mock.callCount(), 0)
})

test('Owner notification: Manila date, selected type and full details without confirmation copy', () => {
  const input = {
    projectType: 'A website from scratch',
    projectDetails: 'First line\nSecond line <script> & "quoted"',
  }
  const message = ownerInquiryEmail(input, new Date('2026-12-07T16:00:00Z'))
  assert.equal(message.subject, 'Inquiry - A website from scratch - 2026-12-08')
  assert.equal(
    message.text,
    `Project type: ${input.projectType}\n\nProject details:\n${input.projectDetails}`,
  )
  assert.match(
    message.html,
    /First line\nSecond line &lt;script&gt; &amp; &quot;quoted&quot;/,
  )
  assert.doesNotMatch(message.html, /<script>|If you did not|New activity/)
  assert.equal(
    ownerInquiryEmail(input, new Date('2026-12-07T15:59:59Z')).subject,
    'Inquiry - A website from scratch - 2026-12-07',
  )
})

test('Resend: either recipient failing or returning no delivery ID prevents success', async (t) => {
  const input = {
    email: 'visitor@example.com',
    projectType: 'A website from scratch',
    projectDetails: 'Project details',
    token: 'proof',
  }
  for (const recipient of [input.email, 'owner@example.com']) {
    for (const failure of ['network', 'provider', 'missing-id']) {
      const attempted: string[] = []
      const mock = t.mock.method(
        globalThis,
        'fetch',
        async (_url: unknown, options: RequestInit) => {
          const body = JSON.parse(options.body as string)
          attempted.push(body.to)
          if (body.to !== recipient) return Response.json({ id: 'accepted' })
          if (failure === 'network')
            throw new Error('private provider diagnostic')
          if (failure === 'missing-id') return Response.json({})
          return Response.json(
            {
              message: 'private provider diagnostic',
              name: 'validation_error',
            },
            { status: 400 },
          )
        },
      )
      try {
        await assert.rejects(
          createInquirySender(
            'fake-key',
            'hello@example.com',
            'owner@example.com',
          )(input, 'stable-key'),
          { message: 'Inquiry emails could not be sent' },
        )
        assert.deepEqual(attempted.sort(), ['owner@example.com', input.email])
      } finally {
        mock.mock.restore()
      }
    }
  }
})

test('Login Turnstile: reject inquiry proofs and accept only fresh login proofs for this hostname', async () => {
  for (const [action, expected] of [
    ['contact-inquiry', false],
    ['admin-login', true],
  ] as const) {
    assert.equal(
      await verifyInquiryToken(
        'secret',
        'proof',
        '',
        'example.com',
        async () =>
          Response.json({
            success: true,
            hostname: 'example.com',
            action,
            challenge_ts: new Date().toISOString(),
          }),
        'admin-login',
      ),
      expected,
    )
  }
})

test('Turnstile: require successful, fresh tokens for the configured hostname and action', async () => {
  const result = {
    success: true,
    hostname: 'example.com',
    action: 'contact-inquiry',
    challenge_ts: new Date().toISOString(),
  }
  for (const [change, expected] of [
    [{}, true],
    [{ success: false }, false],
    [{ hostname: 'evil.example' }, false],
    [{ action: 'login' }, false],
    [{ challenge_ts: new Date(Date.now() - 301000).toISOString() }, false],
    [{ challenge_ts: 'invalid' }, false],
  ] as const) {
    const fetcher: typeof fetch = async (_url, options) => {
      const body = JSON.parse(options!.body as string)
      assert.equal(body.response, 'token')
      assert.equal(body.remoteip, '192.0.2.1')
      return Response.json({ ...result, ...change })
    }
    assert.equal(
      await verifyInquiryToken(
        'secret',
        'token',
        '192.0.2.1',
        'example.com',
        fetcher,
      ),
      expected,
    )
  }
  await assert.rejects(
    verifyInquiryToken(
      'secret',
      'token',
      'ip',
      'example.com',
      async () => new Response('', { status: 503 }),
    ),
  )
})

test('Resend: saved template and actual image attachment bytes are sent', async (t) => {
  const src = '/media/00000000-0000-4000-8000-000000000000.png'
  const template = {
    ...defaultEmailTemplate,
    subject: 'Custom subject',
    html: '<h2>Custom body</h2>',
    attachments: [{ src, name: 'example.png' }],
  }
  let sent = 0
  t.mock.method(
    globalThis,
    'fetch',
    async (_url: unknown, options: RequestInit) => {
      sent++
      const body = JSON.parse(options.body as string)
      if (body.to === 'person@example.com') {
        assert.equal(body.subject, 'Custom subject')
        assert.match(body.html, /Custom body/)
        assert.equal(body.attachments[0].filename, 'example.png')
        assert.equal(body.attachments[0].content, 'AQID')
      } else {
        assert.equal(body.to, 'owner@example.com')
        assert.match(body.subject, /^Inquiry - Website - \d{4}-\d{2}-\d{2}$/)
        assert.doesNotMatch(body.html, /Custom body/)
        assert.equal(body.attachments, undefined)
      }
      return Response.json({ id: 'ok' })
    },
  )
  let missing = false
  const bucket = {
    get: async (key: string) =>
      key.startsWith('settings/')
        ? {
            body: new Response(JSON.stringify(template)).body!,
            size: JSON.stringify(template).length,
            httpEtag: '"revision"',
          }
        : missing
          ? null
          : {
              body: new Response(new Uint8Array([1, 2, 3])).body!,
              size: 3,
              httpEtag: '"image"',
            },
    put: async () => null,
  }
  const send = createInquirySender(
    'fake-key',
    'hello@example.com',
    'owner@example.com',
    {
      bucket,
      loadTemplate: async () => template,
      origin: 'https://example.com',
    },
  )
  const input = {
    email: 'person@example.com',
    projectType: 'Website',
    projectDetails: 'Hello',
    token: 'token',
  }
  await send(input, 'test')
  missing = true
  await assert.rejects(send(input, 'test2'), /attachment/i)
  assert.equal(sent, 2)
})

test('Resend: separate visitor and owner messages, escaped details, stable distinct keys and partial failures', async (t) => {
  let fail = false
  const recipients: string[] = []
  t.mock.method(
    globalThis,
    'fetch',
    async (_url: unknown, options: RequestInit) => {
      const body = JSON.parse(options.body as string)
      recipients.push(body.to)
      const owner = body.to === 'owner@example.com'
      assert.ok(owner || body.to === 'person@vouris.com')
      assert.equal(body.from, 'hello@example.com')
      assert.equal(body.cc, undefined)
      assert.equal(body.bcc, undefined)
      assert.equal(body.reply_to, owner ? 'person@vouris.com' : undefined)
      assert.equal(
        new Headers(options.headers).get('Idempotency-Key'),
        owner ? 'inquiry-test-owner' : 'inquiry-test',
      )
      if (!owner) assert.match(body.html, /<blockquote/)
      assert.doesNotMatch(body.html, /<script>/)
      if (owner) {
        assert.doesNotMatch(
          body.text,
          /person@vouris.com|New activity|If you did not/,
        )
        assert.match(body.text, /^Project type: A website from scratch/)
      } else assert.match(body.text, /person@vouris.com/)
      assert.match(body.text, /A website from scratch/)
      assert.match(body.text, /<script>bad<\/script>/)
      return Response.json(
        fail && owner
          ? { message: 'provider-secret', name: 'validation_error' }
          : { id: 'test-id' },
        { status: fail && owner ? 400 : 200 },
      )
    },
  )
  const send = createInquirySender(
    'fake-test-key',
    'hello@example.com',
    'owner@example.com',
  )
  const input = {
    email: 'person@vouris.com',
    projectType: 'A website from scratch',
    projectDetails: '<script>bad</script>',
    token: 'token',
  }
  await send(input, 'inquiry-test')
  assert.deepEqual(recipients.sort(), [
    'owner@example.com',
    'person@vouris.com',
  ])
  fail = true
  await assert.rejects(
    send(input, 'inquiry-test'),
    /Inquiry emails could not be sent/,
  )
})
