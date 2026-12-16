import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { JsxEmit, ModuleKind, transpileModule } from 'typescript'
import { getAdminPageState } from '../../src/lib/admin-auth.ts'
import { securityHeaders } from '../../src/lib/security-headers.ts'
import { defaultContent } from '../../src/data/default-content.ts'
import * as contentHelpers from '../../src/lib/content.ts'
import * as mediaHelpers from '../../src/lib/media.ts'
import * as adminContent from '../../src/lib/admin-content.ts'
import * as stagedImages from '../../src/lib/staged-images.ts'
import { logServerError } from '../../src/lib/server-logger.server.ts'
import { InputError } from '../../src/lib/input-error.ts'

function loadComponent(
  file: string,
  imports: Record<string, unknown>,
  globals: Record<string, unknown> = {},
): React.ComponentType<any> {
  const source = readFileSync(
    new URL(`../../src/components/${file}.tsx`, import.meta.url),
    'utf8',
  )
  const { outputText } = transpileModule(source, {
    compilerOptions: { module: ModuleKind.CommonJS, jsx: JsxEmit.React },
  })
  const exports: { default?: React.ComponentType<any> } = {}
  runInNewContext(outputText, {
    ...globals,
    exports,
    React,
    require: (name: string) => {
      assert.ok(name in imports, `Unexpected component dependency: ${name}`)
      return imports[name]
    },
  })
  return exports.default!
}

const fallbackImageImports = { react: React, '../lib/media': mediaHelpers }
const PortraitImage = loadComponent('PortraitImage', {
  './FallbackImage': loadComponent('FallbackImage', fallbackImageImports),
})

test('Image picker: select files locally without submitting and retain selection on invalid files', () => {
  const ImageUpload = loadComponent('ImageUpload', {
    react: {
      ...React,
      useState: () => ['', () => {}],
      useRef: () => ({ current: null }),
    },
    '../lib/media': mediaHelpers,
  }) as React.FunctionComponent<any>
  const selected: Array<File | null> = []
  const tree = ImageUpload({
    id: 'image',
    label: 'Image',
    value: '',
    onChange: (file: File | null) => selected.push(file),
  }) as React.ReactElement<{ children: React.ReactNode }>
  const input = React.Children.toArray(tree.props.children).find(
    (child) => React.isValidElement(child) && child.type === 'input',
  ) as React.ReactElement<React.InputHTMLAttributes<HTMLInputElement>>
  const image = new File(['image'], 'photo.png', { type: 'image/png' })
  const choose = (file: File) =>
    input.props.onChange!({
      currentTarget: { files: [file], value: 'selected' },
    } as unknown as React.ChangeEvent<HTMLInputElement>)
  choose(image)
  assert.deepEqual(selected, [image])
  choose(new File(['svg'], 'image.svg', { type: 'image/svg+xml' }))
  assert.deepEqual(selected, [image])
})

test('Image picker: clipboard images are staged locally; invalid files and text do not replace them', () => {
  let pickerOpened = 0
  const ImageUpload = loadComponent('ImageUpload', {
    react: {
      ...React,
      useState: () => ['', () => {}],
      useRef: () => ({
        current: {
          click: () => {
            pickerOpened++
          },
        },
      }),
    },
    '../lib/media': mediaHelpers,
  }) as React.FunctionComponent<any>
  const selected: Array<File | null> = []
  const tree = ImageUpload({
    id: 'icon',
    label: 'Icon',
    value: '',
    onChange: (file: File | null) => selected.push(file),
  }) as React.ReactElement<{ children: React.ReactNode }>
  const input = React.Children.toArray(tree.props.children).find(
    (child) =>
      React.isValidElement<{ className?: string }>(child) &&
      child.props.className === 'image-paste-area',
  ) as React.ReactElement<React.ButtonHTMLAttributes<HTMLButtonElement>>
  assert.ok(input, 'A separate paste area is available')
  let focused = false
  input.props.onClick!({
    currentTarget: {
      focus: () => {
        focused = true
      },
    },
  } as unknown as React.MouseEvent<HTMLButtonElement>)
  assert.equal(focused, true)
  assert.equal(
    pickerOpened,
    0,
    'Clicking the paste area must not open a file dialog',
  )
  const actions = React.Children.toArray(tree.props.children).find(
    (child) =>
      React.isValidElement<{ className?: string }>(child) &&
      child.props.className === 'image-upload-actions',
  ) as React.ReactElement<{ children: React.ReactNode }>
  const choose = React.Children.toArray(
    actions.props.children,
  )[0] as React.ReactElement<React.ButtonHTMLAttributes<HTMLButtonElement>>
  choose.props.onClick!({} as React.MouseEvent<HTMLButtonElement>)
  assert.equal(pickerOpened, 1)
  assert.equal(typeof input.props.onPaste, 'function')
  let prevented = 0
  const paste = (files: File[], disabled = false) =>
    input.props.onPaste!({
      clipboardData: { files },
      currentTarget: { matches: () => disabled },
      preventDefault: () => {
        prevented++
      },
    } as unknown as React.ClipboardEvent<HTMLButtonElement>)
  const image = new File(['image'], 'clipboard.png', { type: 'image/png' })
  paste([image])
  assert.deepEqual(selected, [image])
  paste([new File(['svg'], 'icon.svg', { type: 'image/svg+xml' })])
  paste([
    new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'large.png', {
      type: 'image/png',
    }),
  ])
  paste([])
  paste([image], true)
  assert.deepEqual(selected, [image])
  assert.equal(prevented, 3)
})

