export type ConfigRefusalReason =
  | 'index-sort'
  | 'id-field-on-singleton'
  | 'unknown-id-field'
  | 'duplicate-extension-pack'
  | 'invalid-extension-name'
  | 'invalid-extension-source'
  | 'undeclared-extension-pack'
  | 'many-to-many'
  | 'foreign-key-on-both-sides'
  | 'non-owning-side-nullability'
  | 'non-owning-side-index'
  | 'non-owning-side-referential-action'
  | 'set-null-on-required-relation'
  | 'self-referencing-field'
  | 'inverse-mismatch'
  | 'composite-keyed-target'
  | 'reserved-field-name'
  | 'foreign-key-column-collision'
  | 'part-column-collision'
  | 'synthetic-relation-collision'
  | 'field-descriptor-error'
  | 'default-value-rejected-by-validation'
  | 'non-identifier-name'
  | 'unsupported-provider'
  | 'invalid-list-key'
  | 'unknown-relationship-target'
  | 'unknown-relationship-field'
  | 'owned-by-without-foreign-key'

/**
 * A config declaration the Prisma 8 contract cannot carry, found before
 * generation. Every refusal names the list (when there is one), the entry as
 * the author spelled it, and the fix.
 */
export interface ConfigRefusal {
  /** The list the entry belongs to; absent for a config-level entry such as `db.extensions[1]`. */
  listKey?: string
  /** The refused entry — `fields.author`, `db.indexes[0]`, `db.idField`, `db.extensions[1]`. */
  entry: string
  reason: ConfigRefusalReason
  /** Ready to print: names the list, the entry and the fix. */
  message: string
  /** The error the refusal reports, when it reports one. */
  cause?: Error
}
