import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getPasswordConfirmationError } from '../../src/lib/password-confirmation.ts'

test('Password confirmation: require an exact match and clear the error after correction', () => {
  assert.equal(getPasswordConfirmationError('Password123', ''), '')
  assert.equal(
    getPasswordConfirmationError('Password123', 'password123'),
    'Passwords do not match.',
  )
  assert.equal(
    getPasswordConfirmationError('Password123', 'Password123 '),
    'Passwords do not match.',
  )
  assert.equal(getPasswordConfirmationError('Password123', 'Password123'), '')
  assert.equal(
    getPasswordConfirmationError('Changed123', 'Password123'),
    'Passwords do not match.',
  )
})
