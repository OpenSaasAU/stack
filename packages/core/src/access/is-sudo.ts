/**
 * Whether `context` was elevated with `sudo()`: true on a `sudo()` context and
 * on every hook, access rule and transaction context derived from one, false
 * otherwise.
 *
 * @example
 * ```typescript
 * import { isSudo } from '@opensaas/stack-core'
 *
 * const hooks = {
 *   validate: ({ context, addValidationError }) => {
 *     if (isSudo(context)) return
 *     addValidationError('Only a system write may do this')
 *   },
 * }
 * ```
 */
export function isSudo(context: { readonly _isSudo: boolean }): boolean {
  return context._isSudo
}
