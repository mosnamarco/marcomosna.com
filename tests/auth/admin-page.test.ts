import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import * as React from 'react'
import * as ReactDOM from 'react-dom'
import * as Motion from 'motion/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { JsxEmit, ModuleKind, transpileModule } from 'typescript'
import { getAdminPageState } from '../../src/lib/admin-auth.ts'
import { securityHeaders } from '../../src/lib/security-headers.ts'
import { defaultContent } from '../../src/data/default-content.ts'
import * as contentHelpers from '../../src/lib/content.ts'
import * as mediaHelpers from '../../src/lib/media.ts'
import * as adminContent from '../../src/lib/admin-content.ts'
import * as stagedImages from '../../src/lib/staged-images.ts'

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

const PortraitImage = loadComponent('PortraitImage', { react: React })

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
  'motion/react': Motion,
  './AnimatedDetails': loadComponent('AnimatedDetails', {
    react: React,
    'react-dom': ReactDOM,
    'motion/react': Motion,
  }),
  './SectionDivider': loadComponent('SectionDivider', {}),
  './InquiryEmailEditor': () =>
    React.createElement('section', null, 'Inquiry confirmation email'),
  './ProjectCard': loadComponent('ProjectCard', {
    './FallbackImage': loadComponent('FallbackImage', { react: React }),
  }),
  './PortraitImage': PortraitImage,
  '../lib/content': contentHelpers,
  '../lib/content-functions': {},
}
const ContentManager = loadComponent('ContentManager', contentManagerImports)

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
        'motion/react': { ...Motion, useReducedMotion: () => false },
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
    '../components/Turnstile': loadComponent('Turnstile', { react: React }),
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
  assert.match(html, /<button[^>]*disabled=""[^>]*>Send login link/)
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
