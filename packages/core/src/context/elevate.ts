import type { AccessContext } from '../access/types.js'
import { deriveContext } from './derived-context.js'
import { ENGINE_FACE } from './engine-context.js'

/** Thrown by {@link elevate} for anything but the `context` a hook or an access rule was handed. */
export class ElevateContextError extends Error {
  constructor() {
    super(
      'elevate() takes the context a hook or an access rule is handed. ' +
        'Anywhere else, call context.sudo().',
    )
    this.name = 'ElevateContextError'
  }
}

/**
 * The `context` of a hook or an access rule, with its access decisions
 * bypassed: `sudo()` for the two places that have no `sudo()`.
 *
 * Its reads and writes stay in the transaction the hook runs in, so it sees
 * rows that are not committed yet, its writes roll back with the caller's, and
 * `forUpdate()` works wherever it works on `context.db`. The session is
 * unchanged, and hooks and validation still run.
 *
 * Use it for an integrity check that must count rows the caller cannot see, or
 * to resolve the ids an access rule scopes by.
 *
 * @throws {ElevateContextError} for the `StackContext` an application holds, which has `sudo()`.
 *
 * @example Refuse a delete while any dependant exists, seen or not
 * ```typescript
 * import { elevate } from '@opensaas/stack-core'
 *
 * const hooks = {
 *   validate: async ({ operation, item, context, addValidationError }) => {
 *     if (operation !== 'delete') return
 *     const tasks = elevate(context).db.Task
 *     const open = await tasks.where({ project: { some: { id: { equals: item.id } } } }).first()
 *     if (open) addValidationError('This project still has tasks')
 *   },
 * }
 * ```
 */
export function elevate<DB>(context: AccessContext<DB>): AccessContext<DB>
export function elevate(context: AccessContext): AccessContext {
  const config = context._config
  if (config === undefined || ENGINE_FACE in context) throw new ElevateContextError()

  return deriveContext(context, config, { _isSudo: true })
}
