import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getAuthBaseURL } from '../../src/lib/auth-url.ts'

test('Auth URL in development: default to localhost and accept configured local ports', () => {
  assert.equal(getAuthBaseURL(undefined, false), 'http://localhost:5173/')
  assert.equal(
    getAuthBaseURL('http://localhost:8787', false),
    'http://localhost:8787/',
  )
  for (const host of ['localhost', '127.0.0.1', '[::1]', 'app.localhost']) {
    assert.equal(
      getAuthBaseURL(`http://${host}:5173`, false),
      `http://${host}:5173/`,
    )
  }
})

test('Auth URL in production: require HTTPS and reject localhost', () => {
  assert.equal(
    getAuthBaseURL(' https://example.com ', true),
    'https://example.com/',
  )
  for (const value of [
    undefined,
    ' ',
    'http://example.com',
    'http://localhost:8787',
    'https://localhost',
    'https://localhost.',
    'https://app.localhost',
    'https://127.0.0.2',
    'https://[::1]',
  ]) {
    assert.throws(() => getAuthBaseURL(value, true))
  }
})

test('Auth URL validation: reject malformed URLs, remote HTTP, and embedded credentials', () => {
  for (const value of [
    'invalid',
    '/relative',
    'ftp://localhost',
    'http://localhost.example.com',
    'http://127.example.com',
    'https://user:secret@example.com',
  ]) {
    assert.throws(
      () => getAuthBaseURL(value, false),
      (error: Error) => {
        assert.ok(!error.message.includes(value))
        return true
      },
    )
  }
})
