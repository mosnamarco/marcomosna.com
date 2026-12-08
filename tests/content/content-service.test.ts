import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import { ModuleKind, transpileModule } from 'typescript'
import { defaultContent } from '../../src/data/default-content.ts'
import { getAdminPageState } from '../../src/lib/admin-auth.ts'
import {
  discardExternalImages,
  validateContent,
} from '../../src/lib/content.ts'
import { securityHeaders } from '../../src/lib/security-headers.ts'
import { logServerError } from '../../src/lib/server-logger.server.ts'
import type { PrismaClient } from '../../src/prisma/generated/client.ts'
import type * as ContentStore from '../../src/lib/content-store.server.ts'
import type * as ContentService from '../../src/lib/content-service.server.ts'

function loadModule<T>(file: string, imports: Record<string, unknown>): T {
  const source = readFileSync(
    new URL(`../../src/lib/${file}.ts`, import.meta.url),
    'utf8',
  )
  const { outputText } = transpileModule(source, {
    compilerOptions: { module: ModuleKind.CommonJS },
  })
  const exports = {}
  runInNewContext(outputText, {
    exports,
    Headers,
    URL,
    Error,
    process: { env: { ALLOWED_EMAIL_LOGIN: 'owner@example.com' } },
    require: (name: string) => {
      assert.ok(name in imports, `Unexpected dependency: ${name}`)
      return imports[name]
    },
  })
  return exports as T
}

const store = loadModule<typeof ContentStore>('content-store.server', {
  '../data/default-content': { defaultContent },
  './content': { discardExternalImages, validateContent },
})

function databaseHarness() {
  let settings: {
    id: number
    imageUrl: string
    imageAlt: string
    caption: string
    revision: number
  } | null = null
  let projects: any[] = []
  let writes = 0
  let disconnected = 0
  let failInsert = false
  const tx = {
    siteSettings: {
      findUnique: async () => settings,
      create: async ({ data }: any) => {
        if (settings) throw { code: 'P2002' }
        settings = structuredClone(data)
        writes++
      },
      updateMany: async ({ where, data }: any) => {
        if (!settings || settings.revision !== where.revision)
          return { count: 0 }
        settings = {
          ...settings,
          ...data,
          revision: settings.revision + data.revision.increment,
        }
        writes++
        return { count: 1 }
      },
    },
    project: {
      findMany: async () =>
        [...projects].sort((a, b) => a.position - b.position),
      deleteMany: async () => {
        projects = []
        writes++
      },
      createMany: async ({ data }: any) => {
        if (failInsert) throw new Error('Private database details')
        projects = structuredClone(data)
        writes++
      },
    },
  }
  const database = {
    $transaction: async (run: (transaction: typeof tx) => Promise<unknown>) => {
      const before = structuredClone({ settings, projects })
      try {
        return await run(tx)
      } catch (error) {
        settings = before.settings
        projects = before.projects
        throw error
      }
    },
    $disconnect: async () => {
      disconnected++
    },
  } as unknown as PrismaClient
  return {
    database,
    writes: () => writes,
    disconnected: () => disconnected,
    failInsert: () => {
      failInsert = true
    },
  }
}

test('Content store: initial defaults, saved order, and intentional empty lists round-trip', async () => {
  const harness = databaseHarness()
  assert.equal((await store.readContent(harness.database)).projects.length, 6)
  const edited = structuredClone(defaultContent)
  edited.projects.reverse()
  edited.header.caption = 'Updated portrait'
  const saved = await store.writeContent(harness.database, edited)
  assert.equal(saved.revision, 1)
  const loaded = await store.readContent(harness.database)
  assert.equal(loaded.header.caption, 'Updated portrait')
  assert.equal(loaded.projects[0].title, 'Poptastic — Internal operations')
  await store.writeContent(harness.database, { ...loaded, projects: [] })
  assert.equal((await store.readContent(harness.database)).projects.length, 0)
})

test('Content store: stale revisions and concurrent initialization do not replace content', async () => {
  const harness = databaseHarness()
  const first = await store.writeContent(harness.database, defaultContent)
  await assert.rejects(
    store.writeContent(harness.database, defaultContent),
    store.ContentConflict,
  )
  await store.writeContent(harness.database, {
    ...first,
    header: { ...first.header, caption: 'Newest' },
  })
  const writes = harness.writes()
  await assert.rejects(
    store.writeContent(harness.database, first),
    store.ContentConflict,
  )
  assert.equal(harness.writes(), writes)
  assert.equal(
    (await store.readContent(harness.database)).header.caption,
    'Newest',
  )
})

