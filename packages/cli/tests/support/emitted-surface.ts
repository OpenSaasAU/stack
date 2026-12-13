import ts from 'typescript'

export function parseErrors(name: string, source: string): string[] {
  const result = ts.transpileModule(source, {
    fileName: `${name}.tsx`,
    reportDiagnostics: true,
    compilerOptions: {
      target: ts.ScriptTarget.ESNext,
      jsx: ts.JsxEmit.Preserve,
      isolatedModules: true,
    },
  })
  return (result.diagnostics ?? []).map((d) => ts.flattenDiagnosticMessageText(d.messageText, ' '))
}

export function listsProperty(source: string): string | null {
  const file = ts.createSourceFile('config.tsx', source, ts.ScriptTarget.ESNext, true)
  let found: string | null = null

  const visit = (node: ts.Node): void => {
    if (
      ts.isPropertyAssignment(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === 'lists' &&
      ts.isObjectLiteralExpression(node.initializer)
    ) {
      found = node.initializer.getText(file).slice(1, -1)
    }
    ts.forEachChild(node, visit)
  }
  visit(file)

  return found
}

export function entryCount(body: string): number {
  const file = ts.createSourceFile('lists.tsx', `({${body}})`, ts.ScriptTarget.ESNext, true)
  let count = 0
  const visit = (node: ts.Node): void => {
    if (ts.isObjectLiteralExpression(node) && count === 0) count = node.properties.length
    else ts.forEachChild(node, visit)
  }
  ts.forEachChild(file, visit)
  return count
}