test('Portrait: missing URLs render an accessible placeholder instead of a broken image', () => {
  const html = renderToStaticMarkup(
    React.createElement(PortraitImage, { src: '', alt: 'Marco' }),
  )
  assert.match(html, /role="img" aria-label="Portrait unavailable"/)
  assert.match(html, /Portrait coming soon/)
  assert.doesNotMatch(html, /<img/)
})

test('Portrait: configured images retain their description and reserved dimensions', () => {
  const html = renderToStaticMarkup(
    React.createElement(PortraitImage, {
      src: 'https://example.com/portrait.jpg',
      alt: 'Marco outdoors',
    }),
  )
  assert.match(html, /alt="Marco outdoors"/)
  assert.match(html, /width="400" height="400"/)
})

const contentManagerImports = {
  '../lib/input-error': { InputError },
  './SettingsTabs': loadComponent('SettingsTabs', {}),
  '../lib/admin-content': adminContent,
  react: React,
  '@tanstack/react-router': { useBlocker: () => {} },
  '../lib/media': mediaHelpers,
  '../lib/staged-images': stagedImages,
  './ImageUpload': loadComponent('ImageUpload', {
    react: React,
    '../lib/media': mediaHelpers,
  }),
  './AnimatedDetails': loadComponent('AnimatedDetails', {
    react: React,
  }),
  './SectionDivider': loadComponent('SectionDivider', {}),
  './InquiryEmailEditor': () =>
    React.createElement('section', null, 'Inquiry confirmation email'),
  './ProjectCard': loadComponent('ProjectCard', {
    './FallbackImage': loadComponent('FallbackImage', fallbackImageImports),
    'lucide-react': { ExternalLink: 'svg' },
  }),
  './PortraitImage': PortraitImage,
  '../lib/content': contentHelpers,
  '../lib/content-functions': {},
}
const ContentManager = loadComponent('ContentManager', contentManagerImports)

test('Project details reveal invalid fields and notify when opened', () => {
  let opened = 0
  const Details = loadComponent('AnimatedDetails', {
    react: { ...React, useState: (initial: boolean) => [initial] },
  }) as React.FunctionComponent<any>
  const tree = Details({
    label: 'Edit',
    onOpen: () => opened++,
  }) as React.ReactElement<any>
  const details = { open: false }
  tree.props.onInvalidCapture({ currentTarget: details })
  assert.equal(details.open, true)
  tree.props.onToggle({ currentTarget: details })
  assert.equal(opened, 1)
  details.open = false
  tree.props.onToggle({ currentTarget: details })
  assert.equal(opened, 1)
})

test('Content manager: block dirty internal navigation, allow confirmation, and block during save', () => {
  for (const [dirty, pending] of [
    [false, false],
    [true, false],
    [false, true],
  ]) {
    let options: any
    let confirmed = false
    let stateIndex = 0
    const Manager = loadComponent(
      'ContentManager',
      {
        ...contentManagerImports,
        react: {
          ...React,
          useState: (initial: unknown) => [
            stateIndex++ === 1
              ? dirty
                ? {
                    ...defaultContent,
                    header: { ...defaultContent.header, alt: 'different' },
                  }
                : initial
              : stateIndex === 3
                ? pending
                : initial,
            () => {},
          ],
          useEffect: () => {},
          useRef: (current: unknown) => ({ current }),
        },
        '@tanstack/react-router': {
          useBlocker: (value: unknown) => {
            options = value
          },
        },
      },
      { window: { confirm: () => confirmed } },
    ) as React.FunctionComponent<any>
    Manager({ initialContent: defaultContent })
    assert.equal(options.disabled, !dirty && !pending)
    assert.equal(options.enableBeforeUnload, dirty || pending)
    assert.equal(options.shouldBlockFn(), dirty || pending)
    confirmed = true
    assert.equal(options.shouldBlockFn(), pending)
  }
})

