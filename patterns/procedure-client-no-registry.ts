import type { GraphQuery, PatternResult } from '@opensaas/stack-cli/graph'
import { checkRoots } from '../scripts/lib/import-rules.ts'

export const name = 'procedure-client-no-registry'

export const description =
  'MCP and procedures: the procedure browser client imports types only, apart from the codes module, and the codes module has no runtime import at all. Every other runtime import, of any kind, is a breach.'

const CLIENT = 'packages/core/src/procedures/client.ts'
const CODES = 'packages/core/src/procedures/codes.ts'

const ALLOWED: ReadonlyMap<string, readonly string[]> = new Map([
  [CLIENT, [CODES]],
  [CODES, []],
])

export function query(graph: GraphQuery): PatternResult {
  return checkRoots(graph, [CLIENT, CODES], {
    follow: (edge) => edge.to !== null && ALLOWED.has(edge.to),
    breach: (edge, from) =>
      edge.to !== null && ALLOWED.get(from)?.includes(edge.to) === true
        ? null
        : `imports ${edge.specifier} at runtime (${edge.kind}); only types and the codes module are allowed`,
  })
}
