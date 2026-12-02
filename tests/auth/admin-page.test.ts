import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { JsxEmit, ModuleKind, transpileModule } from 'typescript'
import { getAdminPageState } from '../../src/lib/admin-auth.ts'
import { securityHeaders } from '../../src/lib/security-headers.ts'

// Compile the real route while isolating Worker/database imports from this render test.
const source = readFileSync(
  new URL('../../src/routes/admin.tsx', import.meta.url),
  'utf8',
)
const { outputText } = transpileModule(source, {
  compilerOptions: { module: ModuleKind.CommonJS, jsx: JsxEmit.React },
})

function renderPage(adminPage: string, error?: string, token?: string) {
  const route: {
    component?: React.ComponentType
    headers?: () => Record<string, string>
  } = {}
  const imports: Record<string, unknown> = {
    react: React,
    '@tanstack/react-router': {
      createFileRoute: () => (options: { component: React.ComponentType }) => {
        Object.assign(route, options)
        return {
          useRouteContext: () => ({ adminPage }),
          useSearch: () => ({ error, token }),
        }
      },
    },
    '@tanstack/react-start': {
      createServerFn: () => ({ handler: () => undefined }),
    },
    '@tanstack/react-start/server': {},
    'cloudflare:workers': {},
    '../lib/auth': {},
    '../prisma/db': {},
    '../lib/admin-auth': { getAdminPageState },
    '../lib/security-headers': { securityHeaders },
  }
  runInNewContext(outputText, {
    exports: {},
    React,
    URLSearchParams,
    require: (name: string) => {
      assert.ok(name in imports, `Unexpected route dependency: ${name}`)
      return imports[name]
    },
  })
  assert.ok(route.component)
  assert.deepEqual(
    { ...route.headers?.() },
    {
      ...securityHeaders,
      'Cache-Control': 'private, no-store',
    },
  )
  return renderToStaticMarkup(React.createElement(route.component))
}

test('Admin page: existing accounts render login and recovery without registration', () => {
  const state = getAdminPageState(undefined, 'owner@example.com', false)
  const html = renderPage(state, 'token_expired')
  assert.match(html, /<form/)
  assert.match(html, /Send login link/)
  assert.match(html, /That login link could not be used/)
  assert.doesNotMatch(html, /<input/)
  assert.doesNotMatch(html, /type="password"/)
  assert.doesNotMatch(html, /Create account/)
  assert.match(
    renderPage(getAdminPageState(undefined, 'owner@example.com')),
    /Send login link/,
  )
})

test('Admin page: first login uses email and authenticated admins see no login form', () => {
  assert.match(renderPage('login'), /Send login link/)
  assert.doesNotMatch(renderPage('login'), /<input/)
  assert.doesNotMatch(renderPage('admin'), /<form/)
})

test('Admin page: emailed tokens require an explicit POST confirmation', () => {
  const html = renderPage('login', undefined, 'test-only-token')
  assert.match(html, /Confirm admin login/)
  assert.match(html, /method="post"/)
  assert.match(
    html,
    /action="\/api\/auth\/magic-link\/verify\?token=test-only-token"/,
  )
  assert.match(html, />Log in<\/button>/)
  assert.doesNotMatch(html, /Send login link|type="password"/)
})
