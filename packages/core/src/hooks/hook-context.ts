import type { AccessContext } from '../access/types.js'
import type { HookContextKind } from '../config/types.js'
import { ValidationError } from '../lib/validation-error.js'

export type HookContextValues = Readonly<Record<string, unknown>>

const NO_HOOK_CONTEXT: HookContextValues = Object.freeze({})

/** What the write `context` belongs to told its hooks. */
export function hookContextOf(context: AccessContext): HookContextValues {
  return context._hookContext ?? NO_HOOK_CONTEXT
}

/** The `hookContext` a write was called with, checked against what its list declares. */
export function readHookContext(
  sent: unknown,
  declared: Record<string, HookContextKind> | undefined,
  write: string,
): HookContextValues {
  if (sent === undefined) return NO_HOOK_CONTEXT
  if (typeof sent !== 'object' || sent === null || Array.isArray(sent)) {
    throw new ValidationError([`${write} takes \`hookContext\` as an object.`], {})
  }

  const values: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(sent)) {
    if (value === undefined) continue
    const kind = declared !== undefined && Object.hasOwn(declared, key) ? declared[key] : undefined
    if (kind === undefined) {
      throw new ValidationError(
        [
          `${write}: the list declares no \`hookContext.${key}\`. Add it to the list's hookContext.`,
        ],
        {},
      )
    }
    if (typeof value !== kind) {
      throw new ValidationError([`${write}: \`hookContext.${key}\` must be a ${kind}.`], {})
    }
    values[key] = value
  }
  return Object.keys(values).length === 0 ? NO_HOOK_CONTEXT : Object.freeze(values)
}