test('Content store: failed project insertion rolls back header, revision, and project replacement', async () => {
  const harness = databaseHarness()
  const first = await store.writeContent(harness.database, defaultContent)
  harness.failInsert()
  await assert.rejects(
    store.writeContent(harness.database, {
      ...first,
      header: { ...first.header, caption: 'Must not persist' },
    }),
  )
  const loaded = await store.readContent(harness.database)
  assert.equal(loaded.revision, 1)
  assert.equal(loaded.header.caption, defaultContent.header.caption)
  assert.equal(loaded.projects.length, 6)
})

function serviceHarness(
  session: unknown,
  origin = 'https://example.com',
  failure = '',
) {
  const harness = databaseHarness()
  if (failure === 'cleanup')
    harness.database.$disconnect = async () => {
      throw new Error('private cleanup details')
    }
  let sessionCalls = 0
  const service = loadModule<typeof ContentService>('content-service.server', {
    './server-logger.server': { logServerError },
    'cloudflare:workers': {
      env: { HYPERDRIVE: { connectionString: 'test-only' } },
    },
    '@tanstack/react-start/server': {
      getRequestHeaders: () => new Headers({ origin }),
      getRequestUrl: () => new URL('https://example.com/_server/save'),
      setResponseHeaders: (headers: Headers) =>
        assert.equal(headers.get('cache-control'), 'private, no-store'),
      setResponseStatus: (status: number) => assert.equal(status, 503),
    },
    '../prisma/db': {
      createDb: () => {
        if (failure === 'init')
          throw new Error('private initialization details')
        return harness.database
      },
    },
    './auth': {
      createAuth: () => ({
        api: {
          getSession: async ({ query }: any) => {
            assert.equal(query.disableCookieCache, true)
            assert.equal(query.disableRefresh, true)
            sessionCalls++
            return session
          },
        },
      }),
    },
    './admin-auth': { getAdminPageState },
    './content-store.server': store,
    './content': { validateContent },
    './security-headers': { securityHeaders },
    '../data/default-content': { defaultContent },
  })
  return { ...harness, ...service, sessionCalls: () => sessionCalls }
}

test('Content services: initialization and cleanup cannot leak or override results', async () => {
  for (const failure of ['init', 'cleanup']) {
    const harness = serviceHarness(
      { user: { email: 'owner@example.com', emailVerified: true } },
      'https://example.com',
      failure,
    )
    const saved = await harness.saveAdminContent(defaultContent)
    assert.equal(saved.ok, failure === 'cleanup')
    assert.doesNotMatch(JSON.stringify(saved), /private/)
    const content = await harness.loadPublicContent()
    if (failure === 'init') assert.equal(content, null)
    else assert.equal(content?.projects.length, 6)
  }
})

test('Content saves: reject absent, unverified and non-allowlisted sessions before writing', async () => {
  for (const session of [
    null,
    { user: { email: 'owner@example.com', emailVerified: false } },
    { user: { email: 'other@example.com', emailVerified: true } },
  ]) {
    const harness = serviceHarness(session)
    assert.equal((await harness.saveAdminContent(defaultContent)).ok, false)
    assert.equal(harness.writes(), 0)
    assert.equal(harness.disconnected(), 1)
  }
})

test('Content saves: reject cross-origin calls before session access and sanitize failures', async () => {
  const session = { user: { email: 'owner@example.com', emailVerified: true } }
  const crossOrigin = serviceHarness(session, 'https://other.example')
  assert.equal((await crossOrigin.saveAdminContent(defaultContent)).ok, false)
  assert.equal(crossOrigin.sessionCalls(), 0)
  assert.equal(crossOrigin.writes(), 0)
  const harness = serviceHarness(session)
  assert.equal(
    (
      await harness.saveAdminContent({
        ...defaultContent,
        header: { ...defaultContent.header, imageUrl: 'javascript:alert(1)' },
      })
    ).ok,
    false,
  )
  assert.equal(harness.writes(), 0)
  const saved = await harness.saveAdminContent(defaultContent)
  assert.equal(saved.ok, true)
  harness.failInsert()
  const failure = await harness.saveAdminContent(saved.content)
  assert.equal(failure.ok, false)
  assert.doesNotMatch(JSON.stringify(failure), /Private database details/)
  assert.equal((await store.readContent(harness.database)).revision, 1)
})
