/** Thrown when a procedure is defined without one of its required members. */
export class ProcedureDefinitionError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ProcedureDefinitionError'
  }
}
