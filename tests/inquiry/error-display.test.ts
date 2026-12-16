import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import * as React from 'react'
import { JsxEmit, ModuleKind, transpileModule } from 'typescript'
import * as inquiry from '../../src/lib/inquiry.ts'
import * as balance from '../../src/lib/project-balance.ts'

test('Inquiry failures show a persistent alert and preserve the form for retry', async () => {
  const state: unknown[] = []
  const refs: Array<{ current: unknown }> = []
  let index = 0
  let refIndex = 0
  let failure = 'server'
  const moduleExports: any = {}
  const imports: Record<string, unknown> = {
    react: {
      ...React,
      useState: (initial: unknown) => {
        const i = index++
        if (!(i in state)) state[i] = initial
        return [
          state[i],
          (value: unknown) => {
            state[i] = typeof value === 'function' ? value(state[i]) : value
          },
        ]
      },
      useRef: (initial: unknown) => (
        (refs[refIndex] ??= { current: initial }),
        refs[refIndex++]
      ),
      useEffect: () => {},
    },
    '@tanstack/react-router': { Link: 'a' },
    './Turnstile': { default: 'turnstile' },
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
      AbortSignal,
      FormData: class {
        get() {
          return 'example'
        }
      },
      fetch: async () => {
        if (failure === 'network') throw new Error('network')
        return {
          ok: false,
          json: async () => ({
            message: 'Too many inquiries. Please wait before trying again.',
          }),
        }
      },
      require: (name: string) => imports[name],
    },
  )
  function render() {
    index = 0
    refIndex = 0
    const nodes: Array<React.ReactElement<any>> = []
    function visit(node: React.ReactNode) {
      React.Children.forEach(node, (child) => {
        if (!React.isValidElement<{ children?: React.ReactNode }>(child)) return
        nodes.push(child)
        visit(child.props.children)
      })
    }
    visit(moduleExports.default())
    return nodes
  }
  // Provide a verified token through the widget callback.
  state[1] = 'public-key'
  let nodes = render()
  nodes.find((node) => node.props.onToken)!.props.onToken('verified')
  nodes = render()
  let reset = false
  await nodes
    .find((node) => node.type === 'form')!
    .props.onSubmit({
      preventDefault() {},
      currentTarget: {
        reset: () => {
          reset = true
        },
      },
    })
  nodes = render()
  let alert = nodes.find((node) => node.props.role === 'alert')
  assert.ok(alert)
  assert.match(String(alert.props.children), /Too many inquiries/)
  assert.ok(
    nodes.some(
      (node) =>
        node.type === 'a' && node.props.href === 'mailto:info@marcomosna.com',
    ),
  )
  assert.equal(reset, false)
  failure = 'network'
  nodes.find((node) => node.props.onToken)!.props.onToken('verified-again')
  nodes = render()
  await nodes
    .find((node) => node.type === 'form')!
    .props.onSubmit({
      preventDefault() {},
      currentTarget: {
        reset: () => {
          reset = true
        },
      },
    })
  nodes = render()
  alert = nodes.find((node) => node.props.role === 'alert')
  assert.ok(alert)
  assert.match(String(alert.props.children), /could not confirm delivery/)
  assert.equal(reset, false)
})
