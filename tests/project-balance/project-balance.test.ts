import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  getRecommendation,
  initialBalance,
  updateBalance,
} from '../../src/lib/project-balance.ts'

test('Project balance: preserve time and budget after repeated scope round trips', () => {
  for (const scope of [24, 25, 26]) {
    const original = { scope, timeline: 40, budget: 60 + scope }
    let state = original
    for (let count = 0; count < 100; count++) {
      for (const value of [scope + 1, scope, scope - 1, scope]) {
        state = updateBalance(state, 'scope', value)
      }
      assert.deepEqual(state, original)
    }
  }
})

test('Project balance: keep sliders bounded and totals balanced across sequential changes', () => {
  let state = initialBalance
  for (const field of ['scope', 'timeline', 'budget'] as const) {
    for (const value of [0, 100, 25, 75, 50, -10, 110]) {
      state = updateBalance(state, field, value)
      assert.equal(state[field], Math.max(0, Math.min(100, value)))
      assert.equal(state.timeline + state.budget, state.scope + 100)
      assert.ok(
        Object.values(state).every((number) => number >= 0 && number <= 100),
      )
      assert.ok(getRecommendation(state).title)
    }
  }
})

test('Project balance: trade time against budget and increase resources for added scope', () => {
  assert.ok(
    updateBalance(initialBalance, 'timeline', 30).budget >
      initialBalance.budget,
  )
  assert.ok(
    updateBalance(initialBalance, 'budget', 65).timeline >
      initialBalance.timeline,
  )
  const bigger = updateBalance(initialBalance, 'scope', 45)
  assert.ok(
    bigger.timeline > initialBalance.timeline &&
      bigger.budget > initialBalance.budget,
  )
  assert.equal(getRecommendation(initialBalance).title, 'Start with an MVP.')
  assert.equal(
    getRecommendation({ scope: 10, timeline: 20, budget: 90 }).title,
    'Focus on the launch.',
  )
  assert.equal(
    getRecommendation({ scope: 10, timeline: 90, budget: 20 }).title,
    'Keep it lean.',
  )
  assert.equal(
    getRecommendation({ scope: 80, timeline: 90, budget: 90 }).title,
    'Build in clear phases.',
  )
})
