import { spawnSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { expect, test } from 'vitest'

const RECORD_LOADS = `
import { registerHooks } from 'node:module'
registerHooks({
  resolve(specifier, context, nextResolve) {
    const source = specifier.startsWith('./') ? specifier.replace(/\\.js$/, '.ts') : specifier
    const resolved = nextResolve(source, context)
    console.log(resolved.url)
    return resolved
  },
})
`

test('the scenarios entry point loads no module but its own and node builtins', () => {
  const folder = pathToFileURL(import.meta.dirname).href
  const hook = `data:text/javascript,${encodeURIComponent(RECORD_LOADS)}`
  const result = spawnSync(
    process.execPath,
    ['--import', hook, '--input-type=module', '--eval', `await import('${folder}/index.ts')`],
    { encoding: 'utf-8' },
  )
  expect(result.status, result.stderr).toBe(0)
  const loaded = result.stdout.trim().split('\n')
  expect(loaded).toContain(`${folder}/run.ts`)
  expect(loaded.filter((url) => !/^(node|data):/.test(url) && !url.startsWith(folder))).toEqual([])
})
