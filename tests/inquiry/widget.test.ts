import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import * as React from 'react'
import { JsxEmit, ModuleKind, transpileModule } from 'typescript'

test('Turnstile widget: render explicitly, clear expired/error tokens, and ignore callbacks after unmount', async () => {
  const source = readFileSync(
    new URL('../../src/components/Turnstile.tsx', import.meta.url),
    'utf8',
  )
  let effect: () => () => void = () => () => {}
  let options: any
  let removed = ''
  const tokens: string[] = []
  const window = {
    turnstile: {
      render: (_container: unknown, value: unknown) => {
        options = value
        return 'widget-id'
      },
      remove: (id: string) => {
        removed = id
      },
    },
  }
  const moduleExports: any = {}
  runInNewContext(
    transpileModule(source, {
      compilerOptions: { module: ModuleKind.CommonJS, jsx: JsxEmit.React },
    }).outputText,
    {
      React,
      window,
      exports: moduleExports,
      require: (name: string) => {
        assert.equal(name, 'react')
        return {
          ...React,
          useRef: () => ({ current: {} }),
          useState: (value: unknown) => [value, () => {}],
          useEffect: (callback: () => () => void) => {
            effect = callback
          },
        }
      },
    },
  )
  moduleExports.default({
    siteKey: 'public-test',
    resetKey: 0,
    onToken: (token: string) => tokens.push(token),
  })
  const cleanup = effect()
  await Promise.resolve()
  assert.equal(options.action, 'contact-inquiry')
  assert.equal(options.sitekey, 'public-test')
  assert.equal(options['response-field'], false)
  options.callback('verified')
  options['expired-callback']()
  options.callback('new-token')
  options['error-callback']()
  options['timeout-callback']()
  assert.deepEqual(tokens, ['', 'verified', '', 'new-token', '', ''])
  cleanup()
  options.callback('stale')
  assert.equal(tokens.includes('stale'), false)
  assert.equal(removed, 'widget-id')
  moduleExports.default({
    siteKey: 'public-test',
    resetKey: 0,
    action: 'admin-login',
    onToken: () => {},
  })
  const cleanupLogin = effect()
  await Promise.resolve()
  assert.equal(options.action, 'admin-login')
  cleanupLogin()
})
