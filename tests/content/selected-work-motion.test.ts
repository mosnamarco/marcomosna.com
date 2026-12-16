import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import * as React from 'react'
import { JsxEmit, ModuleKind, transpileModule } from 'typescript'

test('Selected work: rapid navigation keeps its destination during smooth scroll', () => {
  const refs: Array<{ current: any }> = []
  const values: number[] = []
  const callbacks: Array<() => void> = []
  const output: any = {}
  class Element {
    offsetLeft: number
    constructor(offsetLeft: number) {
      this.offsetLeft = offsetLeft
    }
  }
  const children = [new Element(0), new Element(100), new Element(200)]
  const positions: number[] = []
  const track = {
    children: Object.assign(children, {
      item: (index: number) => children[index],
    }),
    scrollLeft: 0,
    scrollTo: ({ left }: { left: number }) => positions.push(left),
  }
  const imports: Record<string, unknown> = {
    react: {
      ...React,
      useRef: (current: unknown) => {
        const ref = { current }
        refs.push(ref)
        return ref
      },
      useState: (initial: number) => [
        initial,
        (value: number) => values.push(value),
      ],
      useEffect: () => {},
    },
    './ProjectCard': { default: 'article' },
    '../lib/content': { projectCardProps: (project: unknown) => project },
  }
  runInNewContext(
    transpileModule(
      readFileSync(
        new URL('../../src/components/SelectedWork.tsx', import.meta.url),
        'utf8',
      ),
      {
        compilerOptions: { module: ModuleKind.CommonJS, jsx: JsxEmit.React },
      },
    ).outputText,
    {
      exports: output,
      React,
      HTMLElement: Element,
      setTimeout: (fn: () => void) => {
        callbacks.push(fn)
        return 1
      },
      clearTimeout: () => {
        callbacks.length = 0
      },
      require: (name: string) => {
        assert.ok(name in imports, name)
        return imports[name]
      },
    },
  )
  const tree = output.default({
    projects: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
  })
  refs[0].current = track
  let next: React.ReactElement<any> | undefined
  let carousel: React.ReactElement<any> | undefined
  function visit(node: React.ReactNode) {
    React.Children.forEach(node, (child) => {
      if (
        !React.isValidElement<{
          children?: React.ReactNode
          'aria-label'?: string
        }>(child)
      )
        return
      if (child.props['aria-label'] === 'Next project') next = child
      if (child.props['aria-label'] === 'Selected projects') carousel = child
      visit(child.props.children)
    })
  }
  visit(tree)
  assert.ok(next)
  assert.ok(carousel)
  next.props.onClick()
  track.scrollLeft = 30
  carousel.props.onScroll({ currentTarget: track })
  next.props.onClick()
  assert.deepEqual(positions, [100, 200])
  assert.deepEqual(values, [1, 2])
  track.scrollLeft = 200
  carousel.props.onScroll({ currentTarget: track })
  assert.equal(callbacks.length, 1)
  callbacks[0]()
  assert.deepEqual(values, [1, 2, 2])
})
