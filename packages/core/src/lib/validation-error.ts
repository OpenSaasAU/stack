export class ValidationError extends Error {
  public errors: string[]
  public fieldErrors: Record<string, string>

  constructor(errors: string[], fieldErrors: Record<string, string> = {}) {
    super(`Validation failed: ${errors.join(', ')}`)
    this.name = 'ValidationError'
    this.errors = errors
    this.fieldErrors = fieldErrors
  }
}

/**
 * A write refused because it names `fieldName`, either because the session
 * may not write that field or because the list has no such field. The admin's
 * action path answers both alike, so a caller cannot tell a denied field from
 * an unknown one (ADR-0053).
 */
export class FieldWriteRefusedError extends ValidationError {
  readonly operation: string
  readonly fieldName: string

  constructor(operation: string, fieldName: string, message: string) {
    super([message])
    this.name = 'FieldWriteRefusedError'
    this.operation = operation
    this.fieldName = fieldName
  }
}
