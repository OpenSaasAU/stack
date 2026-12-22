import { ValidationError } from '../lib/validation-error.js'

/** A `take` or `skip` a caller sent, or `undefined` when it sent none. */
export function pageBound(value: unknown, argument: string): number | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new ValidationError([
      `"${argument}" must be a whole number from 0 to ${Number.MAX_SAFE_INTEGER}.`,
    ])
  }
  return value
}

export function pageBoundSchema(description: string): Record<string, unknown> {
  return { type: 'integer', minimum: 0, description }
}
