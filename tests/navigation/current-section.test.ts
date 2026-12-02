import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getCurrentSection } from '../../src/lib/current-section.ts'

const sections = [
  { id: 'home', top: 0 },
  { id: 'work', top: 900 },
  { id: 'contact', top: 2200 },
]

test('Section navigation: track the section at the upper third while scrolling either direction', () => {
  assert.equal(getCurrentSection(sections, 0, 600, 2800), 'home')
  assert.equal(getCurrentSection(sections, 699, 600, 2800), 'home')
  assert.equal(getCurrentSection(sections, 700, 600, 2800), 'work')
  assert.equal(getCurrentSection(sections, 2000, 600, 2800), 'contact')
  assert.equal(getCurrentSection(sections, 1000, 600, 2800), 'work')
})

test('Section navigation: select a short final section at the bottom of the page', () => {
  assert.equal(getCurrentSection(sections, 1800, 600, 2400), 'contact')
})

test('Section navigation: avoid selecting the last section when the page fits the viewport', () => {
  assert.equal(getCurrentSection(sections, 0, 3000, 2800), 'home')
})
