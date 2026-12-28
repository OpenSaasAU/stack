import type { GraphEdge, GraphQuery, PatternResult } from '@opensaas/stack-cli/graph'
import { checkRoots, isPackage, reachesModule, sourcesUnder } from '../scripts/lib/import-rules.ts'

export const name = 'core-no-react'

export const description =
  'Admin screens: no import chain from a shipped module of @opensaas/stack-core reaches react or react-dom, or a .tsx or .jsx file, whose JSX compiles to a react import.'

const REACT = ['react', 'react-dom']
const JSX_FILE = /\.[jt]sx$/

function breach(edge: GraphEdge): string | null {
  return isPackage(edge, REACT) ? `reaches ${edge.package}` : null
}

function breachFile(file: string): string | null {
  return JSX_FILE.test(file) ? `reaches ${file}, whose JSX compiles to a react import` : null
}

export function query(graph: GraphQuery): PatternResult {
  return checkRoots(graph, sourcesUnder(graph, 'packages/core/src/'), {
    follow: reachesModule,
    breach,
    breachFile,
  })
}
