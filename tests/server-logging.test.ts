import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import { ModuleKind, transpileModule } from 'typescript'

test('Server logging: structured, allowlisted diagnostics and no browser output', () => {
  const source = readFileSync(
    new URL('../src/lib/server-logger.server.ts', import.meta.url),
    'utf8',
  )
  const { outputText } = transpileModule(source, {
    compilerOptions: { module: ModuleKind.CommonJS },
  })
  for (const browser of [false, true]) {
    const errors: unknown[] = []
    const tables: unknown[] = []
    const exports: any = {}
    runInNewContext(outputText, {
      exports,
      ...(browser ? { window: {} } : {}),
      console: {
        error: (...args: unknown[]) => errors.push(args),
        table: (rows: unknown) => tables.push(rows),
      },
    })
    exports.logServerError('database.idle')
    exports.logServerError('private credential or unknown event')
    assert.deepEqual(
      errors,
      browser ? [] : [['Database idle connection failed.']],
    )
    assert.deepEqual(
      JSON.parse(JSON.stringify(tables)),
      browser
        ? []
        : [
            [
              {
                runtime: 'server',
                level: 'error',
                event: 'database.idle',
                message: 'Database idle connection failed.',
              },
            ],
          ],
    )
  }
})
