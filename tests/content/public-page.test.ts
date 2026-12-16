import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { JsxEmit, ModuleKind, transpileModule } from 'typescript'

test('Public page: unavailable content shows recovery links without old projects or scroll effects', () => {
  let Component: React.ComponentType = () => null
  const effects: Array<() => unknown> = []
  const imports: Record<string, unknown> = {
    react: {
      ...React,
      useEffect: (effect: () => unknown) => effects.push(effect),
    },
    '@tanstack/react-router': {
      Link: 'a',
      createFileRoute: () => (options: { component: React.ComponentType }) => {
        Component = options.component
        return { useLoaderData: () => null, useNavigate: () => () => {} }
      },
    },
    'lucide-react': { FolderOpen: 'svg', MessageCircle: 'svg' },
    '../components/SelectedWork': {},
    '../components/PortraitImage': {},
    '../components/ContactSection': {},
    '../components/HeroBackdrop': {},
    '../lib/current-section': {},
    '../lib/content-functions': {},
  }
  const source = readFileSync(
    new URL('../../src/routes/index.tsx', import.meta.url),
    'utf8',
  )
  runInNewContext(
    transpileModule(source, {
      compilerOptions: { module: ModuleKind.CommonJS, jsx: JsxEmit.React },
    }).outputText,
    {
      exports: {},
      React,
      require: (name: string) => {
        assert.ok(name in imports)
        return imports[name]
      },
    },
  )
  const html = renderToStaticMarkup(React.createElement(Component))
  assert.match(html, /Portfolio temporarily unavailable/)
  assert.match(html, /href="\/"/)
  assert.match(html, /mailto:hello@marcomosna.com/)
  assert.doesNotMatch(html, /SalesThread|Morph|Poptastic/)
  for (const effect of effects) assert.equal(effect(), undefined)
})
