import type { GraphQuery, PatternResult } from '@opensaas/stack-cli/graph'
import { checkRoots } from '../scripts/lib/import-rules.ts'

export const name = 'database-errors-imports-nothing'

export const description =
  'docs/topics/reading-and-writing-data.md: packages/core/src/lib/database-errors.ts has no runtime import of any kind, so the error classes stay out of a cycle with the surfaces that raise them. Type-only imports are erased and allowed.'

const MODULE = 'packages/core/src/lib/database-errors.ts'

export function query(graph: GraphQuery): PatternResult {
  return checkRoots(graph, [MODULE], {
    follow: () => false,
    breach: (edge) => `imports ${edge.specifier} at runtime (${edge.kind})`,
  })
}
