import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { ModuleKind, transpileModule } from 'typescript'
import { getAuthBaseURL } from '../../src/lib/auth-url.ts'

function route(config: Record<string, string>, development = false) {
  let calls = 0
  let received: any
  let notificationRecipient: string | undefined
  const imports: Record<string, unknown> = {
    '@tanstack/react-router': {
      createFileRoute: () => (options: unknown) => options,
    },
    'cloudflare:workers': {
      env: {
        AUTH_ENV: development ? 'development' : 'production',
        HYPERDRIVE: { connectionString: 'test-only' },
      },
    },
    '../prisma/db': {
      createDb: () => {
        calls++
        throw new Error('Unexpected database access')
      },
    },
    '../lib/auth-url': { getAuthBaseURL },
    '../lib/inquiry': {
      handleInquiry: async (_request: Request, deps: unknown) => {
        received = deps
        return Response.json({ ok: true })
      },
    },
    '../lib/inquiry-rate-limit': {},
    '../lib/inquiry-template-store': {
      readEmailTemplate: async () => {
        throw new Error('Unexpected template access before send')
      },
    },
    '../lib/inquiry-delivery': {
      createInquirySender: (
        _apiKey: string,
        _from: string,
        recipient: string,
      ) => {
        notificationRecipient = recipient
        return async () => {}
      },
      verifyInquiryToken: async () => true,
    },
  }
  const moduleExports: any = {}
  const source = readFileSync(
    new URL('../../src/routes/api.inquiry.ts', import.meta.url),
    'utf8',
  )
  runInNewContext(
    transpileModule(source, {
      compilerOptions: { module: ModuleKind.CommonJS },
    }).outputText,
    {
      exports: moduleExports,
      require: (name: string) => {
        assert.ok(name in imports, name)
        return imports[name]
      },
      process: { env: config },
      Response,
      URL,
    },
  )
  return {
    handlers: moduleExports.Route.server.handlers,
    received: () => received,
    notificationRecipient: () => notificationRecipient,
    calls: () => calls,
  }
}
test('Inquiry route: expose only the site key and never trust forwarded IP headers', async () => {
  const config = {
    TURNSTILE_SITE_KEY: 'public-key',
    TURNSTILE_SECRET_KEY: 'private-key',
    RESEND_API_KEY: 'private-resend',
    RESEND_FROM_EMAIL: 'hello@example.com',
    NOTIFICATION_RECIPIENT: '  owner@example.com  ',
    BETTER_AUTH_URL: 'https://example.com',
  }
  const app = route(config)
  const response = app.handlers.GET()
  assert.deepEqual(await response.json(), { siteKey: 'public-key' })
  assert.equal(response.headers.get('cache-control'), 'no-store')
  const req = new Request('https://example.com/api/inquiry', {
    method: 'POST',
    headers: {
      'cf-connecting-ip': '192.0.2.1',
      'x-forwarded-for': '192.0.2.2',
    },
  })
  await app.handlers.POST({ request: req })
  assert.equal(app.received().ip, '')
  assert.equal(app.notificationRecipient(), 'owner@example.com')
  Object.defineProperty(req, 'cf', { value: { colo: 'TEST' } })
  await app.handlers.POST({ request: req })
  assert.equal(app.received().ip, '192.0.2.1')
  assert.equal(app.calls(), 0)
  const local = route(
    { ...config, BETTER_AUTH_URL: 'http://localhost:5173' },
    true,
  )
  await local.handlers.POST({
    request: new Request('http://localhost:5173/api/inquiry', {
      method: 'POST',
    }),
  })
  assert.equal(local.received().ip, '127.0.0.1')
  assert.equal(route({}).handlers.GET().status, 503)
  for (const recipient of [undefined, '', ' \n\t']) {
    const missing = { ...config }
    if (recipient === undefined)
      delete (missing as Partial<typeof config>).NOTIFICATION_RECIPIENT
    else missing.NOTIFICATION_RECIPIENT = recipient
    const disabled = route(missing)
    assert.equal(disabled.handlers.GET().status, 503)
    assert.equal((await disabled.handlers.POST({ request: req })).status, 503)
    assert.equal(disabled.received(), undefined)
    assert.equal(disabled.calls(), 0)
  }
})
