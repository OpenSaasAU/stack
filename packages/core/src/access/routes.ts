import type { AccessControl, PrismaFilter, Session } from './types.js'

const DECLARED_ROUTES: unique symbol = Symbol.for('opensaas.declared-routes.v1')

/** The ways a session gets into a list, each written as the access filter that would let it in. */
export type DeclaredRoutes<
  T = Record<string, unknown>,
  TRelation extends PropertyKey = never,
> = (args: { session: Session | null }) => readonly PrismaFilter<T, TRelation>[]

/**
 * Say how a person gets to the rows a rule lets through, for a rule that reads the
 * database and so cannot show it. `opensaas graph access` publishes the routes, marked
 * as declared. They never decide access: the rule answers alone. Check them against
 * it with `checkRoutes` from `@opensaas/stack-core/testing`.
 *
 * @example Comments on the posts you wrote
 * ```typescript
 * query: withRoutes(
 *   async ({ session, context }) => ({ postId: { in: await myPostIds(session, context) } }),
 *   ({ session }) =>
 *     session ? [{ post: { some: { authorId: { equals: session.userId } } } }] : [],
 * )
 * ```
 */
export function withRoutes<T = Record<string, unknown>, TRelation extends PropertyKey = never>(
  rule: AccessControl<T, TRelation>,
  routes: DeclaredRoutes<T, TRelation>,
): AccessControl<T, TRelation> {
  const declared: AccessControl<T, TRelation> = (args) => rule(args)
  return Object.defineProperty(declared, DECLARED_ROUTES, { value: routes })
}

/** What {@link withRoutes} was given for `rule`, or undefined when its author declared none. */
export function declaredRoutesOf(
  rule: unknown,
): ((args: { session: unknown }) => unknown) | undefined {
  if (typeof rule !== 'function') return undefined
  const routes: unknown = Reflect.get(rule, DECLARED_ROUTES)
  if (typeof routes !== 'function') return undefined
  return (args) => Reflect.apply(routes, undefined, [args])
}
