import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import ts from 'typescript'

for (const file of [
  'ContentManager',
  'InquiryEmailEditor',
  'EmailMessageEditor',
]) {
  test(`Readability: ${file} separates functions and keeps async workflows outside JSX`, () => {
    const text = readFileSync(
      new URL(`../src/components/${file}.tsx`, import.meta.url),
      'utf8',
    )
    const source = ts.createSourceFile(
      `${file}.tsx`,
      text,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    )
    const failures: string[] = []
    function visit(node: ts.Node) {
      if (ts.isBlock(node) || ts.isSourceFile(node)) {
        for (let i = 1; i < node.statements.length; i++) {
          const previous = node.statements[i - 1]
          const current = node.statements[i]
          if (
            ts.isFunctionDeclaration(previous) ||
            ts.isFunctionDeclaration(current)
          ) {
            const gap = text.slice(previous.end, current.getStart(source))
            if (!/\n\s*\n/.test(gap))
              failures.push(
                `Separate functions at line ${source.getLineAndCharacterOfPosition(current.getStart(source)).line + 1}`,
              )
          }
        }
      }
      if (ts.isJsxAttribute(node) && node.name.getText(source) === 'onSubmit') {
        const expression =
          node.initializer && ts.isJsxExpression(node.initializer)
            ? node.initializer.expression
            : undefined
        if (
          expression &&
          ts.isArrowFunction(expression) &&
          expression.modifiers?.some(
            (modifier) => modifier.kind === ts.SyntaxKind.AsyncKeyword,
          )
        ) {
          failures.push('Move the async submit workflow into a named handler')
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(source)
    assert.deepEqual(failures, [])
  })
}
