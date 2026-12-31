export class ValidationError extends Error {
  public errors: string[]
  public fieldErrors: Record<string, string>
  /** The distinct codes the `validate` hooks passed to `addValidationError`, for server code to branch on. */
  public readonly codes: readonly string[]

  constructor(
    errors: string[],
    fieldErrors: Record<string, string> = {},
    codes: readonly string[] = [],
  ) {
    super(`Validation failed: ${errors.join(', ')}`)
    this.name = 'ValidationError'
    this.errors = errors
    this.fieldErrors = fieldErrors
    this.codes = [...new Set(codes)]
  }
}

/**
 * A mistake in the calling code, such as a filter on a field the list doesn't have. Its message
 * is written for a developer: report it, and show a person something general. A
 * `ValidationError` that is not one of these carries the words of a `validate` hook or a
 * field's own rule, which are meant to be shown.
 */
export class UsageError extends ValidationError {
  constructor(errors: string[], fieldErrors: Record<string, string> = {}) {
    super(errors, fieldErrors)
    this.name = 'UsageError'
  }
}

/**
 * A write refused because it names `fieldName`, either because the session
 * may not write that field or because the list has no such field. The admin's
 * action path answers both alike, so a caller cannot tell a denied field from
 * an unknown one (ADR-0053).
 */
export class FieldWriteRefusedError extends UsageError {
  readonly operation: string
  readonly fieldName: string

  constructor(operation: string, fieldName: string, message: string) {
    super([message])
    this.name = 'FieldWriteRefusedError'
    this.operation = operation
    this.fieldName = fieldName
  }
}
