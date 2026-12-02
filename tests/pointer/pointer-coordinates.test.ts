import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  clearPointerCoordinates,
  setPointerCoordinates,
} from '../../src/lib/pointer-coordinates.ts'

test('Pointer tracking: store viewport coordinates and remove them on cleanup', () => {
  const properties = new Map<string, string>()
  const style = {
    setProperty: (name: string, value: string) => properties.set(name, value),
    removeProperty: (name: string) => {
      const previousValue = properties.get(name) ?? ''
      properties.delete(name)
      return previousValue
    },
  }

  setPointerCoordinates(style, {
    clientX: 128.5,
    clientY: 64,
    pointerType: 'mouse',
  })
  assert.deepEqual(
    [...properties],
    [
      ['--pointer-x', '128.5px'],
      ['--pointer-y', '64px'],
    ],
  )

  clearPointerCoordinates(style)
  assert.deepEqual([...properties], [])
})

test('Pointer tracking: ignore touch events', () => {
  const properties = new Map<string, string>()
  const style = {
    setProperty: (name: string, value: string) => properties.set(name, value),
  }

  setPointerCoordinates(style, {
    clientX: 128.5,
    clientY: 64,
    pointerType: 'mouse',
  })
  setPointerCoordinates(style, {
    clientX: 300,
    clientY: 200,
    pointerType: 'touch',
  })
  assert.deepEqual(
    [...properties],
    [
      ['--pointer-x', '128.5px'],
      ['--pointer-y', '64px'],
    ],
  )
})
