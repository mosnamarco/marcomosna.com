import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { JsxEmit, ModuleKind, transpileModule } from 'typescript'
import { getAdminPageState } from '../../src/lib/admin-auth.ts'
import { getPasswordConfirmationError } from '../../src/lib/password-confirmation.ts'

// Compile the real route while isolating Worker/database imports from this render test.
const source = readFileSync(
  new URL('../../src/routes/admin.tsx', import.meta.url),
  'utf8',
)
const { outputText } = transpileModule(source, {
  compilerOptions: { module: ModuleKind.CommonJS, jsx: JsxEmit.React },
})

function renderPage(adminPage: string, error?: string) {
  const route: { component?: React.ComponentType } = {}
  const imports: Record<string, unknown> = {
    react: React,
    '@tanstack/react-router': {
      createFileRoute: () => (options: { component: React.ComponentType }) => {
        Object.assign(route, options)
        return {
          useRouteContext: () => ({ adminPage }),
          useSearch: () => ({ error }),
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
    '../lib/password-confirmation': { getPasswordConfirmationError },
  }
  runInNewContext(outputText, {
    exports: {},
    React,
    require: (name: string) => {
      assert.ok(name in imports, `Unexpected route dependency: ${name}`)
      return imports[name]
    },
  })
  assert.ok(route.component)
  return renderToStaticMarkup(React.createElement(route.component))
}

test('Admin page: revisiting a pending account renders verification recovery', () => {
  const state = getAdminPageState(
    1,
    undefined,
    'owner@example.com',
    false,
    true,
  )
  const html = renderPage(state, 'token_expired')
  assert.match(html, /<form/)
  assert.match(html, /Resend verification email/)
  assert.match(html, /That verification link could not be used/)
  assert.match(html, /type="email"/)
  assert.doesNotMatch(html, /type="password"/)
})

test('Admin page: setup renders registration and authenticated admins see no setup form', () => {
  assert.match(renderPage('setup'), /Create admin account/)
  assert.match(renderPage('setup'), /type="password"/)
  assert.doesNotMatch(renderPage('admin'), /<form/)
})
