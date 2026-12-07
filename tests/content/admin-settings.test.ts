import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { JsxEmit, ModuleKind, transpileModule } from 'typescript'
import * as React from 'react'
import { defaultContent } from '../../src/data/default-content.ts'
import {
  contentForSection,
  mergeSavedSection,
} from '../../src/lib/admin-content.ts'

test('Admin settings: save only the selected section and preserve other drafts and server revisions', () => {
  const saved = structuredClone(defaultContent)
  const draft = structuredClone(saved)
  draft.header.caption = 'Unsaved hero caption'
  draft.projects[0].title = 'Unsaved project title'
  const hero = contentForSection(draft, saved, 'hero')
  assert.equal(hero.header.caption, draft.header.caption)
  assert.equal(hero.projects[0].title, saved.projects[0].title)
  const persistedHero = { ...hero, revision: saved.revision + 1 }
  const merged = mergeSavedSection(draft, persistedHero, 'hero')
  assert.equal(merged.projects[0].title, 'Unsaved project title')
  assert.equal(merged.revision, persistedHero.revision)
  const projects = contentForSection(merged, persistedHero, 'projects')
  assert.equal(projects.header.caption, 'Unsaved hero caption')
  assert.equal(projects.projects[0].title, 'Unsaved project title')
  assert.equal(projects.revision, persistedHero.revision)
  const changedHero = {
    ...merged,
    header: { ...merged.header, caption: 'Another unsaved caption' },
  }
  assert.equal(
    mergeSavedSection(changedHero, { ...projects, revision: 2 }, 'projects')
      .header.caption,
    'Another unsaved caption',
  )
})

test('Settings tabs: linked semantics, one tab stop, manual arrow/Home/End navigation', () => {
  const moduleExports: any = {}
  runInNewContext(
    transpileModule(
      readFileSync(
        new URL('../../src/components/SettingsTabs.tsx', import.meta.url),
        'utf8',
      ),
      { compilerOptions: { module: ModuleKind.CommonJS, jsx: JsxEmit.React } },
    ).outputText,
    { exports: moduleExports, React },
  )
  const changes: string[] = []
  const tree = moduleExports.default({
    id: 'admin-settings',
    label: 'Admin settings',
    value: 'hero',
    items: [
      { id: 'hero', label: 'Hero' },
      { id: 'projects', label: 'Projects', dirty: true },
      { id: 'email', label: 'Email' },
    ],
    onChange: (value: string) => changes.push(value),
  })
  assert.equal(tree.props.role, 'tablist')
  const tabs = React.Children.toArray(
    tree.props.children,
  ) as React.ReactElement<any>[]
  assert.deepEqual(
    tabs.map((tab) => tab.props.tabIndex),
    [0, -1, -1],
  )
  assert.equal(tabs[1].props['aria-controls'], 'admin-settings-panel-projects')
  assert.equal(tabs[0].props['aria-selected'], true)
  let focused = -1
  let prevented = false
  const nodes = tabs.map((_, index) => ({
    focus: () => {
      focused = index
    },
  }))
  const key = (index: number, pressed: string) =>
    tabs[index].props.onKeyDown({
      key: pressed,
      preventDefault: () => {
        prevented = true
      },
      currentTarget: { parentElement: { querySelectorAll: () => nodes } },
    })
  key(0, 'ArrowLeft')
  assert.equal(focused, 2)
  key(2, 'ArrowRight')
  assert.equal(focused, 0)
  key(1, 'Home')
  assert.equal(focused, 0)
  key(0, 'End')
  assert.equal(focused, 2)
  assert.equal(prevented, true)
  assert.deepEqual(changes, [])
  tabs[1].props.onClick()
  assert.deepEqual(changes, ['projects'])
})
