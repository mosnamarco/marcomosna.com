import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getAuthBaseURL } from './auth-url.ts'

test('development defaults to localhost and accepts configured local ports', () => {
  assert.equal(getAuthBaseURL(undefined, false), 'http://localhost:5173/')
  for (const host of ['localhost', '127.0.0.1', '[::1]', 'app.localhost']) {
    assert.equal(
      getAuthBaseURL(`http://${host}:5173`, false),
      `http://${host}:5173/`,
    )
  }
})

test('production requires a configured HTTPS URL outside localhost', () => {
  assert.equal(
    getAuthBaseURL(' https://example.com ', true),
    'https://example.com/',
  )
  for (const value of [
    undefined,
    ' ',
    'http://example.com',
    'https://localhost',
    'https://localhost.',
    'https://app.localhost',
    'https://127.0.0.2',
    'https://[::1]',
  ]) {
    assert.throws(() => getAuthBaseURL(value, true))
  }
})

test('invalid URLs, remote HTTP, and credentials are rejected without disclosure', () => {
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
