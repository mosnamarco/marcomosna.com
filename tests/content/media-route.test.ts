import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import { ModuleKind, transpileModule } from 'typescript'
import { getAdminPageState } from '../../src/lib/admin-auth.ts'
import { handleImageUpload } from '../../src/lib/media-handler.ts'
import { png } from './image-fixtures.ts'

test('Media route: recheck verified allowlisted sessions before writes and disconnect on every attempt', async () => {
  const { outputText } = transpileModule(
    readFileSync(
      new URL('../../src/routes/api.media.ts', import.meta.url),
      'utf8',
    ),
    { compilerOptions: { module: ModuleKind.CommonJS } },
  )
  let session: unknown = null
  let writes = 0
  let disconnected = 0
  const imports: Record<string, unknown> = {
    '@tanstack/react-router': {
      createFileRoute: () => (options: unknown) => options,
    },
    'cloudflare:workers': {
      env: {
        HYPERDRIVE: { connectionString: 'test-only' },
        MEDIA_BUCKET: {
          put: async () => {
            writes++
          },
        },
      },
    },
    '../lib/auth': {
      createAuth: () => ({
        api: {
          getSession: async ({
            query,
          }: {
            query: { disableCookieCache: boolean; disableRefresh: boolean }
          }) => {
            assert.equal(query.disableCookieCache, true)
            assert.equal(query.disableRefresh, true)
            return session
          },
        },
      }),
    },
    '../prisma/db': {
      createDb: () => ({
        $disconnect: async () => {
          disconnected++
        },
      }),
    },
    '../lib/admin-auth': { getAdminPageState },
    '../lib/media-handler': { handleImageUpload },
  }
  const moduleExports: {
    Route?: {
      server: {
        handlers: { POST: (input: { request: Request }) => Promise<Response> }
      }
    }
  } = {}
  runInNewContext(outputText, {
    exports: moduleExports,
    process: { env: { ALLOWED_EMAIL_LOGIN: 'owner@example.com' } },
    require: (name: string) => {
      assert.ok(name in imports, `Unexpected dependency: ${name}`)
      return imports[name]
    },
  })
  for (const candidate of [
    null,
    { user: { email: 'owner@example.com', emailVerified: false } },
    { user: { email: 'other@example.com', emailVerified: true } },
    { user: { email: 'owner@example.com', emailVerified: true } },
  ]) {
    session = candidate
    const response = await moduleExports.Route!.server.handlers.POST({
      request: new Request('https://example.com/api/media', {
        method: 'POST',
        headers: { origin: 'https://example.com', 'Content-Type': 'image/png' },
        body: new Uint8Array(png),
      }),
    })
    assert.equal(
      response.status,
      candidate?.user.emailVerified &&
        candidate.user.email === 'owner@example.com'
        ? 201
        : 401,
    )
  }
  assert.equal(writes, 1)
  assert.equal(disconnected, 4)
})
