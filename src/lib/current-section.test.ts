import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getCurrentSection } from './current-section.ts'

const sections = [
  { id: 'home', top: 0 },
  { id: 'work', top: 900 },
  { id: 'contact', top: 2200 },
]

test('tracks sections at the upper third of the viewport in either direction', () => {
  assert.equal(getCurrentSection(sections, 0, 600, 2800), 'home')
  assert.equal(getCurrentSection(sections, 699, 600, 2800), 'home')
  assert.equal(getCurrentSection(sections, 700, 600, 2800), 'work')
  assert.equal(getCurrentSection(sections, 2000, 600, 2800), 'contact')
  assert.equal(getCurrentSection(sections, 1000, 600, 2800), 'work')
})

test('selects a short final section at the bottom of the page', () => {
  assert.equal(getCurrentSection(sections, 1800, 600, 2400), 'contact')
})

test('does not jump to the last section on a page that fits the viewport', () => {
  assert.equal(getCurrentSection(sections, 0, 3000, 2800), 'home')
})
