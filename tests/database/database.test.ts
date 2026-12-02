import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createDatabasePool } from '../../src/lib/database.ts'

test('Database pool: withhold arbitrary error messages and codes', async () => {
  const pool = createDatabasePool('postgresql://localhost/test')
  const messages: unknown[][] = []
  const original = console.error
  try {
    console.error = (...args) => messages.push(args)
    pool.emit(
      'error',
      Object.assign(new Error('private query result: test-only-secret'), {
        code: 'private-diagnostic-value',
      }),
    )
  } finally {
    console.error = original
    await pool.end()
  }
  assert.deepEqual(messages, [['Database idle connection failed.']])
})

test('Database pool: redact query parameter credentials, including encoded values', async () => {
  const pool = createDatabasePool(
    'postgresql://localhost/test?user=audit-user&password=fake%40password',
  )
  const messages: unknown[][] = []
  const original = console.error
  try {
    console.error = (...args) => messages.push(args)
    pool.emit('error', new Error('audit-user fake@password fake%40password'))
  } finally {
    console.error = original
    await pool.end()
  }
  assert.equal(JSON.stringify(messages).includes('audit-user'), false)
  assert.equal(JSON.stringify(messages).includes('password'), false)
})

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
      first.emit(
        'error',
        Object.assign(new Error('Connection terminated unexpectedly'), {
          code: 'ECONNRESET',
        }),
      )
      first.emit(
        'error',
        new Error('password authentication failed for user "example"'),
      )
    } finally {
      console.error = original
    }
    assert.deepEqual(messages, [
      ['Database idle connection failed.'],
      ['Database idle connection failed.'],
      ['Database idle connection failed.'],
    ])
  } finally {
    await Promise.all([first.end(), second.end()])
  }
})
