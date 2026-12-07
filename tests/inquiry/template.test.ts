import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as templateHelpers from '../../src/lib/inquiry-template.ts'
import * as inquiryHelpers from '../../src/lib/inquiry.ts'
import {
  defaultEmailTemplate,
  validateEmailTemplate,
  renderInquiryTemplate,
} from '../../src/lib/inquiry-template.ts'
import {
  readEmailTemplate,
  writeEmailTemplate,
} from '../../src/lib/inquiry-template-store.ts'

const path = '/media/00000000-0000-4000-8000-000000000000.png'
test('Email template: plain text retains link destinations and image descriptions', () => {
  const result = renderInquiryTemplate(
    {
      ...defaultEmailTemplate,
      html: '<p><a href="https://example.com/book?a=1&amp;b=2">Book a call</a></p>',
      inlineImages: [{ src: path, alt: 'Logo & example' }],
    },
    {
      email: 'visitor@example.com',
      projectType: 'Website',
      projectDetails: 'Hello',
    },
    'https://example.com',
  )
  assert.match(result.text, /Book a call/)
  assert.match(result.text, /https:\/\/example.com\/book\?a=1&b=2/)
  assert.match(result.text, /Logo & example/)
})
test('Email template: retain formatting but remove active HTML and unsafe URLs', () => {
  const result = validateEmailTemplate({
    ...defaultEmailTemplate,
    html: '<h2>Hello</h2><p style="color:red" onclick="bad()"><strong>Welcome</strong></p><script>bad()</script><a href="javascript:bad()">bad</a><img src="https://example.com/a.png" onerror="bad()">',
  })
  assert.match(result.html, /<h2>Hello<\/h2>/)
  assert.match(result.html, /<strong>Welcome<\/strong>/)
  assert.match(result.html, /color:red/)
  assert.doesNotMatch(result.html, /script|onclick|onerror|javascript/)
})
test('Email template: reject invalid subjects, attachments and oversized bodies', () => {
  for (const change of [
    { subject: 'a\r\nBcc: x' },
    { subject: '' },
    { revision: 'invalid-database-revision' },
    { html: 'x'.repeat(100001) },
    { attachments: [{ src: 'https://evil.test/x', name: 'x.png' }] },
    { attachments: Array(6).fill({ src: path, name: 'x.png' }) },
  ]) {
    assert.throws(() =>
      validateEmailTemplate({ ...defaultEmailTemplate, ...change }),
    )
  }
})
test('Email template: render editable content, absolute images and escaped inquiry with plain text', () => {
  const result = renderInquiryTemplate(
    {
      ...defaultEmailTemplate,
      subject: 'Thanks!',
      html: `<h2>Welcome</h2><img src="${path}" alt="Example">`,
    },
    {
      email: 'test@example.com',
      projectType: 'Website',
      projectDetails: '<img src=x onerror=bad()>',
    },
    'https://example.com',
  )
  assert.equal(result.subject, 'Thanks!')
  assert.match(result.html, /https:\/\/example.com\/media\//)
  assert.match(result.html, /&lt;img/)
  assert.match(result.text, /Welcome/)
  assert.match(result.text, /test@example.com/)
})
test('Email template database: defaults, persistent fields, and atomic stale-write protection', async () => {
  let stored: any = null
  const database = {
    emailTemplate: {
      findUnique: async () => stored,
      create: async ({ data }: any) => {
        if (stored) throw { code: 'P2002' }
        stored = structuredClone(data)
        return stored
      },
      updateMany: async ({ where, data }: any) => {
        if (!stored || stored.revision !== where.revision) return { count: 0 }
        stored = { ...stored, ...structuredClone(data) }
        return { count: 1 }
      },
    },
  } as any
  assert.equal((await readEmailTemplate(database)).revision, '')
  const first = await writeEmailTemplate(database, {
    ...defaultEmailTemplate,
    attachments: [{ src: path, name: 'sample.png' }],
    inlineImages: [{ src: path, alt: 'Sample' }],
  })
  assert.ok(first.revision)
  assert.equal(stored.key, 'inquiry-confirmation')
  assert.equal((await readEmailTemplate(database)).revision, first.revision)
  assert.deepEqual(
    (await readEmailTemplate(database)).attachments,
    first.attachments,
  )
  await assert.rejects(
    writeEmailTemplate(database, defaultEmailTemplate),
    /another tab/,
  )
  const second = await writeEmailTemplate(database, {
    ...first,
    subject: 'Updated',
  })
  assert.equal(second.subject, 'Updated')
  assert.notEqual(first.revision, second.revision)
  await assert.rejects(writeEmailTemplate(database, first), /another tab/)
  assert.equal(stored.subject, 'Updated')
})

test('Email template database: legacy R2 content is available for import, missing migration is actionable', async () => {
  const legacy = {
    ...defaultEmailTemplate,
    subject: 'Legacy subject',
    revision: 'old-etag',
  }
  const bucket = {
    get: async () => ({
      body: new Response(JSON.stringify(legacy)).body!,
      size: JSON.stringify(legacy).length,
      httpEtag: '"old-etag"',
    }),
    put: async () => {
      throw new Error('No legacy writes')
    },
  }
  let missing = false
  const database = {
    emailTemplate: {
      findUnique: async () => {
        if (missing) throw { code: 'P2021' }
        return null
      },
      create: async () => {
        throw { code: 'P2021' }
      },
    },
  } as any
  const loaded = await readEmailTemplate(database, bucket)
  assert.equal(loaded.subject, 'Legacy subject')
  assert.equal(loaded.revision, '')
  missing = true
  assert.equal(
    (await readEmailTemplate(database, bucket)).subject,
    'Legacy subject',
  )
  await assert.rejects(writeEmailTemplate(database, loaded), /migration/)
  database.emailTemplate.findUnique = async () => {
    throw new Error('database offline')
  }
  await assert.rejects(readEmailTemplate(database, bucket), /database offline/)
})

test('Email shared rendering: incomplete preview images and inquiry details are escaped without a template subject', () => {
  assert.equal(typeof templateHelpers.renderEmailImages, 'function')
  const images = templateHelpers.renderEmailImages([
    { src: 'blob:preview', alt: 'A "quote" & <tag>' },
  ])
  assert.equal(
    images,
    '<p><img src="blob:preview" alt="A &quot;quote&quot; &amp; &lt;tag&gt;" style="max-width:100%;height:auto"></p>',
  )
  assert.equal(
    templateHelpers.renderEmailImages(
      [{ src: '/media/00000000-0000-4000-8000-000000000000.png', alt: '' }],
      'https://example.com',
    ),
    '<p><img src="https://example.com/media/00000000-0000-4000-8000-000000000000.png" alt="" style="max-width:100%;height:auto"></p>',
  )
  const details = inquiryHelpers.inquiryDetails({
    email: 'visitor@example.com',
    projectType: 'Website',
    projectDetails: '<hello>',
  })
  assert.match(details.html, /^<blockquote/)
  assert.match(details.html, /&lt;hello&gt;/)
  assert.match(
    details.text,
    /^> Project type: Website\n> Email: visitor@example.com/,
  )
  assert.match(details.text, /If you did not submit/)
})
