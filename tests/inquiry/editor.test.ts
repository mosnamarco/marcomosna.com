import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { JsxEmit, ModuleKind, transpileModule } from 'typescript'
import * as React from 'react'
import { cleanEmailHtml } from '../../src/lib/inquiry-template.ts'

function editorHarness(mode = 'visual', disabled = false) {
  let html = ''
  let writes = 0
  const message = Object.assign(new EventTarget(), {
    contentEditable: '',
    setAttribute: () => {},
    contains: () => false,
  })
  Object.defineProperty(message, 'innerHTML', {
    get: () => html,
    set: (value) => {
      writes++
      html = value
    },
  })
  const automatic = { innerHTML: '' }
  const commands: unknown[][] = []
  const doc = Object.assign(new EventTarget(), {
    getElementById: (id: string) => (id === 'message' ? message : automatic),
    getSelection: () => ({ rangeCount: 0 }),
    execCommand: (...args: unknown[]) => {
      commands.push(args)
      return true
    },
  })
  const refs = [
    { current: { contentDocument: doc } },
    { current: null },
    { current: null },
  ]
  const states: unknown[] = [1, mode, '', '']
  let refIndex = 0
  let stateIndex = 0
  let effects: (() => (() => void) | void)[] = []
  let cleanups: (() => void)[] = []
  const changed: string[] = []
  const imports: Record<string, unknown> = {
    react: {
      ...React,
      useRef: () => refs[refIndex++],
      useState: () => {
        const index = stateIndex++
        return [
          states[index],
          (value: unknown) => {
            states[index] = value
          },
        ]
      },
      useEffect: (effect: () => (() => void) | void) => effects.push(effect),
    },
    '../lib/inquiry-template': { cleanEmailHtml },
  }
  const moduleExports: any = {}
  runInNewContext(
    transpileModule(
      readFileSync(
        new URL('../../src/components/EmailMessageEditor.tsx', import.meta.url),
        'utf8',
      ),
      { compilerOptions: { module: ModuleKind.CommonJS, jsx: JsxEmit.React } },
    ).outputText,
    {
      exports: moduleExports,
      React,
      URL,
      require: (name: string) => {
        assert.ok(name in imports, name)
        return imports[name]
      },
    },
  )
  function render(value: string) {
    cleanups.forEach((cleanup) => cleanup())
    refIndex = 0
    stateIndex = 0
    effects = []
    moduleExports.default({
      value,
      footerHtml: '<p>Read-only inquiry details</p>',
      disabled,
      onChange: (nextHtml: string) => changed.push(nextHtml),
    })
    cleanups = effects
      .map((effect) => effect())
      .filter((cleanup): cleanup is () => void => !!cleanup)
  }
  render('<p>Original</p>')
  return {
    message,
    automatic,
    changed,
    commands,
    render,
    writes: () => writes,
    html: () => html,
    type: (value: string) => {
      html = value
      message.dispatchEvent(new Event('input'))
    },
    cleanup: () => cleanups.forEach((cleanup) => cleanup()),
  }
}

test('Visual email editor: edits update the draft without resetting the cursor or changing automatic details', () => {
  const editor = editorHarness()
  assert.equal(editor.message.contentEditable, 'true')
  editor.type('<p>Typed <b>bold</b></p>')
  assert.equal(editor.changed.at(-1), '<p>Typed <b>bold</b></p>')
  const writes = editor.writes()
  editor.render(editor.changed.at(-1)!)
  assert.equal(editor.writes(), writes)
  assert.equal(editor.automatic.innerHTML, '<p>Read-only inquiry details</p>')
  editor.cleanup()
  editor.type('After unmount')
  assert.equal(editor.changed.length, 1)
})

test('Visual email editor: HTML mode and pending saves are read-only; pasted HTML is sanitized', () => {
  for (const [mode, disabled] of [
    ['html', false],
    ['visual', true],
  ] as const) {
    const editor = editorHarness(mode, disabled)
    assert.equal(editor.message.contentEditable, 'false')
    editor.type('Should not propagate')
    assert.equal(editor.changed.length, 0)
    editor.cleanup()
  }
  const editor = editorHarness()
  const paste = new Event('paste', { cancelable: true })
  Object.defineProperty(paste, 'clipboardData', {
    value: {
      files: [],
      getData: (type: string) =>
        type === 'text/html'
          ? '<p onclick="bad()">Pasted</p><script>bad()</script>'
          : '',
    },
  })
  editor.message.dispatchEvent(paste)
  assert.equal(paste.defaultPrevented, true)
  assert.deepEqual(editor.commands, [['insertHTML', false, '<p>Pasted</p>']])
  editor.cleanup()
})
