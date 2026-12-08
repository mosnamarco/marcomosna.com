import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { ModuleKind, transpileModule } from 'typescript'
import { getAdminPageState } from '../../src/lib/admin-auth.ts'
import { securityHeaders } from '../../src/lib/security-headers.ts'
import * as templates from '../../src/lib/inquiry-template.ts'
import * as storage from '../../src/lib/inquiry-template-store.ts'
import { MAX_IMAGE_BYTES } from '../../src/lib/media.ts'
import { logServerError } from '../../src/lib/server-logger.server.ts'
import type * as Service from '../../src/lib/inquiry-template-service.server.ts'

function harness(failure = '') {
  const state = {
    user: { email: 'owner@example.com', emailVerified: true } as any,
    origin: 'https://example.com',
    reads: 0,
    writes: 0,
    disconnects: 0,
    fail: false,
    size: 1,
  }
  const bucket = {
    get: async (key: string) => {
      state.reads++
      if (state.fail) throw new Error('private-storage-details')
      return key.startsWith('settings/')
        ? null
        : { body: new Response('x').body!, size: state.size, httpEtag: '"x"' }
    },
    put: async () => {
      state.writes++
      return { etag: 'saved' }
    },
  }
  const imports: Record<string, unknown> = {
    './server-logger.server': { logServerError },
    'cloudflare:workers': {
      env: { HYPERDRIVE: { connectionString: 'fake' }, MEDIA_BUCKET: bucket },
    },
    '@tanstack/react-start/server': {
      getRequestHeaders: () => new Headers({ origin: state.origin }),
      getRequestUrl: () => new URL('https://example.com/admin'),
      setResponseHeaders: () => {},
    },
    '../prisma/db': {
      createDb: () => {
        if (failure === 'init')
          throw new Error('private initialization details')
        return {
          emailTemplate: {
            findUnique: async () => {
              state.reads++
              if (state.fail) throw new Error('private-storage-details')
              return null
            },
            create: async ({ data }: any) => {
              state.writes++
              return data
            },
          },
          $disconnect: async () => {
            state.disconnects++
            if (failure === 'cleanup')
              throw new Error('private cleanup details')
          },
        }
      },
    },
    './auth': {
      createAuth: () => ({
        api: {
          getSession: async () => (state.user ? { user: state.user } : null),
        },
      }),
    },
    './admin-auth': { getAdminPageState },
    './security-headers': { securityHeaders },
    './inquiry-template-store': storage,
    './inquiry-template': templates,
    './media': { MAX_IMAGE_BYTES },
  }
  const exports = {} as typeof Service
  runInNewContext(
    transpileModule(
      readFileSync(
        new URL(
          '../../src/lib/inquiry-template-service.server.ts',
          import.meta.url,
        ),
        'utf8',
      ),
      { compilerOptions: { module: ModuleKind.CommonJS } },
    ).outputText,
    {
      exports,
      Headers,
      Error,
      process: { env: { ALLOWED_EMAIL_LOGIN: 'owner@example.com' } },
      require: (name: string) => {
        assert.ok(name in imports, name)
        return imports[name]
      },
    },
  )
  return { state, manage: exports.manageInquiryTemplate }
}

test('Email management: initialization and cleanup cannot leak or override results', async () => {
  for (const failure of ['init', 'cleanup']) {
    const { manage } = harness(failure)
    for (const input of [
      undefined,
      { input: templates.defaultEmailTemplate },
    ]) {
      const result = await manage(input)
      assert.equal(result.ok, failure === 'cleanup')
      assert.doesNotMatch(JSON.stringify(result), /private/)
    }
  }
})

test('Email management: authorization protects both loading and saving; origin protects writes', async () => {
  const { state, manage } = harness()
  for (const user of [
    null,
    { email: 'other@example.com', emailVerified: true },
    { email: 'owner@example.com', emailVerified: false },
  ]) {
    state.user = user
    assert.equal((await manage()).ok, false)
    assert.equal(
      (await manage({ input: templates.defaultEmailTemplate })).ok,
      false,
    )
  }
  assert.equal(state.reads, 0)
  assert.equal(state.writes, 0)
  assert.equal(state.disconnects, 6)
  state.user = { email: 'owner@example.com', emailVerified: true }
  state.origin = 'https://evil.example'
  assert.equal(
    (await manage({ input: templates.defaultEmailTemplate })).ok,
    false,
  )
  assert.equal(state.disconnects, 6)
})

test('Email management: validates images, saves sanitized HTML, and hides storage errors', async () => {
  const { state, manage } = harness()
  assert.equal((await manage()).ok, true)
  const input = {
    ...templates.defaultEmailTemplate,
    html: '<p onclick="bad()">Hello</p><script>bad()</script>',
  }
  const result = await manage({ input })
  assert.equal(result.ok, true)
  assert.equal(result.template.html, '<p>Hello</p>')
  state.size = MAX_IMAGE_BYTES + 1
  const invalid = await manage({
    input: {
      ...input,
      attachments: [
        {
          src: '/media/00000000-0000-4000-8000-000000000000.png',
          name: 'a.png',
        },
      ],
    },
  })
  assert.equal(invalid.ok, false)
  assert.equal(state.writes, 1)
  state.fail = true
  const failed = await manage()
  assert.equal(failed.ok, false)
  assert.doesNotMatch(JSON.stringify(failed), /private-storage-details/)
})
