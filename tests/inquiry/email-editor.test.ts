import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import * as React from 'react'
import { JsxEmit, ModuleKind, transpileModule } from 'typescript'
import * as templates from '../../src/lib/inquiry-template.ts'
import * as media from '../../src/lib/media.ts'
import * as inquiry from '../../src/lib/inquiry.ts'
import { InputError } from '../../src/lib/input-error.ts'

function harness(throwOnSave = false) {
  const states: any[] = []
  const refs: any[] = []
  const callbacks: { value: unknown; deps: unknown[] }[] = []
  let stateIndex = 0
  let refIndex = 0
  let callbackIndex = 0
  let uploads = 0
  let saves = 0
  let fail = true
  const submitted: templates.EmailTemplate[] = []
  const revoked: string[] = []
  const Message = () => null
  const Image = () => null
  const imports: Record<string, unknown> = {
    '../lib/input-error': { InputError },
    react: {
      ...React,
      useState: (initial: unknown) => {
        const i = stateIndex++
        if (!(i in states)) states[i] = initial
        return [
          states[i],
          (value: any) => {
            states[i] = typeof value === 'function' ? value(states[i]) : value
          },
        ]
      },
      useRef: (initial: unknown) =>
        refs[refIndex++] ?? (refs[refIndex - 1] = { current: initial }),
      useCallback: (value: unknown, deps: unknown[]) => {
        const i = callbackIndex++
        if (
          !callbacks[i] ||
          deps.some((dep, n) => !Object.is(dep, callbacks[i].deps[n]))
        )
          callbacks[i] = { value, deps }
        return callbacks[i].value
      },
      useEffect: () => {},
    },
    '@tanstack/react-router': { useBlocker: () => {} },
    './SectionDivider': () => null,
    './ImageUpload': Image,
    './EmailMessageEditor': Message,
    '../lib/inquiry-template': templates,
    '../lib/media': media,
    '../lib/inquiry': inquiry,
    '../lib/staged-images': {
      uploadImage: async () => {
        uploads++
        return '/media/00000000-0000-4000-8000-000000000000.png'
      },
    },
    '../lib/inquiry-template-functions': {
      loadInquiryTemplate: async () => ({
        ok: true,
        template: structuredClone(templates.defaultEmailTemplate),
      }),
      saveInquiryTemplate: async ({
        data,
      }: {
        data: templates.EmailTemplate
      }) => {
        saves++
        if (throwOnSave) throw new Error('private backend diagnostic')
        submitted.push(data)
        return fail
          ? { ok: false, message: 'Try again' }
          : { ok: true, template: data }
      },
    },
  }
  const moduleExports: any = {}
  runInNewContext(
    transpileModule(
      readFileSync(
        new URL('../../src/components/InquiryEmailEditor.tsx', import.meta.url),
        'utf8',
      ),
      {
        compilerOptions: { module: ModuleKind.CommonJS, jsx: JsxEmit.React },
      },
    ).outputText,
    {
      exports: moduleExports,
      React,
      Error,
      URL: {
        createObjectURL: () => 'blob:test-image',
        revokeObjectURL: (url: string) => revoked.push(url),
      },
      require: (name: string) => {
        assert.ok(name in imports, name)
        return imports[name]
      },
    },
  )
  function render() {
    stateIndex = refIndex = callbackIndex = 0
    const nodes: React.ReactElement<any>[] = []
    function collect(node: React.ReactNode) {
      React.Children.forEach(node, (child) => {
        if (React.isValidElement<{ children?: React.ReactNode }>(child)) {
          nodes.push(child)
          collect(child.props.children)
        }
      })
    }
    collect(moduleExports.default({ active: false }))
    return {
      nodes,
      message: nodes.find((node) => node.type === Message)!,
      form: nodes.find((node) => node.type === 'form')!,
      attachment: nodes.find(
        (node) => node.type === Image && node.props.id === 'email-attachment',
      )!,
    }
  }
  return {
    render,
    uploads: () => uploads,
    saves: () => saves,
    submitted,
    succeed: () => {
      fail = false
    },
  }
}

test('Email editor: unexpected save exceptions do not expose diagnostics', async () => {
  const editor = harness(true)
  await editor
    .render()
    .nodes.find((node) => node.type === 'button')!
    .props.onClick()
  editor.render().message.props.onChange('<p>Keep draft</p>')
  await editor.render().form.props.onSubmit({ preventDefault() {} })
  const status = editor
    .render()
    .nodes.find((node) => node.props.role === 'status')!
  assert.doesNotMatch(
    String(status.props.children),
    /private backend diagnostic/,
  )
  assert.match(String(status.props.children), /Unable to save/)
  assert.equal(editor.render().message.props.value, '<p>Keep draft</p>')
})

test('Email editor: typing and unrelated edits preserve the message callback subscription', async () => {
  const editor = harness()
  await editor
    .render()
    .nodes.find((node) => node.type === 'button')!
    .props.onClick()
  const callback = editor.render().message.props.onChange
  callback('<p>Typed</p>')
  assert.equal(editor.render().message.props.onChange, callback)
  const subject = editor
    .render()
    .nodes.find((node) => node.props.id === 'email-subject')!
  subject.props.onChange({ target: { value: 'New subject' } })
  assert.equal(editor.render().message.props.onChange, callback)
})

test('Email editor: failed saves retain drafts and reuse uploaded images on retry', async () => {
  const editor = harness()
  await editor
    .render()
    .nodes.find((node) => node.type === 'button')!
    .props.onClick()
  editor.render().message.props.onChange('<p>Keep my draft</p>')
  editor
    .render()
    .attachment.props.onChange(
      new File(['image'], 'image.png', { type: 'image/png' }),
    )
  await editor.render().form.props.onSubmit({ preventDefault() {} })
  assert.equal(editor.uploads(), 1)
  assert.equal(editor.render().message.props.value, '<p>Keep my draft</p>')
  assert.equal(
    editor.render().nodes.find((node) => node.props.type === 'submit')!.props
      .disabled,
    false,
  )
  editor.succeed()
  await editor.render().form.props.onSubmit({ preventDefault() {} })
  assert.equal(editor.uploads(), 1)
  assert.equal(editor.saves(), 2)
  assert.equal(
    editor.submitted[1].attachments[0].src,
    '/media/00000000-0000-4000-8000-000000000000.png',
  )
  assert.equal(
    editor.render().nodes.find((node) => node.props.type === 'submit')!.props
      .disabled,
    true,
  )
})
