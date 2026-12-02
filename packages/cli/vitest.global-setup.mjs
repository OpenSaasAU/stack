import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { assertDistFresh } from '../../scripts/lib/dist-freshness.mjs'

const packageRoot = path.dirname(fileURLToPath(import.meta.url))
const packagesRoot = path.resolve(packageRoot, '..')

export default function setup() {
  assertDistFresh(
    ['cli', 'core', 'rag', 'storage', 'tiptap'].map((name) => path.join(packagesRoot, name)),
  )
}