test('Image fallback: failed requests and pre-hydration failures show fallback; new sources retry', () => {
  let failed: string | null = null
  const Image = loadComponent('FallbackImage', {
    '../lib/media': mediaHelpers,
    react: {
      ...React,
      useState: () => [
        failed,
        (value: string) => {
          failed = value
        },
      ],
    },
  }) as React.FunctionComponent<any>
  const props = {
    src: '/media/first.png',
    alt: 'Preview',
    fallback: 'Placeholder',
  }
  const first = Image(props) as React.ReactElement<any>
  first.props.onError()
  assert.equal(Image(props), 'Placeholder')
  const second = Image({
    ...props,
    src: '/media/second.png',
  }) as React.ReactElement<any>
  assert.equal(second.type, 'img')
  second.props.ref({ complete: true, naturalWidth: 0 })
  assert.equal(Image({ ...props, src: '/media/second.png' }), 'Placeholder')
  assert.equal(Image({ ...props, src: '' }), 'Placeholder')
})

test('Responsive fallback: a failed transformation retries the original before showing a placeholder', () => {
  const state: Array<string | null> = []
  let index = 0
  const Image = loadComponent('FallbackImage', {
    '../lib/media': mediaHelpers,
    react: {
      ...React,
      useState: () => {
        const current = index++
        return [
          state[current] ?? null,
          (value: string) => {
            state[current] = value
          },
        ]
      },
    },
  }) as React.FunctionComponent<any>
  const src = '/media/00000000-0000-4000-8000-000000000001.png'
  const render = (source = src) => {
    index = 0
    return Image({
      src: source,
      variant: 'project',
      fallback: 'Placeholder',
    }) as React.ReactElement<any>
  }
  const optimized = render()
  assert.match(optimized.props.src, /^\/cdn-cgi\/image\//)
  assert.ok(optimized.props.srcSet)
  optimized.props.ref({ complete: true, naturalWidth: 0 })
  const original = render()
  assert.equal(original.props.src, src)
  assert.equal(original.props.srcSet, undefined)
  original.props.onError()
  assert.equal(render(), 'Placeholder')
  assert.match(
    render(src.replace('000001', '000002')).props.src,
    /^\/cdn-cgi\/image\//,
  )
})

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
    '../lib/server-logger.server': { logServerError },
    react: React,
    '@tanstack/react-router': {
      createFileRoute: () => (options: { component: React.ComponentType }) => {
        Object.assign(route, options)
        return {
          useRouteContext: () => ({
            adminPage,
            content: adminPage === 'admin' ? defaultContent : null,
            contentError: '',
          }),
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
    '../lib/content-store.server': {},
    '../components/ContentManager': ContentManager,
    '../components/AdminAuthForm': loadComponent('AdminAuthForm', {
      react: React,
    }),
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
      'Referrer-Policy': 'no-referrer',
    },
  )
  return renderToStaticMarkup(React.createElement(route.component))
}

test('Admin page: password login offers verified setup without public registration', () => {
  const html = renderPage('login')
  assert.match(html, /type="email"/)
  assert.match(html, /type="password"/)
  assert.match(html, /First time or forgot password/)
  assert.doesNotMatch(html, /Send login link|Create account/)
})

test('Admin session failures stay contained and cleanup does not override authorization', async () => {
  for (const failure of ['init', 'session', 'cleanup']) {
    let handler: () => Promise<any> = async () => assert.fail('Missing handler')
    const imports: Record<string, unknown> = {
      '../lib/server-logger.server': { logServerError },
      react: React,
      '@tanstack/react-router': {
        createFileRoute: () => (options: unknown) => options,
      },
      '@tanstack/react-start': {
        createServerFn: () => ({
          handler: (fn: typeof handler) => {
            handler = fn
            return fn
          },
        }),
      },
      '@tanstack/react-start/server': {
        getRequestHeaders: () => new Headers(),
        setResponseHeaders() {},
      },
      'cloudflare:workers': {
        env: { HYPERDRIVE: { connectionString: 'fake' } },
      },
      '../prisma/db': {
        createDb: () => {
          if (failure === 'init') throw new Error('private initialization')
          return {
            $disconnect: async () => {
              if (failure === 'cleanup') throw new Error('private cleanup')
            },
          }
        },
      },
      '../lib/auth': {
        createAuth: () => ({
          api: {
            getSession: async () => {
              if (failure === 'session') throw new Error('private session')
              return null
            },
          },
        }),
      },
      '../lib/admin-auth': { getAdminPageState },
      '../lib/security-headers': { securityHeaders },
      '../lib/content-store.server': {},
      '../components/ContentManager': ContentManager,
      '../components/AdminAuthForm': () => null,
    }
    runInNewContext(outputText, {
      exports: {},
      React,
      Headers,
      process: { env: { ALLOWED_EMAIL_LOGIN: 'owner@example.com' } },
      require: (name: string) => {
        assert.ok(name in imports)
        return imports[name]
      },
    })
    const result = await handler()
    assert.equal(
      result.adminPage,
      failure === 'cleanup' ? 'login' : 'unavailable',
    )
    assert.doesNotMatch(JSON.stringify(result), /private/)
    assert.equal(result.content, null)
  }
  const html = renderPage('unavailable')
  assert.match(html, /Admin unavailable/)
  assert.match(html, /Try again/)
  assert.doesNotMatch(html, /type="password"|Site settings/)
})

test('Content manager hides unexpected save diagnostics', async () => {
  for (const validation of [false, true]) {
    let stateIndex = 0
    let statuses = { hero: '', projects: '' }
    const Manager = loadComponent(
      'ContentManager',
      {
        ...contentManagerImports,
        react: {
          ...React,
          useState: (initial: any) => {
            const index = stateIndex++
            return [
              index === 0
                ? {
                    ...defaultContent,
                    header: {
                      ...defaultContent.header,
                      caption: 'Changed',
                      ...(validation
                        ? {
                            imageUrl:
                              '/media/00000000-0000-4000-8000-000000000001.png',
                            imageAlt: '',
                          }
                        : {}),
                    },
                  }
                : initial,
              (value: any) => {
                if (index === 3) statuses = value(statuses)
              },
            ]
          },
          useEffect() {},
          useRef: (current: unknown) => ({ current }),
        },
        '../lib/content-functions': {
          saveContent: async () => {
            throw new Error('private backend diagnostic')
          },
        },
      },
      { Error },
    ) as React.FunctionComponent<any>
    let form: React.ReactElement<any> | undefined
    function visit(node: React.ReactNode) {
      React.Children.forEach(node, (child) => {
        if (!React.isValidElement<{ children?: React.ReactNode }>(child)) return
        if (child.type === 'form' && !form) form = child
        visit(child.props.children)
      })
    }
    visit(Manager({ initialContent: defaultContent }) as React.ReactElement)
    assert.ok(form)
    await form.props.onSubmit({ preventDefault() {} })
    assert.match(
      statuses.hero,
      validation ? /Header image description/ : /Unable to save/,
    )
    assert.doesNotMatch(statuses.hero, /private backend diagnostic/)
  }
})

test('Admin page: authenticated admin sees content', () => {
  const html = renderPage('admin')
  assert.doesNotMatch(html, /Send login link/)
  assert.match(html, /Site settings/)
  assert.match(html, /Save hero/)
  assert.match(html, /SalesThread — AI sales coaching/)
  assert.match(html, /role="group" aria-labelledby="header-image-label"/)
  assert.match(html, /id="header-image" type="file"/)
  assert.doesNotMatch(html, /Icon URL|Image URL|Preview image URL/)
  assert.match(html, /role="status"/)
  assert.match(
    html,
    /<aside[^>]+aria-labelledby="content-preview-heading-hero"/,
  )
  assert.match(html, /id="content-preview-heading-hero"/)
})

test('Admin page: emailed token opens password form without automatic submission', () => {
  for (const state of ['login', 'admin']) {
    const html = renderPage(state, undefined, 'test-only-token')
    assert.match(html, /Set your admin password/)
    assert.match(html, /Confirm password/)
    assert.match(html, /Save password/)
    assert.doesNotMatch(html, /magic-link|test-only-token/)
  }
})

test('Password form scrubs bearer URL before Sentinel loads and rejects mismatched passwords locally', async () => {
  for (const matches of [false, true]) {
    const events: string[] = []
    const Form = loadComponent(
      'AdminAuthForm',
      {
        react: { ...React, useState: (value: unknown) => [value, () => {}] },
        '../lib/auth-client': {
          authClient: {
            resetPassword: async (body: { token: string }) => {
              events.push('client')
              assert.equal(body.token, 'test-token')
              return { data: {}, error: null }
            },
          },
        },
      },
      {
        FormData: class {
          get(key: string) {
            return key === 'password' || matches
              ? 'a-long-test-password'
              : 'mismatch'
          }
        },
        window: {
          history: {
            state: {},
            replaceState: (_state: unknown, _title: string, url: string) => {
              assert.equal(url, '/admin')
              events.push('scrub')
            },
          },
          location: { replace: () => events.push('redirect') },
        },
      },
    ) as React.FunctionComponent<any>
    const tree = Form({ token: 'test-token' }) as React.ReactElement<{
      children: React.ReactNode
    }>
    const form = React.Children.toArray(tree.props.children).find(
      (child) => React.isValidElement(child) && child.type === 'form',
    ) as React.ReactElement<React.FormHTMLAttributes<HTMLFormElement>>
    await form.props.onSubmit!({
      preventDefault() {},
      currentTarget: {},
    } as React.SubmitEvent<HTMLFormElement>)
    assert.deepEqual(events, matches ? ['scrub', 'client'] : [])
  }
})

test('Admin route retains setup token when URL scrubbing notifies the router', () => {
  let token: string | undefined = 'setup-test-token'
  let retained: string | undefined
  let component: React.FunctionComponent<any> | undefined
  const imports: Record<string, unknown> = {
    '../lib/server-logger.server': { logServerError },
    react: {
      useState: (initial: string | undefined) => {
        retained ??= initial
        return [retained]
      },
    },
    '@tanstack/react-router': {
      createFileRoute:
        () => (options: { component: React.FunctionComponent<any> }) => {
          component = options.component
          return {
            useSearch: () => ({ token }),
            useRouteContext: () => ({ adminPage: 'admin' }),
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
    '../lib/admin-auth': {},
    '../lib/security-headers': { securityHeaders },
    '../lib/content-store.server': {},
    '../components/ContentManager': {},
    '../components/AdminAuthForm': {},
  }
  runInNewContext(outputText, {
    exports: {},
    React,
    require: (name: string) => imports[name],
  })
  assert.ok(component)
  const before = component({}) as React.ReactElement<{ token: string }>
  token = undefined // router notification after history.replaceState
  const after = component({}) as React.ReactElement<{ token: string }>
  assert.equal(before.props.token, 'setup-test-token')
  assert.equal(after.props.token, 'setup-test-token')
  assert.equal(after.type, before.type)
})

test('Password setup shows confirmation only after the server accepts the password', async () => {
  for (const succeeds of [true, false]) {
    const state: unknown[] = []
    let cursor = 0
    const Form = loadComponent(
      'AdminAuthForm',
      {
        react: {
          ...React,
          useState: (initial: unknown) => {
            const index = cursor++
            if (!(index in state)) state[index] = initial
            return [
              state[index],
              (value: unknown) => {
                state[index] = value
              },
            ]
          },
        },
        '../lib/auth-client': {
          authClient: {
            resetPassword: async () => ({
              error: succeeds ? null : { status: 400 },
            }),
          },
        },
      },
      {
        FormData: class {
          get() {
            return 'a-long-test-password'
          }
        },
        window: { history: { state: {}, replaceState() {} } },
      },
    ) as React.FunctionComponent<any>
    const tree = Form({ token: 'test-token' }) as React.ReactElement<{
      children: React.ReactNode
    }>
    const form = React.Children.toArray(tree.props.children).find(
      (child) => React.isValidElement(child) && child.type === 'form',
    ) as React.ReactElement<React.FormHTMLAttributes<HTMLFormElement>>
    await form.props.onSubmit!({
      preventDefault() {},
      currentTarget: {},
    } as React.SubmitEvent<HTMLFormElement>)
    cursor = 0
    const html = renderToStaticMarkup(
      Form({ token: 'test-token' }) as React.ReactElement,
    )
    if (succeeds) {
      assert.match(html, /Password saved/)
      assert.match(html, /Continue to sign in/)
      assert.doesNotMatch(html, /<form/)
    } else {
      assert.match(html, /Unable to set this password/)
      assert.match(html, /<form/)
      assert.doesNotMatch(html, /Password saved/)
    }
  }
})
