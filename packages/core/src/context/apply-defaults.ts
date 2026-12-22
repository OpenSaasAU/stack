import type { FieldConfig } from '../config/types.js'

/**
 * Fills a field's `defaultValue` into `resolvedData` for CREATE when the field
 * was omitted, run after resolveInput hooks and before validation. Shared by
 * the top-level create path (Hook Pipeline) and the nested-relation create path.
 *
 * Prisma only realises `defaultValue` as `@default(...)` at the database write,
 * which is after this pipeline's validation phase — so without this, a
 * required field with a default (e.g. `select({ validation: { isRequired: true },
 * defaultValue: 'X' })`) fails `isRequired` on an omitted input. See issue #615.
 */
export function applyCreateDefaults(
  resolvedData: Record<string, unknown>,
  fieldConfigs: Record<string, FieldConfig>,
  /**
   * Populated (if supplied) with every field key this call actually filled —
   * i.e. the caller and every `resolveInput` hook left it `undefined`, and
   * this function alone supplied the value. Field-level `create` access gates
   * what the caller sent (ADR-0075), so the write pipeline does not run a
   * field's rule over these keys.
   */
  defaultedFields?: Set<string>,
): Record<string, unknown> {
  for (const [fieldKey, fieldConfig] of Object.entries(fieldConfigs)) {
    if (fieldConfig.virtual) continue
    if (fieldKey === 'id') continue
    if (fieldConfig.type === 'relationship') continue
    if (!('defaultValue' in fieldConfig) || fieldConfig.defaultValue === undefined) continue

    if (resolvedData[fieldKey] !== undefined) continue

    const defaultValue = fieldConfig.defaultValue

    if (isNowSentinel(defaultValue)) continue

    resolvedData[fieldKey] = cloneDefault(defaultValue)
    defaultedFields?.add(fieldKey)
  }

  return resolvedData
}

export function cloneDefault<T>(value: T): T {
  if (Array.isArray(value)) return structuredClone(value)
  if (
    typeof value === 'object' &&
    value !== null &&
    Object.getPrototypeOf(value) === Object.prototype
  ) {
    return structuredClone(value)
  }
  return value
}

export function isNowSentinel(value: unknown): boolean {
  return (
    typeof value === 'object' &&
    value !== null &&
    'kind' in value &&
    (value as { kind: unknown }).kind === 'now'
  )
}
