import path from 'node:path'
import ts from 'typescript'
import { expect, test } from 'vitest'

const cliRoot = path.resolve(import.meta.dirname, '../..')

function programFiles(configFile: string): string[] {
  const parsed = ts.getParsedCommandLineOfConfigFile(configFile, undefined, {
    ...ts.sys,
    onUnRecoverableConfigFileDiagnostic: (diagnostic) => {
      throw new Error(ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'))
    },
  })
  if (!parsed) throw new Error(`Cannot read ${configFile}`)
  const program = ts.createProgram(parsed.fileNames, parsed.options)
  return program.getSourceFiles().map((file) => path.relative(cliRoot, file.fileName))
}

test('the patterns typecheck covers the stack patterns and the fixture patterns', () => {
  const files = programFiles(path.join(cliRoot, 'tsconfig.patterns.json'))
  expect(files).toEqual(
    expect.arrayContaining([
      '../../patterns/client-server.ts',
      'tests/graph/fixtures/patterns/client-builtins.ts',
      'tests/graph/fixtures/patterns/server-actions.ts',
      'tests/graph/fixtures/patterns/helpers/walk.ts',
      'src/graph/index.ts',
    ]),
  )
  expect(files.some((file) => file.startsWith('dist/'))).toBe(false)
})
