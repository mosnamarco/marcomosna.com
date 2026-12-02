import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { getSchema } from 'better-auth/db'

test('Auth schema: match Better Auth fields, serial IDs, and relations in Prisma', () => {
  const schema = getSchema({
    advanced: { database: { generateId: 'serial' } },
    rateLimit: { storage: 'database' },
  })
  const source = readFileSync(
    new URL('../../src/prisma/schema.prisma', import.meta.url),
    'utf8',
  )
  const models = [...source.matchAll(/model (\w+) \{([^}]+)\}/g)]
  for (const [, name, body] of models) {
    assert.ok(
      body.includes(`@@map("${name.toLowerCase()}")`),
      `${name} must map to a lowercase table`,
    )
  }
  for (const [modelName, table] of Object.entries(schema)) {
    const model = models.find(
      (candidate) => candidate[1].toLowerCase() === modelName.toLowerCase(),
    )
    assert.ok(model, `Missing auth model: ${modelName}`)
    assert.match(model[2], /id\s+Int\s+@id\s+@default\(autoincrement\(\)\)/)
    for (const [name, attribute] of Object.entries(table.fields)) {
      const field = model[2]
        .split('\n')
        .find((line) => line.trim().startsWith(`${name} `))
      assert.ok(field, `Missing ${model[1]}.${name}`)
      const expected = attribute.bigint
        ? 'BigInt'
        : attribute.references
          ? 'Int'
          : {
              string: 'String',
              boolean: 'Boolean',
              date: 'DateTime',
              number: 'Int',
            }[attribute.type as string]
      if (expected)
        assert.match(field, new RegExp(`\\s${expected}(?:\\s|\\?|$)`))
      if (attribute.required)
        assert.ok(
          !field.split(/\s+/).includes(`${expected}?`),
          `${model[1]}.${name}`,
        )
      if (attribute.unique) assert.match(field, /@unique/)
    }
  }
  assert.match(
    models.find((model) => model[1] === 'Post')![2],
    /authorId\s+Int\s/,
  )
})
