import type { OpenSaasConfig } from '@opensaas/stack-core'
import { isRelationshipField } from '@opensaas/stack-core/fields'
import type { AccessRoute, AccessRouteStep } from './access-report.js'
import { isRecord } from './access-report.js'

type Lists = OpenSaasConfig['lists']
type Session = Record<string, unknown> | null

interface WayIn {
  steps: AccessRouteStep[]
  namesTheRow: boolean
}

function valuesIn(held: unknown): unknown[] {
  if (Array.isArray(held)) return held.flatMap(valuesIn)
  if (isRecord(held)) return Object.values(held).flatMap(valuesIn)
  return (typeof held === 'string' && held !== '') || typeof held === 'number' ? [held] : []
}

function listed(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [value]
}

function comparesWith(condition: unknown, own: ReadonlySet<unknown>): boolean {
  if (!isRecord(condition)) return own.has(condition)
  return [condition.equals, ...listed(condition.in)].some((value) => own.has(value))
}

function waysThrough(
  lists: Lists,
  list: string,
  filter: unknown,
  own: ReadonlySet<unknown>,
): WayIn[] {
  if (!isRecord(filter)) return []
  return Object.entries(filter).flatMap(([key, condition]) => {
    if (key === 'AND' || key === 'OR') {
      return listed(condition).flatMap((branch) => waysThrough(lists, list, branch, own))
    }
    const field = lists[list]?.fields[key]
    if (!isRelationshipField(field)) {
      return comparesWith(condition, own) ? [{ steps: [{ list }], namesTheRow: key === 'id' }] : []
    }
    const [target] = field.ref.split('.')
    const related = isRecord(condition) ? condition.some : undefined
    return waysThrough(lists, target, related, own).map(({ steps, namesTheRow }) => ({
      steps: namesTheRow ? [{ list }] : [...steps, { list, through: key }],
      namesTheRow: false,
    }))
  })
}

const written = (route: AccessRoute) => JSON.stringify(route.steps)

/** The ways `filters` let the person holding `session` into `list`, each once and in a stable order. */
export function routesInto(
  lists: Lists,
  list: string,
  filters: readonly unknown[],
  session: Session,
  declared: boolean,
): AccessRoute[] {
  const own = new Set(valuesIn(session))
  const routes = filters
    .flatMap((filter) => waysThrough(lists, list, filter, own))
    .map(({ steps }) => ({ steps, declared }))
  return [...new Map(routes.map((route) => [written(route), route])).values()].sort(
    (a, b) => a.steps.length - b.steps.length || (written(a) < written(b) ? -1 : 1),
  )
}
