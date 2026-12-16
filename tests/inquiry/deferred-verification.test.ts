import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import * as React from 'react'
import { JsxEmit, ModuleKind, transpileModule } from 'typescript'
import * as inquiry from '../../src/lib/inquiry.ts'
import * as balance from '../../src/lib/project-balance.ts'

test('Contact verification: no network work until form focus; unverified submissions remain blocked', async () => {
  const state: unknown[] = []
  const dependencies: unknown[][] = []
  let stateIndex = 0
  let effectIndex = 0
  let effects: Array<() => unknown> = []
  let requests = 0
  const moduleExports: any = {}
  const imports: Record<string, unknown> = {
    react: {
      ...React,
      useState: (initial: unknown) => {
        const index = stateIndex++
        if (!(index in state)) state[index] = initial
        return [
          state[index],
          (value: unknown) => {
            state[index] = value
          },
        ]
      },
      useRef: (current: unknown) => ({ current }),
      useEffect: (effect: () => unknown, deps: unknown[]) => {
        const index = effectIndex++
        if (
          !dependencies[index] ||
          deps.some((dep, i) => dep !== dependencies[index][i])
        ) {
          dependencies[index] = deps
          effects.push(effect)
        }
      },
    },
    'motion/react': {
      motion: { div: 'div', form: 'form' },
      useReducedMotion: () => false,
    },
    'motion/react-m': { div: 'div', form: 'form' },
    '@tanstack/react-router': { Link: 'a' },
    './SectionDivider': { default: 'div' },
    './Turnstile': { default: 'div' },
    '../lib/inquiry': inquiry,
    '../lib/project-balance': balance,
  }
  runInNewContext(
    transpileModule(
      readFileSync(
        new URL('../../src/components/ContactSection.tsx', import.meta.url),
        'utf8',
      ),
      {
        compilerOptions: { module: ModuleKind.CommonJS, jsx: JsxEmit.React },
      },
    ).outputText,
    {
      exports: moduleExports,
      React,
      AbortController,
      AbortSignal,
      fetch: async () => {
        requests++
        return { ok: true, json: async () => ({ siteKey: 'public-test' }) }
      },
      require: (name: string) => {
        assert.ok(name in imports, name)
        return imports[name]
      },
    },
  )
  function render() {
    stateIndex = 0
    effectIndex = 0
    effects = []
    const tree = moduleExports.default()
    for (const effect of effects) effect()
    let form: React.ReactElement<any> | undefined
    function visit(node: React.ReactNode) {
      React.Children.forEach(node, (child) => {
        if (!React.isValidElement<{ children?: React.ReactNode }>(child)) return
        if (child.type === 'form') form = child
        visit(child.props.children)
      })
    }
    visit(tree)
    assert.ok(form)
    return form
  }
  const initial = render()
  assert.equal(
    requests,
    0,
    'Browsing the portfolio must not start security requests',
  )
  await initial.props.onSubmit({ preventDefault() {} })
  assert.equal(requests, 0, 'A missing token must block submission')
  initial.props.onFocusCapture()
  const focused = render()
  await Promise.resolve()
  await Promise.resolve()
  assert.equal(requests, 1)
  focused.props.onFocusCapture()
  render()
  assert.equal(
    requests,
    1,
    'Moving between fields must not restart verification',
  )
})
