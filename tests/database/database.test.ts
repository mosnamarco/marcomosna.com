import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createDatabasePool } from '../../src/lib/database.ts'

test('Database pool: reject missing configuration without exposing credentials', () => {
  for (const value of [undefined, '', '   ']) {
    assert.throws(() => createDatabasePool(value), {
      message: 'Database connection not configured.',
    })
  }
})

test('Database pool: isolate requests, bound connections, and sanitize idle errors', async () => {
  const connection = 'postgresql://example:example@localhost:5432/example'
  const first = createDatabasePool(` ${connection} `)
  const second = createDatabasePool(connection)
  try {
    assert.notEqual(first, second)
    assert.equal(first.options.connectionString, connection)
    assert.equal(first.options.connectionTimeoutMillis, 5000)
    assert.equal(first.options.max, 5)
    const messages: unknown[][] = []
    const original = console.error
    try {
      console.error = (...args) => messages.push(args)
      first.emit('error', new Error(connection))
    } finally {
      console.error = original
    }
    assert.deepEqual(messages, [['Database idle connection failed.']])
  } finally {
    await Promise.all([first.end(), second.end()])
  }
})
