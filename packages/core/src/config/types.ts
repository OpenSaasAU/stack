import type {
  AccessControlledDB,
  AccessControl,
  CreateAccessControl,
  FieldAccess,
} from '../access/types.js'
import type { GeneratedTables } from '../contract/dependencies.js'
import type { ListIdValue } from '../contract/id-boundary.js'
import type { FilterSpec } from '../filter/types.js'
import type { z } from 'zod'
import type { PostgresOptionsBase, PostgresOptions } from '@prisma/orm-postgres/runtime'

export type FieldType =
  'text' | 'integer' | 'checkbox' | 'timestamp' | 'password' | 'select' | 'relationship' | string

/**
 * Field-level hook argument types (exported for user annotations)
 */

/** Arguments for {@link FieldHooks.resolveInput}. */
export type FieldResolveInputHookArgs<
  TTypeInfo extends TypeInfo,
  TFieldKey extends FieldKeys<TTypeInfo['fields']> = FieldKeys<TTypeInfo['fields']>,
> =
  | {
      listKey: string
      fieldKey: TFieldKey
      operation: 'create'
      inputData: TTypeInfo['inputs']['create']
      item: undefined
      resolvedData: TTypeInfo['inputs']['create']
      context: import('../access/types.js').AccessContext<HookDb<TTypeInfo>>
      hookContext: HookContextOf<TTypeInfo>
    }
  | {
      listKey: string
      fieldKey: TFieldKey
      operation: 'update'
      inputData: TTypeInfo['inputs']['update']
      item: TTypeInfo['item']
      resolvedData: TTypeInfo['inputs']['update']
      context: import('../access/types.js').AccessContext<HookDb<TTypeInfo>>
      hookContext: HookContextOf<TTypeInfo>
    }

/**
 * Refuses the write with `msg`. A `code` reaches the caller on `ValidationError.codes`,
 * so server code can tell one refusal from another without reading its message.
 */
export type AddValidationError = (msg: string, options?: { code?: string }) => void

/** Arguments for {@link FieldHooks.validate} (and its deprecated `validateInput` alias). */
export type FieldValidateHookArgs<
  TTypeInfo extends TypeInfo,
  TFieldKey extends FieldKeys<TTypeInfo['fields']> = FieldKeys<TTypeInfo['fields']>,
> =
  | {
      listKey: string
      fieldKey: TFieldKey
      operation: 'create'
      inputData: TTypeInfo['inputs']['create']
      item: undefined
      resolvedData: TTypeInfo['inputs']['create']
      context: import('../access/types.js').AccessContext<HookDb<TTypeInfo>>
      hookContext: HookContextOf<TTypeInfo>
      addValidationError: AddValidationError
    }
  | {
      listKey: string
      fieldKey: TFieldKey
      operation: 'update'
      inputData: TTypeInfo['inputs']['update']
      item: TTypeInfo['item']
      resolvedData: TTypeInfo['inputs']['update']
      context: import('../access/types.js').AccessContext<HookDb<TTypeInfo>>
      hookContext: HookContextOf<TTypeInfo>
      addValidationError: AddValidationError
    }
  | {
      listKey: string
      fieldKey: TFieldKey
      operation: 'delete'
      item: TTypeInfo['item']
      context: import('../access/types.js').AccessContext<HookDb<TTypeInfo>>
      hookContext: HookContextOf<TTypeInfo>
      addValidationError: AddValidationError
    }

/** Arguments for {@link FieldHooks.beforeOperation}. */
export type FieldBeforeOperationHookArgs<
  TTypeInfo extends TypeInfo,
  TFieldKey extends FieldKeys<TTypeInfo['fields']> = FieldKeys<TTypeInfo['fields']>,
> =
  | {
      listKey: string
      fieldKey: TFieldKey
      operation: 'create'
      inputData: TTypeInfo['inputs']['create']
      resolvedData: TTypeInfo['inputs']['create']
      context: import('../access/types.js').AccessContext<HookDb<TTypeInfo>>
      hookContext: HookContextOf<TTypeInfo>
    }
  | {
      listKey: string
      fieldKey: TFieldKey
      operation: 'update'
      inputData: TTypeInfo['inputs']['update']
      item: TTypeInfo['item']
      resolvedData: TTypeInfo['inputs']['update']
      context: import('../access/types.js').AccessContext<HookDb<TTypeInfo>>
      hookContext: HookContextOf<TTypeInfo>
    }
  | {
      listKey: string
      fieldKey: TFieldKey
      operation: 'delete'
      item: TTypeInfo['item']
      context: import('../access/types.js').AccessContext<HookDb<TTypeInfo>>
      hookContext: HookContextOf<TTypeInfo>
    }

/** Arguments for {@link FieldHooks.afterOperation}. */
export type FieldAfterOperationHookArgs<
  TTypeInfo extends TypeInfo,
  TFieldKey extends FieldKeys<TTypeInfo['fields']> = FieldKeys<TTypeInfo['fields']>,
> =
  | {
      listKey: string
      fieldKey: TFieldKey
      operation: 'create'
      inputData: TTypeInfo['inputs']['create']
      item: TTypeInfo['item']
      resolvedData: TTypeInfo['inputs']['create']
      context: import('../access/types.js').AccessContext<HookDb<TTypeInfo>>
      hookContext: HookContextOf<TTypeInfo>
    }
  | {
      listKey: string
      fieldKey: TFieldKey
      operation: 'update'
      inputData: TTypeInfo['inputs']['update']
      originalItem: TTypeInfo['item']
      item: TTypeInfo['item']
      resolvedData: TTypeInfo['inputs']['update']
      context: import('../access/types.js').AccessContext<HookDb<TTypeInfo>>
      hookContext: HookContextOf<TTypeInfo>
    }
  | {
      listKey: string
      fieldKey: TFieldKey
      operation: 'delete'
      originalItem: TTypeInfo['item']
      context: import('../access/types.js').AccessContext<HookDb<TTypeInfo>>
      hookContext: HookContextOf<TTypeInfo>
    }

/**
 * Arguments for field-level beforeTransaction hook (#590 / ADR-0028).
 *
 * Transaction-boundary hooks run OUTSIDE the write's database transaction.
 * `beforeTransaction` runs before the transaction opens, so it has the input
 * data but no persisted `item` yet (and, for create, no `item` to read). For
 * update/delete the existing `item` is best-effort: present for the top-level
 * target (which the pipeline resolves before opening the transaction) and
 * `undefined` for nested targets (not resolved at the boundary to avoid
 * pre-transaction reads). Use it for non-transactional side effects (e.g.
 * external API calls) whose compensation pairs with `afterTransaction`.
 */
export type FieldBeforeTransactionHookArgs<
  TTypeInfo extends TypeInfo,
  TFieldKey extends FieldKeys<TTypeInfo['fields']> = FieldKeys<TTypeInfo['fields']>,
> =
  | {
      listKey: string
      fieldKey: TFieldKey
      operation: 'create'
      inputData: TTypeInfo['inputs']['create']
      context: import('../access/types.js').AccessContext<HookDb<TTypeInfo>>
      hookContext: HookContextOf<TTypeInfo>
    }
  | {
      listKey: string
      fieldKey: TFieldKey
      operation: 'update'
      inputData: TTypeInfo['inputs']['update']
      item: TTypeInfo['item'] | undefined
      context: import('../access/types.js').AccessContext<HookDb<TTypeInfo>>
      hookContext: HookContextOf<TTypeInfo>
    }
  | {
      listKey: string
      fieldKey: TFieldKey
      operation: 'delete'
      item: TTypeInfo['item'] | undefined
      context: import('../access/types.js').AccessContext<HookDb<TTypeInfo>>
      hookContext: HookContextOf<TTypeInfo>
    }

/**
 * Arguments for field-level afterTransaction hook (#590 / ADR-0028).
 *
 * Runs AFTER the transaction settles and ALWAYS runs when its paired
 * `beforeTransaction` ran (symmetric bracket). The `status` discriminant tells
 * the hook whether the write committed or rolled back:
 *  - `committed`: the persisted `item`/`originalItem` are populated ONLY for the
 *    TOP-LEVEL record of the write. For NESTED lists they are `undefined` — the
 *    per-record persisted row is not reliably recoverable outside the
 *    transaction, and these hooks fire at per-(list, operation) granularity, not
 *    per record. For per-record nested compensation use the in-transaction
 *    `afterOperation` (which receives the correct nested `item`).
 *  - An update whose resolved payload is empty still reports `committed`, with
 *    `item` equal to `originalItem`; compare the two to skip a no-op.
 *  - `item` is the raw persisted row, the same one `afterOperation` receives —
 *    not the session's Field Visibility projection: columns the session cannot
 *    read are present and `resolveOutput` transforms are not applied.
 *  - `rolled-back`: NO persisted `item`; the hook gets `inputData` and the
 *    `error` that caused the rollback so it can compensate for whatever
 *    `beforeTransaction` did externally.
 */
export type FieldAfterTransactionHookArgs<
  TTypeInfo extends TypeInfo,
  TFieldKey extends FieldKeys<TTypeInfo['fields']> = FieldKeys<TTypeInfo['fields']>,
> =
  | {
      listKey: string
      fieldKey: TFieldKey
      operation: 'create'
      status: 'committed'
      inputData: TTypeInfo['inputs']['create']
      /** Persisted row — populated for the top-level list only; `undefined` for nested lists. */
      item: TTypeInfo['item'] | undefined
      context: import('../access/types.js').AccessContext<HookDb<TTypeInfo>>
      hookContext: HookContextOf<TTypeInfo>
    }
  | {
      listKey: string
      fieldKey: TFieldKey
      operation: 'create'
      status: 'rolled-back'
      inputData: TTypeInfo['inputs']['create']
      error: unknown
      context: import('../access/types.js').AccessContext<HookDb<TTypeInfo>>
      hookContext: HookContextOf<TTypeInfo>
    }
  | {
      listKey: string
      fieldKey: TFieldKey
      operation: 'update'
      status: 'committed'
      inputData: TTypeInfo['inputs']['update']
      /** Pre-write row — populated for the top-level list only; `undefined` for nested lists. */
      originalItem: TTypeInfo['item'] | undefined
      /** Persisted row — populated for the top-level list only; `undefined` for nested lists. */
      item: TTypeInfo['item'] | undefined
      context: import('../access/types.js').AccessContext<HookDb<TTypeInfo>>
      hookContext: HookContextOf<TTypeInfo>
    }
  | {
      listKey: string
      fieldKey: TFieldKey
      operation: 'update'
      status: 'rolled-back'
      inputData: TTypeInfo['inputs']['update']
      originalItem: TTypeInfo['item'] | undefined
      error: unknown
      context: import('../access/types.js').AccessContext<HookDb<TTypeInfo>>
      hookContext: HookContextOf<TTypeInfo>
    }
  | {
      listKey: string
      fieldKey: TFieldKey
      operation: 'delete'
      status: 'committed'
      /** Pre-write row — populated for the top-level list only; `undefined` for nested lists. */
      originalItem: TTypeInfo['item'] | undefined
      context: import('../access/types.js').AccessContext<HookDb<TTypeInfo>>
      hookContext: HookContextOf<TTypeInfo>
    }
  | {
      listKey: string
      fieldKey: TFieldKey
      operation: 'delete'
      status: 'rolled-back'
      originalItem: TTypeInfo['item'] | undefined
      error: unknown
      context: import('../access/types.js').AccessContext<HookDb<TTypeInfo>>
      hookContext: HookContextOf<TTypeInfo>
    }

/** Arguments for {@link FieldHooks.resolveOutput}. */
export type FieldResolveOutputHookArgs<
  TTypeInfo extends TypeInfo,
  TFieldKey extends FieldKeys<TTypeInfo['fields']> = FieldKeys<TTypeInfo['fields']>,
> = {
  operation: 'query'
  value: GetFieldValueType<TTypeInfo, TFieldKey>
  /**
   * Exactly the field's declared dependency set plus the list's system
   * fields — what the runtime fetches for it (ADR-0051). Reading a column
   * this field did not declare in `needs` is a compile error.
   */
  item: FieldNeedsItem<TTypeInfo, TFieldKey>
  listKey: string
  fieldName: TFieldKey
  context: import('../access/types.js').AccessContext<HookDb<TTypeInfo>>
}

/**
 * Field-level hooks for data transformation and side effects
 * Allows field types to define custom behavior during operations
 *
 * @template TTypeInfo - List type information including item and input types
 * @template TFieldKey - The specific field name (defaults to any field in the list)
 *
 * @example
 * ```typescript
 * // For a 'title' field on Post list:
 * FieldHooks<Lists.Post.TypeInfo, 'title'>
 * // resolveOutput returns: string | undefined (field-specific)
 *
 * // Generic (for field builders):
 * FieldHooks<TTypeInfo>
 * // resolveOutput returns: union of all field types
 * ```
 */
export type FieldHooks<
  TTypeInfo extends TypeInfo,
  TFieldKey extends FieldKeys<TTypeInfo['fields']> = FieldKeys<TTypeInfo['fields']>,
> = {
  /**
   * Transform field value before database write
   * Called during create/update operations after list-level resolveInput but before validation
   * This is where you should transform input data (e.g., hash passwords, normalize values)
   *
   * @example
   * ```typescript
   * resolveInput: async ({ listKey, fieldKey, operation, inputData, item, resolvedData, context }) => {
   *   // For create operations, item is undefined
   *   // For update operations, item is the existing record
   *   const fieldValue = resolvedData[fieldKey]
   *   if (typeof fieldValue === 'string' && !isHashedPassword(fieldValue)) {
   *     return await hashPassword(fieldValue)
   *   }
   *   return fieldValue
   * }
   * ```
   */
  resolveInput?: (
    args: FieldResolveInputHookArgs<TTypeInfo, TFieldKey>,
  ) =>
    | Promise<GetFieldValueType<TTypeInfo, TFieldKey> | undefined>
    | GetFieldValueType<TTypeInfo, TFieldKey>
    | undefined

  /**
   * Validate field value after resolveInput
   * Called during create/update operations after resolveInput hooks but before database write
   * Use addValidationError to report validation failures
   *
   * @example
   * ```typescript
   * validate: async ({ listKey, fieldKey, operation, inputData, item, resolvedData, context, addValidationError }) => {
   *   if (operation === 'delete') return
   *   const fieldValue = resolvedData[fieldKey]
   *   if (typeof fieldValue === 'string' && fieldValue.includes('spam')) {
   *     addValidationError('Field cannot contain spam')
   *   }
   * }
   * ```
   */
  validate?: (args: FieldValidateHookArgs<TTypeInfo, TFieldKey>) => Promise<void> | void

  /**
   * @deprecated Use 'validate' instead. This alias is provided for backwards compatibility.
   */
  validateInput?: (args: FieldValidateHookArgs<TTypeInfo, TFieldKey>) => Promise<void> | void

  /**
   * Perform side effects before database write
   * Called during create/update/delete operations after validation and access control
   * This should ONLY contain side effects (logging, notifications, etc.), not data transformation
   *
   * @example
   * ```typescript
   * beforeOperation: async ({ listKey, fieldKey, operation, inputData, item, resolvedData, context }) => {
   *   // For create operations, item is undefined
   *   // For update/delete operations, item is the existing record
   *   const fieldValue = resolvedData?.[fieldKey]
   *   if (operation === 'update' && item) {
   *     console.log(`Updating field from ${item[fieldKey]} to ${fieldValue}`)
   *   }
   *   await sendAuditLog({ operation, item })
   * }
   * ```
   */
  beforeOperation?: (
    args: FieldBeforeOperationHookArgs<TTypeInfo, TFieldKey>,
  ) => Promise<void> | void

  /**
   * Perform side effects after database operation
   * Called after any database operation (create/update/delete)
   * This should ONLY contain side effects (logging, cache invalidation, etc.), not data transformation
   *
   * @example
   * ```typescript
   * afterOperation: async ({ listKey, fieldKey, operation, inputData, item, originalItem, resolvedData, context }) => {
   *   // For create operations, originalItem is undefined
   *   // For update/delete operations, originalItem is the item before the operation
   *   if (operation === 'update' && originalItem) {
   *     console.log('Changed from:', originalItem[fieldKey], 'to:', item[fieldKey])
   *   }
   *   await invalidateCache({ listKey, itemId: item.id })
   *   await sendWebhook({ operation, item })
   * }
   * ```
   */
  afterOperation?: (args: FieldAfterOperationHookArgs<TTypeInfo, TFieldKey>) => Promise<void> | void

  /**
   * Perform side effects BEFORE the write's database transaction opens
   * (#590 / ADR-0028 transaction-boundary hook).
   *
   * Unlike `beforeOperation` (which runs INSIDE the transaction and rolls back
   * with it), this runs OUTSIDE the transaction — use it for non-transactional
   * side effects such as external API calls that must not hold a DB transaction
   * open and cannot be rolled back. If this throws, the write is aborted (the
   * transaction never opens) and the paired `afterTransaction` fires with
   * `status: 'rolled-back'`.
   *
   * @example
   * ```typescript
   * beforeTransaction: async ({ operation, inputData }) => {
   *   await externalApi.reserve(inputData.externalId)
   * }
   * ```
   */
  beforeTransaction?: (
    args: FieldBeforeTransactionHookArgs<TTypeInfo, TFieldKey>,
  ) => Promise<void> | void

  /**
   * Perform side effects AFTER the write's database transaction settles
   * (#590 / ADR-0028 transaction-boundary hook).
   *
   * ALWAYS runs when the paired `beforeTransaction` ran (symmetric bracket),
   * receiving `status: 'committed' | 'rolled-back'`. On `committed` it gets the
   * persisted `item` ONLY for the top-level record (`undefined` for nested
   * lists — use the in-transaction `afterOperation` for per-record nested
   * compensation); on `rolled-back` it gets the `error` that caused the
   * rollback and NO `item`, so it can compensate for whatever `beforeTransaction`
   * did externally.
   *
   * @example
   * ```typescript
   * afterTransaction: async (args) => {
   *   if (args.status === 'rolled-back') {
   *     await externalApi.release(args.inputData.externalId)
   *   }
   * }
   * ```
   *
   * A throw is reported to `onAfterTransactionError`, never propagated.
   */
  afterTransaction?: (
    args: FieldAfterTransactionHookArgs<TTypeInfo, TFieldKey>,
  ) => Promise<void> | void

  /**
   * Transform field value after database read
   * Called when returning results from query operations
   * This is where you should transform output data (e.g., wrap passwords, format values)
   *
   * Supports both sync and async implementations. When async, the hook will be
   * properly awaited before returning results.
   *
   * @example
   * ```typescript
   * // Sync example
   * resolveOutput: ({ value }) => {
   *   if (typeof value === 'string' && value.length > 0) {
   *     return new HashedPassword(value)
   *   }
   *   return value
   * }
   *
   * // Async example (e.g., for virtual fields that query the database).
   * // `item.relatedId` requires the field to declare `needs: ['relatedId']` —
   * // a hook's `item` carries only its own declared dependency set.
   * resolveOutput: async ({ item, context }) => {
   *   const related = await context.db.OtherList.where({ id: item.relatedId }).first()
   *   return related?.name
   * }
   * ```
   */
  resolveOutput?: (
    args: FieldResolveOutputHookArgs<TTypeInfo, TFieldKey>,
  ) =>
    | GetFieldValueType<TTypeInfo, TFieldKey>
    | undefined
    | Promise<GetFieldValueType<TTypeInfo, TFieldKey> | undefined>
}

export type BaseFieldConfig<
  TTypeInfo extends TypeInfo,
  TKey extends FieldKeys<TTypeInfo['fields']> = FieldKeys<TTypeInfo['fields']>,
> = {
  type: string
  access?: FieldAccess<
    TTypeInfo['item'],
    TTypeInfo['inputs']['create'],
    TTypeInfo['inputs']['update']
  >
  defaultValue?: unknown
  /**
   * Whether this field's column accepts `NULL` — the same answer its
   * {@link getContractField} descriptor gives, readable without a list key or
   * config. The admin reads it to decide whether an emptied control can store
   * `null`, so a field builder that leaves it out keeps the control's non-null
   * behaviour. Set by the field builder, not by an application: core's
   * builders take no such option.
   */
  nullable?: boolean
  hooks?: FieldHooks<TTypeInfo, TKey>
  mcp?: {
    /**
     * Whether an MCP tool returns this field when the caller names no `fields`.
     * Turn it off for a value too large to be useful to an agent; asking for
     * the field by name still returns it.
     *
     * It is a default, not an access control: use `access.read` to keep a value
     * from a caller.
     *
     * @default true
     */
    defaultField?: boolean
  }
  /**
   * Marks this field as virtual — not stored in database, computed via
   * `resolveInput`/`resolveOutput` hooks, and excluded from the contract
   * and input types. Computed whenever the read is going to return
   * it (ADR-0027) — not gated behind an explicit `include`/selection.
   */
  virtual?: boolean
  /**
   * Database configuration
   */
  db?: {
    /**
     * Custom database column name. Carried on the contract column as `map`,
     * when it differs from the field's own name.
     * @example
     * ```typescript
     * fields: {
     *   firstName: text({ db: { map: 'first_name' } })
     * }
     * // Contract: the firstName column maps to 'first_name'
     * ```
     */
    map?: string
    /**
     * Controls DB-level nullability independently of validation.isRequired.
     * When specified, overrides the default behavior where nullability is inferred
     * from validation.isRequired (required = non-nullable, optional = nullable).
     *
     * This allows you to:
     * - Make a field non-nullable at the DB level without making it API-required
     * - Explicitly mark a field as nullable even when it has isRequired validation
     *
     * @example
     * ```typescript
     * // DB non-nullable, but API optional (relies on a default value or hook)
     * fields: {
     *   phoneNumber: text({
     *     db: { isNullable: false }
     *   })
     *   // Contract: the phoneNumber column is non-nullable
     *
     *   // DB nullable (explicit), regardless of validation
     *   lastMessagePreview: text({
     *     db: { isNullable: true }
     *   })
     *   // Contract: the lastMessagePreview column is nullable
     * }
     * ```
     */
    isNullable?: boolean
    /**
     * Says that a `resolveInput` hook always gives this required field its value.
     * A create may then leave it out, in the generated types, the admin form and
     * MCP, and the column stays `NOT NULL`. A create where no hook fills it is
     * refused by name.
     *
     * A caller may still send a value. Use `access: { write: 'hooks' }` when no
     * caller may.
     *
     * @default false
     *
     * @example
     * ```typescript
     * fields: {
     *   account: relationship({
     *     ref: 'Account',
     *     db: { isNullable: false, suppliedByHook: true },
     *   })
     * }
     * ```
     */
    suppliedByHook?: boolean
    /**
     * Override the native database type for the column. Folded into the
     * contract column's own type constructor (`ColumnTypeDescriptor`), so the
     * column is typed by `nativeType` directly rather than the field's
     * default. The available types depend on your database provider.
     *
     * @example
     * ```typescript
     * // PostgreSQL: use TEXT instead of VARCHAR
     * fields: {
     *   description: text({ db: { nativeType: 'Text' } })
     *   // Contract: description is a Text column
     *
     *   // PostgreSQL: use SMALLINT instead of INT
     *   count: integer({ db: { nativeType: 'SmallInt' } })
     *   // Contract: count is a SmallInt column
     * }
     * ```
     */
    nativeType?: string
  }
  ui?: {
    /**
     * Custom React component to render this field
     * Overrides the default component for this field type
     * Uses `any` to accept any React component type without overly complex generics
     */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    component?: any
    /**
     * Custom field type name to use from the global registry
     * e.g., "color" to use a globally registered ColorPickerField
     */
    fieldType?: string
    /**
     * Help / description text rendered beneath the field control in the admin UI.
     *
     * `FieldRenderer` surfaces this to the rendered field component as its
     * `helpText` prop, so it appears via the shared field-shell `FieldHelp`
     * rhythm (data-slot="field-help") for admin-rendered fields.
     *
     * @example
     * ```typescript
     * fields: {
     *   slug: text({ ui: { description: 'URL-friendly identifier, lowercase only.' } })
     * }
     * ```
     */
    description?: string
    /**
     * Whether this field belongs in a list/related-list table's DEFAULT
     * column set (issue #1018) — the columns shown when nothing explicitly
     * names them (`ui.listView.initialColumns` on the list, or a
     * relationship's own `ui.itemView.columns`). Naming the field explicitly
     * in either of those always shows it regardless of this flag; it governs
     * only what appears absent an explicit column list.
     *
     * This is a PRESENTATION default, not an access control — a field can be
     * read-denied and still default to `true` here (it simply renders empty
     * for a viewer who can't read it), and setting this to `false` hides a
     * column without restricting who can read the underlying value. The
     * field-level `access.read` deny remains the only real boundary.
     *
     * @default true
     *
     * @example Hide an internal field from default table views without denying read access
     * ```typescript
     * fields: {
     *   internalScore: integer({ ui: { listView: { defaultColumn: false } } }),
     * }
     * ```
     */
    listView?: {
      defaultColumn?: boolean
    }
    /**
     * How this field appears on the admin item (edit) page. `'read'` shows its
     * value with no control, and leaves it off the create form, where there is
     * no value to show yet: use it for a field a hook, a default or `ownedBy`
     * fills in. `'hidden'` leaves it off the page and out of what the page sends
     * the browser; the create form is unchanged. List tables show both.
     *
     * This is a PRESENTATION choice, not an access control: the field stays
     * readable through `context.db`, MCP and procedures for every session its
     * `access.read` allows.
     *
     * @default 'edit'
     *
     * @example Keep a large generated JSON blob off the item page
     * ```typescript
     * fields: {
     *   nodes: json({ ui: { itemView: { fieldMode: 'hidden' } } }),
     * }
     * ```
     */
    itemView?: {
      fieldMode?: 'edit' | 'read' | 'hidden'
      [key: string]: unknown
    }
    /**
     * Transform field value before sending to client (browser)
     * Useful for sensitive fields (e.g., passwords) or complex data structures
     * that shouldn't be serialized in their raw form
     *
     * @example
     * ```typescript
     * // Password field: send only whether it's set, not the hash
     * valueForClientSerialization: ({ value }) => ({ isSet: !!value })
     * ```
     */
    valueForClientSerialization?: (args: { value: unknown }) => unknown
    /**
     * Additional UI-specific configuration
     */
    [key: string]: unknown
  }
  /**
   * Generate Zod schema for this field
   * @param fieldName - The name of the field (for error messages)
   * @param operation - Whether this is a create or update operation
   */
  getZodSchema?: (
    fieldName: string,
    operation: 'create' | 'update',
    defaults?: ValidationDefaults,
  ) => z.ZodTypeAny
  /**
   * Declare this field's filtering capability — its {@link FilterSpec} — for the
   * admin UI's Filter builder (ADR-0017). Optional and additive: a field that
   * omits it (like `password`, `json`, `virtual`, or a third-party field that
   * hasn't adopted filtering) is simply not filterable and never suggested, so
   * absence degrades gracefully everywhere.
   *
   * Self-contained, like {@link getContractField} and friends — the filter
   * engine delegates to each field's spec rather than switching on field type. The
   * returned `toCondition` mapper must stay pure (no DB/Prisma imports); its
   * output is ANDed with the access filter through the secured context.
   *
   * @param fieldName The field's config key (closed over by the mapper).
   * @param listKey   The owning list's key.
   * @param config    The full config (e.g. relationship specs resolve their
   *   target list's label field from it).
   * @returns The field's Filter spec, or `undefined` when not filterable.
   */
  getFilterSpec?: (
    fieldName: string,
    listKey: string,
    config: OpenSaasConfig,
  ) => FilterSpec | undefined
  /**
   * The physical column names this field owns when its
   * {@link getContractField} descriptor is a multi-column one (`kind:
   * 'columns'`). The read path uses this to strip the raw per-part columns
   * from query results so only the assembled logical value (produced by
   * {@link assembleColumns}) is exposed.
   *
   * @param fieldName - The field's config key
   */
  getColumnNames?: (fieldName: string) => string[]
  /**
   * Assemble the field's logical value from a database row's per-part columns
   * (the read direction of a multi-column field). Pure transform — called by the
   * read pipeline before field visibility. Receives the full row so it can read
   * its sibling columns by name.
   *
   * **Required on every field whose {@link getContractField} descriptor is
   * `kind: 'columns'`.** Without it the field has no value under its own key:
   * `opensaas generate` refuses the config, and so does building a context
   * over it, naming the list, the field and `assembleColumns`. A single-column
   * field leaves it out.
   *
   * @param fieldName - The field's config key
   * @param row - The raw database row (contains the per-part columns)
   */
  assembleColumns?: (fieldName: string, row: Record<string, unknown>) => unknown
  /**
   * Split the field's logical value into per-part columns for writing (the write
   * direction of a multi-column field). Pure transform — called by the write
   * pipeline after `resolveInput`; the returned record is merged into the write
   * payload in place of the single field key.
   *
   * @param fieldName - The field's config key
   * @param value - The resolved logical value (metadata, or `null` to clear)
   */
  splitColumns?: (fieldName: string, value: unknown) => Record<string, unknown>
  /**
   * Describe what this field contributes to the contract (ADR-0040,
   * ADR-0049): its stored column(s) as a pack-qualified type constructor with
   * native type, nullability and column mapping; for a relationship, the
   * relation and the foreign-key column this side owns; for a virtual field,
   * nothing.
   *
   * @param fieldName - The field's config key
   * @param listKey - The owning list's key
   * @param config - The full config (a relationship resolves its target and
   *   foreign-key ownership from it)
   *
   * @example
   * ```typescript
   * getContractField: (fieldName) => ({
   *   kind: 'column',
   *   name: fieldName,
   *   type: { pack: 'pgvector', type: 'Vector', args: [1536] },
   *   nullable: true,
   * })
   * ```
   */
  getContractField?: (
    fieldName: string,
    listKey: string,
    config: OpenSaasConfig,
  ) => ContractFieldDescriptor
  /**
   * Describe this field's stored vector column, when it has one: the column
   * `nearest()` measures against and the distance function that measurement
   * is made with (ADR-0045). A field that does not answer this is not
   * searchable, which is what makes `nearest('title', …)` a refusal rather
   * than a query the database rejects.
   *
   * @param fieldName - The field's config key
   *
   * @example
   * ```typescript
   * getVectorColumn: (fieldName) => ({
   *   column: fieldName,
   *   dimensions: 1536,
   *   distanceFunction: 'cosine',
   * })
   * ```
   */
  getVectorColumn?: (fieldName: string) => VectorColumnDescriptor
  /**
   * Set to `false` to keep this field out of the predicate, order and distinct
   * vocabulary: a `where`, `orderBy`, `distinct` or `distinctOn` naming it is
   * refused exactly as an undeclared column is. The field is still readable
   * and writable under its own access rules. `password()` sets this so a hash
   * cannot be extracted byte-by-byte with `contains`/`startsWith`/`gt`.
   */
  isFilterable?: boolean
  /**
   * The TypeScript type a read returns for this field, when it differs from
   * the column's codec type (ADR-0052). Required on a virtual field, where it
   * is the contract remainder's computed entry; on a stored field it is an
   * override — `password` reads as `HashedPassword` over a text column —
   * and absence means the codec's own type.
   *
   * @example "import('@opensaas/stack-core/internal').HashedPassword"
   * @example { value: Decimal, from: 'decimal.js' }
   */
  outputType?: TypeDescriptor
  /**
   * The TypeScript type a write accepts for this field, when it differs from
   * the column's codec input type (ADR-0052) — `calendarDay` accepts a
   * `YYYY-MM-DD` string where the codec would take more. Absence means the
   * codec's own input type.
   */
  inputType?: TypeDescriptor
  /**
   * Declares the immediate sibling columns and relations this field's
   * `resolveOutput` hook cannot compute without (ADR-0025, widened to columns
   * by ADR-0051 — the "Declared dependency" glossary entry in `CONTEXT.md`).
   * The read fetches each declared dependency wherever this field is
   * computed — at the root of a read and at every nested level alike — and
   * scopes a relation through the Access Filter exactly like a caller-named
   * one: a dependency a session cannot query is not fetched, and the hook
   * sees nothing in its place.
   *
   * A declared dependency is private plumbing, not an implicit `include`: it
   * is stripped from the result unless the caller named it too, so declaring
   * or removing one changes this field's implementation, never the shape of
   * every read of the list.
   *
   * The array form names stored columns and immediate relations on the same
   * list, and reaches one hop. The object form reaches any depth (ADR-0085):
   * see {@link NeedsObject}. Neither names a computed field. A declaration on
   * a field with no `resolveOutput` hook is dead config and fails
   * `pnpm generate`.
   *
   * Not narrowed to this list's own relation
   * keys, unlike {@link BaseFieldConfig}'s own `TKey` (issue #1306): a
   * `needs` entry names a DIFFERENT field on the SAME list, so narrowing it
   * would require threading that field's key too, for no reader-facing
   * benefit `pnpm generate` (`validateNeedsDeclarations`) doesn't already
   * provide by rejecting a misspelled or non-relation entry at generate
   * time.
   *
   * @example
   * ```typescript
   * lineItems: relationship({ ref: 'LineItem.order', many: true }),
   * total: virtual({
   *   type: 'number',
   *   needs: ['lineItems'],
   *   hooks: {
   *     resolveOutput: ({ item }) => item.lineItems.reduce((sum, li) => sum + li.price, 0),
   *   },
   * }),
   * ```
   */
  needs?: readonly string[] | NeedsObject
}

/**
 * A field builder whose contract descriptor is always multi-column
 * (`kind: 'columns'`). Declaring a field type with it makes a missing
 * `assembleColumns` or `outputType` a compile error, which `BaseFieldConfig`
 * alone only reports at `opensaas generate` and context construction.
 *
 * A field that picks its descriptor kind at runtime cannot use it.
 *
 * @example
 * ```typescript
 * import type { ColumnsFieldConfig, FieldKeys, TypeInfo } from '@opensaas/stack-core/extend'
 *
 * export type MoneyField<
 *   TTypeInfo extends TypeInfo = TypeInfo,
 *   TKey extends FieldKeys<TTypeInfo['fields']> = FieldKeys<TTypeInfo['fields']>,
 * > = ColumnsFieldConfig<TTypeInfo, TKey> & { type: 'money' }
 * ```
 */
export type ColumnsFieldConfig<
  TTypeInfo extends TypeInfo = TypeInfo,
  TKey extends FieldKeys<TTypeInfo['fields']> = FieldKeys<TTypeInfo['fields']>,
> = BaseFieldConfig<TTypeInfo, TKey> & {
  getContractField: (
    fieldName: string,
    listKey: string,
    config: OpenSaasConfig,
  ) => Extract<ContractFieldDescriptor, { kind: 'columns' }>
  outputType: NonNullable<BaseFieldConfig<TTypeInfo, TKey>['outputType']>
  assembleColumns: NonNullable<BaseFieldConfig<TTypeInfo, TKey>['assembleColumns']>
}

/**
 * The object form of {@link BaseFieldConfig.needs} (ADR-0085). Each key is a
 * stored column, a relationship field or a synthetic back-relation
 * (`from_<List>_<field>`) of the list at that level.
 *
 * - A column takes `true`.
 * - A relation takes `true` for its rows' stored columns, or an array or a
 *   nested object for exactly what is named beneath it. Every level also
 *   carries its list's system fields and the foreign key of each relation it
 *   names.
 *
 * @example
 * ```typescript
 * needs: { enrolment: { student: true, classTerm: ['class', 'term'] } }
 * ```
 */
export interface NeedsObject {
  readonly [key: string]: true | readonly string[] | NeedsObject
}

/**
 * A JSON-serialisable literal. What a column default can hold, and the
 * argument vocabulary of a {@link ColumnTypeDescriptor} — the Contract module
 * is fully literal (ADR-0040), so nothing that cannot be re-emitted as source
 * belongs here.
 */
export type ContractLiteral =
  string | number | boolean | null | ContractLiteral[] | { [key: string]: ContractLiteral }

/**
 * A column's type as a pack-qualified type constructor —
 * `type.<pack>.<type>(...args)` in the Contract module (ADR-0049). Core's
 * scalars live in the `pg` pack (`{ pack: 'pg', type: 'text' }`,
 * `{ pack: 'pg', type: 'decimal', args: [18, 4] }`); a field over an extension
 * pack names it (`{ pack: 'pgvector', type: 'Vector', args: [1536] }`), and the
 * generator refuses a config that uses a pack `db.extensions` does not declare.
 */
export type ColumnTypeDescriptor = {
  /** The pack that owns the type constructor — `'pg'` for core's scalars, else an extension pack's `name`. */
  pack: string
  /** The type constructor's name within the pack. */
  type: string
  /** Positional arguments to the constructor (a length, a precision/scale pair, a dimension). */
  args?: ContractLiteral[]
}

/**
 * A column's default. `'literal'` carries a value the Contract module emits as
 * source; `'now'` is the database clock at insert; `'sql'` is a database-side
 * expression, for a column whose live default the verifier only recognises in
 * its normalised SQL form. A `bigint` column's default
 * is carried as its decimal string — `42n`, `42` and `'42'` all become `'42'`,
 * the form the generator writes into `@default`. A default that is not a
 * JSON literal (a `Date`, a `Decimal`, a `Map`) is refused by the builder.
 */
export type ColumnDefaultDescriptor =
  | { kind: 'literal'; value: ContractLiteral }
  | { kind: 'now' }
  | { kind: 'sql'; expression: string }

/**
 * One stored column a field contributes to the contract.
 */
export type ContractColumnDescriptor = {
  /** The model field name — the property the column is declared as. Equals the field key for a single-column field. */
  name: string
  /** The column's type constructor. */
  type: ColumnTypeDescriptor
  /** A native-type override for the column (`db.nativeType`), when the constructor's default is not wanted. */
  nativeType?: string
  /** Whether the column accepts NULL. */
  nullable: boolean
  /** The physical column name, when it differs from {@link name} (`db.map`). */
  map?: string
  /** Whether the column carries a unique constraint (`isIndexed: 'unique'`). */
  unique?: boolean
  /**
   * Whether the column carries a non-unique index (`isIndexed: true`). `'gin'`
   * asks for that access method, which a containment or JSON path query over a
   * `jsonb` column needs.
   */
  index?: boolean | 'gin'
  /** The column's default, when it has one. */
  default?: ColumnDefaultDescriptor
  /**
   * The native enum this column is typed by, when {@link type} is an enum
   * constructor — the contract declares the enum entity once and the column
   * references it.
   */
  enum?: { name: string; values: string[] }
}

/**
 * The foreign-key column a relationship's owning side contributes. The
 * column's type is the referenced list's id type, resolved from that list's
 * `db.idField`.
 */
export type ContractForeignKeyDescriptor = {
  /** The model field name of the foreign-key column (`<field>Id`). */
  name: string
  /** The physical column name, when it differs from {@link name}. */
  map?: string
  /** Whether the column accepts NULL (`db.isNullable`, default `true`). */
  nullable: boolean
  /** Whether the column carries a unique constraint — the owning side of a one-to-one. */
  unique: boolean
  /** Whether the column carries a non-unique index (`isIndexed`, default `true`). */
  index: boolean
  /** The list and field the column references. */
  references: { list: string; field: 'id' }
}

/**
 * A relationship field's contract contribution: the relation itself and, on
 * the owning side of a to-one, its foreign-key column.
 */
export type ContractRelationDescriptor = {
  kind: 'relation'
  /** The list this field points at. */
  target: string
  /**
   * The field on {@link target} that is this relation's other side. Declared
   * (`ref: 'List.field'`) or, for a list-only `ref: 'List'`, synthesised as
   * `from_<List>_<field>` on the target.
   */
  inverse: { field: string; synthetic: boolean }
  /** Whether this side holds many rows. */
  many: boolean
  /**
   * The foreign-key column this side owns. Absent on a to-many side and on
   * the non-owning side of a one-to-one, which have no column.
   */
  foreignKey?: ContractForeignKeyDescriptor
}

/**
 * What a field contributes to the contract (ADR-0040, ADR-0049):
 *
 * - `'column'` — one stored column; the common scalar case.
 * - `'columns'` — several stored columns owned by one field (the multi-column
 *   path ADR-0006 gave storage fields; each entry is its own column).
 * - `'relation'` — a relation and, when this side owns it, a foreign key.
 * - `'computed'` — no storage at all; a virtual field. Its TypeScript face is
 *   {@link BaseFieldConfig.outputType}, the contract remainder's computed entry.
 */
export type ContractFieldDescriptor =
  | ({ kind: 'column' } & ContractColumnDescriptor)
  | { kind: 'columns'; columns: ContractColumnDescriptor[] }
  | ContractRelationDescriptor
  | { kind: 'computed' }

/**
 * How similarity is measured over a vector column. The three pgvector
 * supports, in the spelling the RAG field builder already used: `cosine`
 * (`<=>`), `l2` (`<->`) and `inner_product` (`<#>`, which yields the
 * *negative* inner product — the direction `distanceToScore` hides).
 */
export type VectorDistanceFunction = 'cosine' | 'l2' | 'inner_product'

/**
 * A field's stored vector column, as `nearest()` needs to see it
 * (ADR-0045). The field owns the column, its dimension and the distance
 * function together, because the index's operator class must agree with all
 * three.
 */
export type VectorColumnDescriptor = {
  /** The model field name of the vector column. */
  column: string
  /** The column's declared dimension. A query vector of another length is refused. */
  dimensions: number
  /** How a distance over this column is measured. */
  distanceFunction: VectorDistanceFunction
}

export type TextField<
  TTypeInfo extends TypeInfo = TypeInfo,
  TKey extends FieldKeys<TTypeInfo['fields']> = FieldKeys<TTypeInfo['fields']>,
> = BaseFieldConfig<TTypeInfo, TKey> & {
  type: 'text'
  validation?: {
    isRequired?: boolean
    length?: {
      min?: number
      max?: number
    }
  }
  isIndexed?: boolean | 'unique'
  ui?: {
    displayMode?: 'input' | 'textarea'
  }
}

export type IntegerField<
  TTypeInfo extends TypeInfo = TypeInfo,
  TKey extends FieldKeys<TTypeInfo['fields']> = FieldKeys<TTypeInfo['fields']>,
> = BaseFieldConfig<TTypeInfo, TKey> & {
  type: 'integer'
  validation?: {
    isRequired?: boolean
    min?: number
    max?: number
  }
  isIndexed?: boolean | 'unique'
}

export type DecimalField<
  TTypeInfo extends TypeInfo = TypeInfo,
  TKey extends FieldKeys<TTypeInfo['fields']> = FieldKeys<TTypeInfo['fields']>,
> = BaseFieldConfig<TTypeInfo, TKey> & {
  type: 'decimal'
  defaultValue?: string
  precision?: number
  scale?: number
  validation?: {
    isRequired?: boolean
    min?: string
    max?: string
  }
  isIndexed?: boolean | 'unique'
}

/**
 * 64-bit integer field (Prisma `BigInt`, TypeScript `bigint`) — for values that
 * overflow `integer()`'s 32-bit `Int` (e.g. a millisecond epoch).
 *
 * Wire representation (ADR-0029): `bigint` in application code, a decimal
 * string over MCP — `bigint` is not JSON-serialisable, so the MCP handler
 * renders it as a string rather than throwing.
 */
export type BigIntField<
  TTypeInfo extends TypeInfo = TypeInfo,
  TKey extends FieldKeys<TTypeInfo['fields']> = FieldKeys<TTypeInfo['fields']>,
> = BaseFieldConfig<TTypeInfo, TKey> & {
  type: 'bigInt'
  defaultValue?: bigint | number | string
  validation?: {
    isRequired?: boolean
    min?: bigint
    max?: bigint
  }
  isIndexed?: boolean | 'unique'
}

export type CheckboxField<
  TTypeInfo extends TypeInfo = TypeInfo,
  TKey extends FieldKeys<TTypeInfo['fields']> = FieldKeys<TTypeInfo['fields']>,
> = BaseFieldConfig<TTypeInfo, TKey> & {
  type: 'checkbox'
  /** Value filled when the field is omitted on create. Defaults to `false`. */
  defaultValue?: boolean
}

export type TimestampField<
  TTypeInfo extends TypeInfo = TypeInfo,
  TKey extends FieldKeys<TTypeInfo['fields']> = FieldKeys<TTypeInfo['fields']>,
> = BaseFieldConfig<TTypeInfo, TKey> & {
  type: 'timestamp'
  defaultValue?: { kind: 'now' } | Date
  isIndexed?: boolean | 'unique'
}

export type CalendarDayField<
  TTypeInfo extends TypeInfo = TypeInfo,
  TKey extends FieldKeys<TTypeInfo['fields']> = FieldKeys<TTypeInfo['fields']>,
> = BaseFieldConfig<TTypeInfo, TKey> & {
  type: 'calendarDay'
  defaultValue?: string
  validation?: {
    isRequired?: boolean
  }
  isIndexed?: boolean | 'unique'
}

export type PasswordField<
  TTypeInfo extends TypeInfo = TypeInfo,
  TKey extends FieldKeys<TTypeInfo['fields']> = FieldKeys<TTypeInfo['fields']>,
> = BaseFieldConfig<TTypeInfo, TKey> & {
  type: 'password'
  validation?: {
    isRequired?: boolean
  }
}

/**
 * Badge-variant vocabulary a select option can map its value to for status-Cell
 * rendering in the admin UI (issue #729). Mirrors the admin UI Badge primitive's
 * variants; `secondary` is the neutral fallback used for unmapped options.
 */
export type SelectOptionVariant =
  'default' | 'secondary' | 'success' | 'warning' | 'destructive' | 'outline'

/**
 * A single choice in a `select` field.
 *
 * `label`/`value` are the long-standing shape; `ui` is additive, optional
 * metadata (issue #729). `ui.variant` lets a value render as a coloured status
 * badge in list-table Cells — an option without it renders with the neutral
 * badge, so existing options keep working unchanged.
 */
export type SelectOption = {
  label: string
  value: string
  ui?: {
    /** Badge variant used when this option's value renders as a status Cell. */
    variant?: SelectOptionVariant
  }
}

export type SelectField<
  TTypeInfo extends TypeInfo = TypeInfo,
  TKey extends FieldKeys<TTypeInfo['fields']> = FieldKeys<TTypeInfo['fields']>,
> = BaseFieldConfig<TTypeInfo, TKey> & {
  type: 'select'
  options: readonly SelectOption[]
  defaultValue?: string
  db?: {
    /**
     * Whether to store as a native database enum type.
     * - 'string' (default): stores as a plain string/varchar column
     * - 'enum': stores as a native enum column, declared once in the contract's
     *   `enums` and referenced by this column's type
     *
     * Note: enum values must be valid identifiers (letters, numbers, underscores,
     * starting with a letter) when using 'enum' type.
     *
     * @default 'string'
     */
    type?: 'string' | 'enum'
    map?: string
    /**
     * Force the column to be nullable even when a `defaultValue` is present.
     * By default a select with a `defaultValue` produces a NOT NULL column;
     * set this to `true` for an explicit opt-in to a nullable column with a
     * default, so that a live column containing NULLs migrates without a NOT
     * NULL failure.
     *
     * @default undefined (NOT NULL when a default is present — unchanged behaviour)
     *
     * @example
     * ```typescript
     * // Optional select with a default, but keep the column nullable
     * status: select({
     *   options: [{ label: 'Draft', value: 'draft' }],
     *   defaultValue: 'draft',
     *   db: { isNullable: true },
     * })
     * // Contract: a nullable column with a default of 'draft'
     * ```
     */
    isNullable?: boolean
    /**
     * Override the native enum type name for native-enum selects (only
     * applies when `type: 'enum'`). By default the enum is named
     * `<List><Field>` (e.g. `AccountNoteStatus`); set this to match a live DB
     * enum type whose name differs (e.g. Keystone's `…Type` suffix).
     *
     * The custom name is carried on the contract's declared `enums` entry and
     * every column referencing it.
     *
     * @example
     * ```typescript
     * status: select({
     *   options: [{ label: 'Open', value: 'open' }],
     *   db: { type: 'enum', enumName: 'AccountNoteStatusType' },
     * })
     * // Contract: declares enum AccountNoteStatusType and the column references it
     * ```
     */
    enumName?: string
  }
  validation?: {
    isRequired?: boolean
  }
  isIndexed?: boolean | 'unique'
  ui?: {
    displayMode?: 'select' | 'segmented-control' | 'radio'
  }
}

/**
 * Item-view configuration for a single to-many relationship field — the
 * per-relationship overrides for the admin item view's Relationship table
 * (issue #734). All values are plain, serialisable data so they can cross the
 * server→client boundary via the existing field-config serialisation.
 */
export type RelationshipItemViewConfig = {
  /**
   * How this to-many relationship is presented on the owning record's item
   * view:
   * - `'table'` (default): a Relationship table of related rows, which pages,
   *   edits cells in place, adds, links and removes rows.
   * - `'picker'`: demote it back to the compact relationship picker inside the
   *   details card (the pre-#734 behaviour).
   *
   * @default 'table'
   */
  displayMode?: 'table' | 'picker'
  /**
   * The related list's fields to show as Relationship-table columns, in order.
   *
   * When omitted, the columns default to the related list's own column
   * curation (`ui.listView.initialColumns`, else every field whose own
   * `ui.listView.defaultColumn` declaration holds — see {@link
   * BaseFieldConfig.ui}) minus the back-reference field that points at the
   * parent record.
   *
   * @example
   * ```typescript
   * posts: relationship({
   *   ref: 'Post.author',
   *   many: true,
   *   ui: { itemView: { columns: ['title', 'status'] } },
   * })
   * ```
   */
  columns?: string[]
  /**
   * The number of related rows a page of this Relationship table shows
   * (issue #752). The item view fetches one page at a time through the secured
   * context, and the footer shows the range and the full access-scoped total
   * ("Showing 11–20 of 42 rows") with links to the pages either side.
   *
   * When omitted, a sensible default cap applies (the UI's
   * `DEFAULT_ITEM_VIEW_TAKE`). Must be a positive integer; non-positive or
   * non-integer values fall back to the default.
   *
   * @example
   * ```typescript
   * sessions: relationship({
   *   ref: 'Session.user',
   *   many: true,
   *   ui: { itemView: { take: 5 } },
   * })
   * ```
   */
  take?: number
  /**
   * The numeric columns whose values are summed in the Relationship table's
   * totals footer. The row count is always shown; sums appear only for the
   * columns listed here, each formatted by that column's Cell.
   *
   * @example
   * ```typescript
   * lineItems: relationship({
   *   ref: 'LineItem.order',
   *   many: true,
   *   ui: { itemView: { sum: ['amount'] } },
   * })
   * ```
   */
  sum?: string[]
  /**
   * How a row's ✕ control removes a related row from this table.
   *
   * - `'disconnect'` (the default for a foreign key): non-destructively unlinks the related row from
   *   this record — the row itself is untouched and still appears on its own
   *   list. Gated on the related list's update access. Hidden statically when
   *   the schema makes disconnect impossible (a required foreign key on the
   *   related side, i.e. the back-reference declares `db.isNullable: false`).
   * - `'delete'`: opts into truly deleting the related row, behind a
   *   confirmation, gated on the related list's delete access. Across a
   *   junction list this is the default: the related row is the junction row,
   *   so the record at the far end is kept.
   * - `'none'`: hides the removal control entirely.
   *
   * @default 'disconnect', or 'delete' across a junction list
   */
  removeAction?: 'disconnect' | 'delete' | 'none'
}

export type RelationshipField<
  TTypeInfo extends TypeInfo = TypeInfo,
  TKey extends FieldKeys<TTypeInfo['fields']> = FieldKeys<TTypeInfo['fields']>,
> = BaseFieldConfig<TTypeInfo, TKey> & {
  type: 'relationship'
  ref: string
  many?: boolean
  /**
   * Controls whether the foreign key column carries a contract-level index
   * or unique constraint. Defaults to true for all foreign key fields
   * (matching Keystone behavior). Can be set to 'unique' for a unique
   * constraint or false to leave the column unindexed.
   *
   * @default true (for foreign key fields)
   *
   * @example
   * ```typescript
   * // Standard indexed foreign key (default)
   * author: relationship({ ref: 'User.posts' })
   * // Contract: an index on the authorId column
   *
   * // Unique foreign key (one-to-one)
   * author: relationship({ ref: 'User.posts', isIndexed: 'unique' })
   * // Contract: a unique constraint on the authorId column
   *
   * // Disable indexing (not recommended, may cause performance issues)
   * author: relationship({ ref: 'User.posts', isIndexed: false })
   * // No index or constraint on the column
   * ```
   */
  isIndexed?: boolean | 'unique'
  db?: {
    /**
     * Controls DB-level nullability of the foreign key column (and its
     * relation field) independently of the many side's own shape. Only
     * meaningful on the FK-owning (single) side of a relationship — the
     * many side has no column of its own to make non-nullable and rejects
     * this option.
     *
     * @default true (nullable, matching every relationship generated before
     * this option existed)
     *
     * @example
     * ```typescript
     * // Every session genuinely belongs to a user — make the FK required
     * user: relationship({
     *   ref: 'User.sessions',
     *   db: { isNullable: false },
     * })
     * // Contract: the userId column and the user relation are both
     * // non-nullable (were nullable by default)
     * ```
     */
    isNullable?: boolean
    /**
     * Controls foreign key placement and column name.
     * Can be a boolean or an object with a map property.
     * Only valid on single (non-many) relationships.
     * Cannot be true on both sides of a one-to-one relationship.
     *
     * The boolean form (the "which side owns the foreign key" sense) is only
     * meaningful on a bidirectional ref (`ref: 'ListName.fieldName'`) — a
     * list-only ref (`ref: 'ListName'`) always owns the foreign key, so a
     * boolean here is rejected. The `{ map }` form (the column-name sense)
     * works on both: it renames the foreign key column without changing
     * ownership.
     *
     * When a boolean, defaults the foreign key column name to the field name.
     * When an object with map, uses the provided column name.
     *
     * @example
     * ```typescript
     * // One-to-one: User has one Account (default foreign key name)
     * User: list({
     *   fields: {
     *     account: relationship({ ref: 'Account.user', db: { foreignKey: true } })
     *     // Contract: a unique accountId column
     *   }
     * })
     *
     * // One-to-one: User has one Account (custom foreign key name)
     * User: list({
     *   fields: {
     *     account: relationship({ ref: 'Account.user', db: { foreignKey: { map: 'account_id' } } })
     *     // Contract: a unique accountId column mapped to 'account_id'
     *   }
     * })
     *
     * Account: list({
     *   fields: {
     *     user: relationship({ ref: 'User.account' }) // No foreign key on this side
     *   }
     * })
     *
     * // List-only ref: rename the foreign key column (ownership is implicit)
     * Post: list({
     *   fields: {
     *     category: relationship({ ref: 'Category', db: { foreignKey: { map: 'category_id' } } })
     *     // Contract: the categoryId column mapped to 'category_id'
     *   }
     * })
     * ```
     */
    foreignKey?: boolean | { map?: string }
    /**
     * What the database does to this row when the referenced row is
     * deleted. Only meaningful on the foreign-key-owning side.
     *
     * @example Detach children when a parent category goes
     * ```typescript
     * parent: relationship({
     *   ref: 'Category.children',
     *   db: { foreignKey: true, onDelete: 'setNull' },
     * })
     * ```
     */
    onDelete?: ReferentialAction
    /**
     * What the database does to this row's foreign key when the referenced
     * row's id changes. Only meaningful on the foreign-key-owning side.
     */
    onUpdate?: ReferentialAction
  }
  ui?: {
    displayMode?: 'select'
    /**
     * Item-view (Relationship table) overrides for this to-many relationship
     * — columns, summed columns, and demotion to the compact picker (issue
     * #734). Ignored for single (`many: false`) relationships, which always
     * render inside the details card.
     */
    itemView?: RelationshipItemViewConfig
  }
}

export type JsonField<
  TTypeInfo extends TypeInfo = TypeInfo,
  TKey extends FieldKeys<TTypeInfo['fields']> = FieldKeys<TTypeInfo['fields']>,
> = BaseFieldConfig<TTypeInfo, TKey> & {
  type: 'json'
  validation?: {
    isRequired?: boolean
  }
  ui?: {
    placeholder?: string
    rows?: number
    formatted?: boolean
  }
}

/**
 * Type descriptor for virtual fields
 * Supports three formats:
 * 1. Primitive string: 'string', 'number', 'boolean', 'Date', etc.
 * 2. Import string: "import('decimal.js').Decimal"
 * 3. Type object descriptor: { value: Decimal, from: 'decimal.js', name: 'Decimal' }
 */
export type TypeDescriptor =
  | string
  | {
      /**
       * The type constructor or class
       * @example Decimal (from decimal.js)
       * @example MyCustomClass
       */
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Constructor can have any signature
      value: new (...args: any[]) => any
      /**
       * The module to import from
       * @example 'decimal.js'
       * @example '@myorg/custom-types'
       */
      from: string
      /**
       * Optional custom name (defaults to constructor.name)
       * Useful when constructor name doesn't match export name
       * @example 'Decimal' when constructor.name is different
       */
      name?: string
    }

export type VirtualField<
  TTypeInfo extends TypeInfo,
  TKey extends FieldKeys<TTypeInfo['fields']> = FieldKeys<TTypeInfo['fields']>,
> = BaseFieldConfig<TTypeInfo, TKey> & {
  type: 'virtual'
  virtual: true
}

/**
 * Generic field configuration type
 * Simplified to just BaseFieldConfig to reduce type complexity
 * Specific field types (TextField, IntegerField, etc.) are used by field builders
 * but at the config level we treat all fields uniformly
 */
/** Config-wide column defaults a field's validator reads when the field sets none of its own. */
export interface ValidationDefaults {
  timestampNativeType?: string
}

export type FieldConfig = BaseFieldConfig<TypeInfo>

type WithTypeInfo<
  TTypeInfo extends TypeInfo,
  TKey extends FieldKeys<TTypeInfo['fields']> = FieldKeys<TTypeInfo['fields']>,
> = BaseFieldConfig<TTypeInfo, TKey>

/**
 * The type every entry of `list()`'s `fields` object is checked against.
 *
 * Gated on `TTypeInfo['item']` being concrete (issue #1306): once a real,
 * generated `TypeInfo` is in hand (`list<Lists.Post.TypeInfo>({...})`), each
 * entry is checked against {@link WithTypeInfo} pinned to ITS OWN key, so a
 * field builder written the same way as every field in this repo — generic
 * over `TTypeInfo` — has that key flow all the way into its `hooks`, and
 * `GetFieldValueType` resolves precisely rather than falling back to
 * `unknown`.
 *
 * The pre-generation flow (`list({ fields: {...} })`, no explicit
 * `TTypeInfo`) has no per-field key to pin — `TTypeInfo` defaults to the
 * bare, unbound `TypeInfo`. The conditional keeps that flow on the untouched,
 * unkeyed index signature: a naked conditional type blocks TypeScript's
 * reverse-mapped-type inference from firing while `TTypeInfo` is itself
 * still being inferred, so this flow types exactly as it did before
 * `BaseFieldConfig` gained a key parameter at all.
 *
 * Each entry stays OPTIONAL, exactly as the index signature it replaces never
 * required any key at all: `list<Lists.X.TypeInfo>({...})` is additive type
 * safety over an already-generated config, not a completeness check, and a
 * type-level fixture testing one field's hook in isolation is a legitimate
 * partial `fields` object. A key outside `TTypeInfo['fields']` is still
 * refused — the mapped type has no index signature of its own.
 */
export type FieldsWithTypeInfo<TTypeInfo extends TypeInfo> =
  IsAny<TTypeInfo['item']> extends true
    ? { [key: string]: WithTypeInfo<TTypeInfo> }
    : { [K in FieldKeys<TTypeInfo['fields']>]?: WithTypeInfo<TTypeInfo, K> }

type ParseTypeString<T extends string> = T extends 'string'
  ? string
  : T extends 'number'
    ? number
    : T extends 'boolean'
      ? boolean
      : T extends 'Date'
        ? Date
        : T extends 'unknown'
          ? unknown
          : T extends `'${infer U}'`
            ? U
            : T extends `${infer U} | ${infer V}`
              ? ParseTypeString<U> | ParseTypeString<V>
              : T extends `import(${string}).${string}`
                ? any // eslint-disable-line @typescript-eslint/no-explicit-any -- Import types can't be resolved at compile time
                : unknown

/**
 * Extract field names as union of string literals
 *
 * @example
 * FieldKeys<{ title: TextField, content: TextField }> => 'title' | 'content'
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Generic utility type needs to accept any field record
export type FieldKeys<TFields extends Record<string, any>> = keyof TFields & string

/**
 * Get field config for a specific field name
 * Preserves the specific field type (TextField, PasswordField, etc.)
 *
 * @example
 * GetFieldConfig<{ title: TextField }, 'title'> => TextField
 */
export type GetFieldConfig<
  TFields extends Record<string, any>, // eslint-disable-line @typescript-eslint/no-explicit-any -- Generic utility type needs to accept any field record
  TFieldKey extends FieldKeys<TFields>,
> = TFields[TFieldKey]

type IsAny<T> = 0 extends 1 & T ? true : false

type StoredFieldValueType<TTypeInfo extends TypeInfo, TFieldKey extends PropertyKey> =
  IsAny<TTypeInfo['item']> extends true
    ? unknown
    : TFieldKey extends keyof TTypeInfo['item']
      ? TTypeInfo['item'][TFieldKey]
      : unknown

type IsSeveralKeys<TKey, TAll = TKey> = TKey extends unknown
  ? [TAll] extends [TKey]
    ? false
    : true
  : never

/**
 * One field's value type: its declared `outputType` when its static type
 * declares one, and otherwise the stored row's property — so a stored field is
 * typed by its contract column rather than left open.
 *
 * `unknown` when `TFieldKey` names several fields — the fallback for a
 * `FieldHooks<TTypeInfo>` instantiated with no key of its own (a third-party
 * field that doesn't thread {@link BaseFieldConfig}'s `TKey` through, or a
 * hand-authored `TypeInfo` used generically). Resolving a genuine union would
 * type each field's hook by the whole row: a `text()` hook would accept a
 * `Date` and reject its own `string`. At the real, generated-`TypeInfo`
 * instantiation (`list<Lists.Post.TypeInfo>({ fields: { title: text(...) } })`)
 * {@link FieldsWithTypeInfo} pins each field's own key before it ever reaches
 * here, so this guard is a fallback, not the common case (issue #1306).
 *
 * @example
 * GetFieldValueType<Lists.Post.TypeInfo, 'title'> => string
 */
export type GetFieldValueType<
  TTypeInfo extends TypeInfo,
  TFieldKey extends FieldKeys<TTypeInfo['fields']>,
> =
  IsSeveralKeys<TFieldKey> extends false ? DeclaredOrStoredValueType<TTypeInfo, TFieldKey> : unknown

type DeclaredOrStoredValueType<
  TTypeInfo extends TypeInfo,
  TFieldKey extends FieldKeys<TTypeInfo['fields']>,
> = [GetFieldConfig<TTypeInfo['fields'], TFieldKey>] extends [
  { outputType: infer O extends string },
]
  ? ParseTypeString<O>
  : [GetFieldConfig<TTypeInfo['fields'], TFieldKey>] extends [
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Mirrors TypeDescriptor's constructor signature
        { outputType: { value: new (...args: any[]) => infer I } },
      ]
    ? I
    : StoredFieldValueType<TTypeInfo, TFieldKey>

/**
 * TypeInfo interface for list type information
 * Provides a structured way to pass all type information for a list
 * Inspired by Keystone's TypeInfo pattern
 *
 * @template TKey - The list key/name (e.g., 'Post', 'User')
 * @template TFields - The fields configuration for the list
 * @template TDb - The app's generated `db` surface (ADR-0052's `DB`, the same
 *   type the generated `Context`/`BaseContext` instantiate). Defaults to
 *   `unknown`, never {@link AccessControlledDB} directly: the generated `DB`
 *   is an `interface` with no index signature (ADR-0032), so pinning the
 *   default there would make `TypeInfo` (bare, as every field builder bounds
 *   its own `TTypeInfo extends TypeInfo`) demand one from every list's real
 *   `db` and reject it as "index signature is missing" on every field. A
 *   `TypeInfo` written (or defaulted) without `TDb` keeps today's behaviour —
 *   `HookDb` resolves the hook's `context.db` to {@link AccessControlledDB}.
 * @template TItem - The output type (Prisma model type)
 * @template TCreateInput - The Prisma create input type
 * @template TUpdateInput - The Prisma update input type
 *
 * @example
 * ```typescript
 * type PostTypeInfo = {
 *   key: 'Post'
 *   fields: { title: TextField<...>, content: TextField<...> }
 *   item: Post
 *   inputs: {
 *     create: Prisma.PostCreateInput
 *     update: Prisma.PostUpdateInput
 *   }
 *   db: DB
 * }
 * ```
 */
export interface TypeInfo<
  TKey extends string = string,
  TFields extends Record<string, any> = Record<string, any>, // eslint-disable-line @typescript-eslint/no-explicit-any -- TypeInfo must accept any field record
  TDb = unknown,
> {
  key: TKey
  fields: TFields
  item: any // eslint-disable-line @typescript-eslint/no-explicit-any -- Item type is provided by Prisma and varies per list
  inputs: {
    create: any // eslint-disable-line @typescript-eslint/no-explicit-any -- Prisma input types are generated and vary per list
    update: any // eslint-disable-line @typescript-eslint/no-explicit-any -- Prisma input types are generated and vary per list
  }
  /**
   * What a caller receives from a read of this list — the stored row plus its
   * computed fields. `item` is the narrower stored row a hook sees, which
   * never carries a computed value (ADR-0027).
   */
  output?: unknown
  /**
   * Per-field declared-dependency facts (ADR-0051). `needs` is the field's
   * declared set as a union of column and relation keys; `item` is that set
   * resolved against the contract — exactly what the runtime hands the
   * field's `resolveOutput` hook, which is what makes reading an undeclared
   * column a compile error.
   *
   * Written by `pnpm generate`; absent on a hand-authored `TypeInfo`, where
   * a hook's `item` falls back to the whole stored row.
   */
  needs?: Record<string, { needs?: string; item?: unknown }>
  /**
   * The app's generated `db` surface — the same `DB` the generated `Context`
   * and `BaseContext` instantiate. A hook's `context` is keyed off it, so
   * `context.db.<misspelled list>` is a compile error and `context.db.<real
   * list>` is that list's own `SecuredList` (ADR-0052's amendment for
   * #1211/#1213).
   *
   * Written by `pnpm generate`; absent (or `unknown`) on a hand-authored
   * `TypeInfo`, where {@link HookDb} falls back to {@link AccessControlledDB}.
   */
  db?: TDb
  /**
   * The values {@link ListConfig.hookContext} declares. Written by
   * `pnpm generate`; absent on a hand-authored `TypeInfo`, where a hook reads
   * each as `unknown`.
   */
  hookContext?: unknown
}

/** The type of one value a list's {@link ListConfig.hookContext} declares. */
export type HookContextKind = 'boolean' | 'string' | 'number'

/** What a hook of this list receives as `hookContext`. */
export type HookContextOf<TTypeInfo extends TypeInfo> =
  IsAny<TTypeInfo> extends true
    ? Readonly<Record<string, unknown>>
    : unknown extends TTypeInfo['hookContext']
      ? Readonly<Record<string, unknown>>
      : Readonly<NonNullable<TTypeInfo['hookContext']>>

/**
 * The `db` surface a hook's `context` is keyed to: {@link TypeInfo.db} when
 * the `TypeInfo` carries a real one, else {@link AccessControlledDB} —
 * applied both where a hand-authored `TypeInfo` omits the member entirely
 * (mirrors {@link FieldNeedsItem}'s `NonNullable<TTypeInfo['needs']>` pattern
 * for the same reason) and where `TypeInfo`'s own `TDb` default (`unknown`)
 * is standing in for it.
 *
 * Also falls back for `TTypeInfo = any` — the untyped `list()` shape
 * (`OpenSaasConfig['lists']` is `Record<string, ListConfig<any>>`) — where
 * `TTypeInfo['db']` would otherwise resolve to bare `any` and poison every
 * `context.db.<list>` chain in the hook to `any`, turning a genuine
 * `noImplicitAny` violation on the caller's own code into a silent pass.
 *
 * A hand-authored `TypeInfo.db` (the third-party-field pattern) is trusted
 * as given, unlike `StackContext`/`StackBaseContext`'s `DB extends
 * StackDb<DB>` (`types/context.ts`): that self-referential constraint can't
 * be re-verified through this indexed-access alias applied to an
 * as-yet-unresolved `TTypeInfo` without rejecting every real, generated `DB`
 * as "index signature is missing" (see the constraint dropped from
 * `AccessContext` in `access/types.ts`, and from `TypeInfo`'s own `TDb`
 * above). So a `TypeInfo.db` naming a raw ORM client, rather than a `DB`
 * surface, is not caught here the way it would be on `StackContext`.
 */
export type HookDb<TTypeInfo extends TypeInfo> =
  IsAny<TTypeInfo> extends true
    ? AccessControlledDB
    : unknown extends TTypeInfo['db']
      ? AccessControlledDB
      : NonNullable<TTypeInfo['db']>

/**
 * The `item` a field's `resolveOutput` hook is handed: its declared
 * dependency set plus the list's system fields, resolved by `pnpm generate`
 * and read back off {@link TypeInfo.needs}. Falls back to the whole stored
 * row for a `TypeInfo` that carries no declared-dependency facts.
 */
export type FieldNeedsItem<TTypeInfo extends TypeInfo, TFieldKey extends PropertyKey> =
  NonNullable<TTypeInfo['needs']> extends infer TNeeds
    ? TFieldKey extends keyof TNeeds
      ? TNeeds[TFieldKey] extends { item: infer TItem }
        ? TItem
        : TTypeInfo['item']
      : TTypeInfo['item']
    : TTypeInfo['item']

/** The relationship fields a list declares, which an access filter may name. */
export type RelationFieldKey<TFields> = {
  [K in keyof TFields]-?: TFields[K] extends { type: 'relationship' } ? K : never
}[keyof TFields]

export type OperationAccess<
  T = Record<string, unknown>,
  TRelation extends PropertyKey = never,
  TCreateInput = Record<string, unknown>,
> = {
  query?: AccessControl<T, TRelation>
  /**
   * Receives the caller's `inputData`, so it can compare the new row with the
   * session: see {@link CreateAccessControl}. A filter type-checks here, but at runtime `create` accepts a `boolean` result only. There is no
   * existing row to scope with a filter, and — unlike `update`/`delete`,
   * which re-check a returned filter against the target row via
   * a read of the target — no equivalent re-check exists for a row that doesn't exist
   * in the database yet. A rule that returns a filter (or any other
   * non-boolean) throws `InvalidCreateAccessResultError` rather than being
   * treated as an allow (see #1009, ADR-0022, ADR-0030). A
   * rule over what defaults and hooks add belongs in a `validate` hook.
   */
  create?: CreateAccessControl<T, TRelation, TCreateInput>
  update?: AccessControl<T, TRelation>
  delete?: AccessControl<T, TRelation>
}

/**
 * List-level access control configuration
 * Supports two patterns:
 *
 * 1. Function shorthand - applies to all CRUD operations:
 *    `access: isAdmin`
 *
 * 2. Object form - configure operations individually:
 *    `access: { operation: { query: () => true, create: isAdmin } }`
 *
 * @example Function shorthand
 * ```typescript
 * const isAdmin = ({ session }) => session?.role === 'admin'
 *
 * list({
 *   access: isAdmin,  // Applies to query, create, update, delete
 *   fields: { ... }
 * })
 * ```
 *
 * @example Object form
 * ```typescript
 * list({
 *   access: {
 *     operation: {
 *       query: () => true,
 *       create: isAdmin,
 *       update: isOwner,
 *       delete: isAdmin,
 *     }
 *   },
 *   fields: { ... }
 * })
 * ```
 */
export type ListAccessControl<
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  T = any,
  TRelation extends PropertyKey = never,
  TCreateInput = Record<string, unknown>,
> =
  | AccessControl<T, TRelation>
  | {
      operation?: OperationAccess<T, TRelation, TCreateInput>
    }

/**
 * Hook arguments for the list-level `resolveInput` hook.
 * - create: resolvedData is CreateInput, item is undefined
 * - update: resolvedData is UpdateInput, item is the existing record
 */
export type ResolveInputHookArgs<
  TOutput = Record<string, unknown>,
  TCreateInput = Record<string, unknown>,
  TUpdateInput = Record<string, unknown>,
  TDb = AccessControlledDB,
  THookContext = Readonly<Record<string, unknown>>,
> =
  | {
      listKey: string
      operation: 'create'
      inputData: TCreateInput
      resolvedData: TCreateInput
      item: undefined
      context: import('../access/types.js').AccessContext<TDb>
      hookContext: THookContext
    }
  | {
      listKey: string
      operation: 'update'
      inputData: TUpdateInput
      resolvedData: TUpdateInput
      item: TOutput
      context: import('../access/types.js').AccessContext<TDb>
      hookContext: THookContext
    }

/**
 * Hook arguments for the list-level `validate` hook (renamed from `validateInput` for Keystone compatibility).
 * - create: resolvedData is CreateInput, item is undefined
 * - update: resolvedData is UpdateInput, item is the existing record
 * - delete: item is the item being deleted
 */
export type ValidateHookArgs<
  TOutput = Record<string, unknown>,
  TCreateInput = Record<string, unknown>,
  TUpdateInput = Record<string, unknown>,
  TDb = AccessControlledDB,
  THookContext = Readonly<Record<string, unknown>>,
> =
  | {
      listKey: string
      operation: 'create'
      inputData: TCreateInput
      resolvedData: TCreateInput
      item: undefined
      context: import('../access/types.js').AccessContext<TDb>
      hookContext: THookContext
      addValidationError: AddValidationError
    }
  | {
      listKey: string
      operation: 'update'
      inputData: TUpdateInput
      resolvedData: TUpdateInput
      item: TOutput
      context: import('../access/types.js').AccessContext<TDb>
      hookContext: THookContext
      addValidationError: AddValidationError
    }
  | {
      listKey: string
      operation: 'delete'
      item: TOutput
      context: import('../access/types.js').AccessContext<TDb>
      hookContext: THookContext
      addValidationError: AddValidationError
    }

/**
 * Hook arguments for the list-level `beforeOperation` hook.
 * - create: has inputData and resolvedData, no item
 * - update: has inputData, resolvedData, and item
 * - delete: has item only
 */
export type BeforeOperationHookArgs<
  TOutput = Record<string, unknown>,
  TCreateInput = Record<string, unknown>,
  TUpdateInput = Record<string, unknown>,
  TDb = AccessControlledDB,
  THookContext = Readonly<Record<string, unknown>>,
> =
  | {
      listKey: string
      operation: 'create'
      inputData: TCreateInput
      resolvedData: TCreateInput
      context: import('../access/types.js').AccessContext<TDb>
      hookContext: THookContext
    }
  | {
      listKey: string
      operation: 'update'
      inputData: TUpdateInput
      item: TOutput
      resolvedData: TUpdateInput
      context: import('../access/types.js').AccessContext<TDb>
      hookContext: THookContext
    }
  | {
      listKey: string
      operation: 'delete'
      item: TOutput
      context: import('../access/types.js').AccessContext<TDb>
      hookContext: THookContext
    }

/**
 * Hook arguments for the list-level `afterOperation` hook.
 * - create: has item, inputData, and resolvedData, no originalItem
 * - update: has item, originalItem, inputData, and resolvedData
 * - delete: has originalItem only
 *
 * An update whose resolved payload is empty writes nothing (and does not move
 * `updatedAt`) but still runs `afterOperation`, with `item` equal to
 * `originalItem`. A hook that must skip no-ops compares the two.
 */
export type AfterOperationHookArgs<
  TOutput = Record<string, unknown>,
  TCreateInput = Record<string, unknown>,
  TUpdateInput = Record<string, unknown>,
  TDb = AccessControlledDB,
  THookContext = Readonly<Record<string, unknown>>,
> =
  | {
      listKey: string
      operation: 'create'
      inputData: TCreateInput
      item: TOutput
      resolvedData: TCreateInput
      context: import('../access/types.js').AccessContext<TDb>
      hookContext: THookContext
    }
  | {
      listKey: string
      operation: 'update'
      inputData: TUpdateInput
      originalItem: TOutput
      item: TOutput
      resolvedData: TUpdateInput
      context: import('../access/types.js').AccessContext<TDb>
      hookContext: THookContext
    }
  | {
      listKey: string
      operation: 'delete'
      originalItem: TOutput
      context: import('../access/types.js').AccessContext<TDb>
      hookContext: THookContext
    }

/**
 * Hook arguments for the list-level beforeTransaction hook (#590 / ADR-0028).
 *
 * Runs BEFORE the write's transaction opens (outside it). Has input data but no
 * persisted `item`. For update/delete the existing `item` is best-effort:
 * present for the top-level target (resolved before the transaction opens) and
 * `undefined` for nested targets. For non-transactional side effects whose
 * compensation pairs with `afterTransaction`.
 */
export type BeforeTransactionHookArgs<
  TOutput = Record<string, unknown>,
  TCreateInput = Record<string, unknown>,
  TUpdateInput = Record<string, unknown>,
  TDb = AccessControlledDB,
  THookContext = Readonly<Record<string, unknown>>,
> =
  | {
      listKey: string
      operation: 'create'
      inputData: TCreateInput
      context: import('../access/types.js').AccessContext<TDb>
      hookContext: THookContext
    }
  | {
      listKey: string
      operation: 'update'
      inputData: TUpdateInput
      item: TOutput | undefined
      context: import('../access/types.js').AccessContext<TDb>
      hookContext: THookContext
    }
  | {
      listKey: string
      operation: 'delete'
      item: TOutput | undefined
      context: import('../access/types.js').AccessContext<TDb>
      hookContext: THookContext
    }

/**
 * Hook arguments for the list-level afterTransaction hook (#590 / ADR-0028).
 *
 * Runs AFTER the write's transaction settles and ALWAYS runs when the paired
 * `beforeTransaction` ran (symmetric bracket). The `status` discriminant tells
 * the hook whether the write committed or rolled back:
 *  - `committed`: the persisted `item`/`originalItem` are populated ONLY for the
 *    TOP-LEVEL record of the write. For NESTED lists they are `undefined` — the
 *    per-record persisted row is not reliably recoverable outside the
 *    transaction (recovering it would duplicate #569's in-transaction id-diff
 *    machinery), and these hooks fire at per-(list, operation) granularity, not
 *    per record. For per-record nested compensation use the in-transaction
 *    `afterOperation` (which receives the correct nested `item`);
 *    transaction-boundary hooks are for external-call compensation keyed off
 *    `status`/`inputData`.
 *  - `item` is the raw persisted row, the same one `afterOperation` receives —
 *    not the session's Field Visibility projection: columns the session cannot
 *    read are present and `resolveOutput` transforms are not applied.
 *  - `rolled-back`: NO persisted `item`; the hook gets `inputData` and the
 *    `error` that caused the rollback so it can compensate.
 */
export type AfterTransactionHookArgs<
  TOutput = Record<string, unknown>,
  TCreateInput = Record<string, unknown>,
  TUpdateInput = Record<string, unknown>,
  TDb = AccessControlledDB,
  THookContext = Readonly<Record<string, unknown>>,
> =
  | {
      listKey: string
      operation: 'create'
      status: 'committed'
      inputData: TCreateInput
      /** Persisted row — populated for the top-level list only; `undefined` for nested lists. */
      item: TOutput | undefined
      context: import('../access/types.js').AccessContext<TDb>
      hookContext: THookContext
    }
  | {
      listKey: string
      operation: 'create'
      status: 'rolled-back'
      inputData: TCreateInput
      error: unknown
      context: import('../access/types.js').AccessContext<TDb>
      hookContext: THookContext
    }
  | {
      listKey: string
      operation: 'update'
      status: 'committed'
      inputData: TUpdateInput
      /** Pre-write row — populated for the top-level list only; `undefined` for nested lists. */
      originalItem: TOutput | undefined
      /** Persisted row — populated for the top-level list only; `undefined` for nested lists. */
      item: TOutput | undefined
      context: import('../access/types.js').AccessContext<TDb>
      hookContext: THookContext
    }
  | {
      listKey: string
      operation: 'update'
      status: 'rolled-back'
      inputData: TUpdateInput
      originalItem: TOutput | undefined
      error: unknown
      context: import('../access/types.js').AccessContext<TDb>
      hookContext: THookContext
    }
  | {
      listKey: string
      operation: 'delete'
      status: 'committed'
      /** Pre-write row — populated for the top-level list only; `undefined` for nested lists. */
      originalItem: TOutput | undefined
      context: import('../access/types.js').AccessContext<TDb>
      hookContext: THookContext
    }
  | {
      listKey: string
      operation: 'delete'
      status: 'rolled-back'
      originalItem: TOutput | undefined
      error: unknown
      context: import('../access/types.js').AccessContext<TDb>
      hookContext: THookContext
    }

export type Hooks<
  TOutput = Record<string, unknown>,
  TCreateInput = Record<string, unknown>,
  TUpdateInput = Record<string, unknown>,
  TDb = AccessControlledDB,
  THookContext = Readonly<Record<string, unknown>>,
> = {
  resolveInput?: (
    args: ResolveInputHookArgs<TOutput, TCreateInput, TUpdateInput, TDb, THookContext>,
  ) => Promise<TCreateInput | TUpdateInput>
  validate?: (
    args: ValidateHookArgs<TOutput, TCreateInput, TUpdateInput, TDb, THookContext>,
  ) => Promise<void>
  beforeOperation?: (
    args: BeforeOperationHookArgs<TOutput, TCreateInput, TUpdateInput, TDb, THookContext>,
  ) => Promise<void>
  afterOperation?: (
    args: AfterOperationHookArgs<TOutput, TCreateInput, TUpdateInput, TDb, THookContext>,
  ) => Promise<void>
  /**
   * Side effect BEFORE the write's transaction opens (#590 / ADR-0028).
   * Runs OUTSIDE the transaction — for non-transactional work (external API
   * calls). Throwing aborts the write; the paired `afterTransaction` then fires
   * with `status: 'rolled-back'`. See {@link BeforeTransactionHookArgs}.
   */
  beforeTransaction?: (
    args: BeforeTransactionHookArgs<TOutput, TCreateInput, TUpdateInput, TDb, THookContext>,
  ) => Promise<void> | void
  /**
   * Side effect AFTER the write's transaction settles (#590 / ADR-0028).
   * ALWAYS runs when `beforeTransaction` ran; receives `committed | rolled-back`
   * + `error`. The persisted `item`/`originalItem` are present only on commit
   * AND only for the top-level record (`undefined` for nested lists). The
   * compensation half of the transaction-boundary bracket. See
   * {@link AfterTransactionHookArgs}.
   *
   * A throw is reported to `onAfterTransactionError`, never propagated: the
   * write's result is unchanged and every other compensator still runs.
   */
  afterTransaction?: (
    args: AfterTransactionHookArgs<TOutput, TCreateInput, TUpdateInput, TDb, THookContext>,
  ) => Promise<void> | void
  /**
   * @deprecated Use 'validate' instead. This alias is provided for backwards compatibility.
   */
  validateInput?: (
    args: ValidateHookArgs<TOutput, TCreateInput, TUpdateInput, TDb, THookContext>,
  ) => Promise<void>
}

/**
 * The five referential actions a foreign key can carry, in the ORM's own
 * spelling so the generated contract re-emits the value verbatim.
 */
export type ReferentialAction = 'cascade' | 'restrict' | 'noAction' | 'setNull' | 'setDefault'

/**
 * A single field reference within a model-level {@link ListIndex}: the
 * OpenSaaS field name, bare or wrapped. An index column carries no sort
 * direction (ADR-0040); a `sort` key on the wrapped form is refused at
 * generation.
 */
export type ListIndexFieldRef = string | { field: string }

/**
 * A model-level unique constraint or index spanning one or more of a list's
 * own fields. See {@link ListConfig.db}'s `indexes` for the full explanation
 * and examples (#864, #918).
 */
export type ListIndex = {
  /**
   * The fields participating in this index/constraint, in declaration order.
   * OpenSaaS field names, not raw database column names.
   *
   * One or more fields — a named single-column constraint is as legitimate
   * as a composite one. Field-level `isIndexed` remains the sugar for the
   * unnamed single-column case; this is the full form when a name is needed.
   */
  fields: ListIndexFieldRef[]
  /**
   * Emit a unique constraint instead of an index.
   * @default false
   */
  unique?: boolean
  /**
   * The constraint/index's wire name, emitted as the contract's `name:`.
   */
  name?: string
  /**
   * A partial index's predicate: raw SQL, the body of a `WHERE` clause without
   * the keyword. Written in database column names. A unique entry with `where`
   * is a partial unique index rather than a unique constraint. It must also carry a `name`, which is adopted as the index's exact name.
   *
   * Drift detection compares this text byte-for-byte with how PostgreSQL
   * prints the predicate back, so write it in that form — copy it from the
   * `WHERE` clause of `pg_indexes.indexdef` (`("twilioSid" <> ''::text)`).
   */
  where?: string
}

/**
 * A table-level foreign key constraint spanning one or more of a list's own
 * fields. It declares a constraint only: it adds no relationship, include or
 * `connect` semantics. See {@link ListConfig.db}'s `foreignKeys`.
 */
export type ListForeignKey = {
  /**
   * This list's own OpenSaaS field names, in constraint order. A to-one
   * relationship that owns its foreign key resolves to its `<field>Id` column.
   */
  fields: ListIndexFieldRef[]
  references: {
    /** The referenced list's key. */
    list: string
    /**
     * The referenced list's field names, positionally matching `fields`. Must
     * equal a declared unique on that list (`db.indexes` with `unique: true`,
     * or a single-field `isIndexed: 'unique'`), or be `['id']`.
     */
    fields: string[]
  }
  onDelete?: ReferentialAction
  onUpdate?: ReferentialAction
  /** The constraint's exact physical name, adopted verbatim. */
  name?: string
}

/**
 * Internal list configuration type (after normalization by list() function)
 * Access control is always in object form internally.
 * Use list() function which accepts both function shorthand and object form.
 */
export type ListConfig<TTypeInfo extends TypeInfo> = {
  fields: FieldsWithTypeInfo<TTypeInfo>
  /**
   * The to-one relationship that says whose row this is. Each user then sees
   * and changes only their own rows, compared with `session.userId`, and a new
   * row belongs to the signed-in user. It must point at the list whose ids
   * `session.userId` holds.
   *
   * It fills in what the list does not say itself: `query`, `update` and
   * `delete` scoped to the owner, `create` for anyone signed in, and `create`
   * and `update` rules on the owner field that refuse naming someone else. An
   * access rule you write for one of those slots replaces that slot only.
   *
   * Takes effect through `list()`.
   *
   * @example Anyone can read a published post; only its author can change it
   * ```typescript
   * Post: list({
   *   ownedBy: 'author',
   *   fields: { title: text(), author: relationship({ ref: 'User.posts' }) },
   *   access: { operation: { query: isPublishedOrOwn } },
   * })
   * ```
   */
  ownedBy?: FieldKeys<TTypeInfo['fields']>
  /**
   * Access control configuration for this list (normalized object form).
   * The list() function normalizes function shorthand to this object form.
   */
  access?: {
    operation?: OperationAccess<
      TTypeInfo['item'],
      RelationFieldKey<TTypeInfo['fields']>,
      TTypeInfo['inputs']['create']
    >
  }
  hooks?: Hooks<
    TTypeInfo['item'],
    TTypeInfo['inputs']['create'],
    TTypeInfo['inputs']['update'],
    HookDb<TTypeInfo>,
    HookContextOf<TTypeInfo>
  >
  /**
   * What a write may tell its own hooks: the keys it can pass as
   * `hookContext`, each a `'boolean'`, `'string'` or `'number'` and each
   * optional. Every list and field hook of that write reads them from
   * `args.hookContext`, which is `{}` when the write sent none.
   *
   * It is never stored, a write made inside a hook does not inherit it, and
   * only server code can send it: no MCP tool, admin form or procedure input
   * reaches it.
   *
   * @example Skip a dispatch the caller already made
   * ```typescript
   * Enrolment: list({
   *   hookContext: { dispatchedByCaller: 'boolean' },
   *   fields: { status: text() },
   *   hooks: {
   *     afterTransaction: async ({ status, hookContext }) => {
   *       if (status === 'committed' && !hookContext.dispatchedByCaller) await dispatch()
   *     },
   *   },
   * })
   *
   * await context.db.Enrolment.update({
   *   where: { id },
   *   data: { status: 'enrolled' },
   *   hookContext: { dispatchedByCaller: true },
   * })
   * ```
   */
  hookContext?: Record<string, HookContextKind>
  /**
   * Database configuration for this list (model level)
   */
  db?: {
    /**
     * Custom database table name. Carried on the contract model as `table`,
     * so the model name (the list key) can differ from the physical table.
     *
     * Useful when the model name (the list key) must differ from the
     * physical table name — e.g. adopting an existing better-auth installation
     * whose tables were created under a different name.
     *
     * @example
     * ```typescript
     * AuthUser: list({ fields: { ... }, db: { map: 'user' } })
     * // Contract: model AuthUser has table 'user'
     * ```
     */
    map?: string
    /**
     * Database schema for this model (Postgres multi-schema). Carried on the
     * contract model as its `namespace`.
     *
     * The schema must also appear in {@link DatabaseConfig.schemas}, which the
     * contract collects into its own `namespaces` list — Prisma resolves a
     * model's `namespace` against that list.
     *
     * Useful when adopting an existing installation whose tables live in a
     * non-`public` schema — e.g. a separate-schema better-auth layout.
     *
     * @example
     * ```typescript
     * AuthUser: list({ fields: { ... }, db: { schema: 'auth' } })
     * // Contract: model AuthUser has namespace 'auth'
     * ```
     */
    schema?: string
    /**
     * Per-list override for auto-injected `createdAt`/`updatedAt` timestamp columns.
     *
     * Takes precedence over the global `db.timestamps` setting:
     * - `true` forces auto-timestamps on for this list, even when the global default is off.
     * - `false` forces them off for this list, even when enabled globally.
     * - `undefined` (the default) falls back to the global `db.timestamps` setting.
     *
     * When timestamps resolve to on but the list already declares its own `createdAt`/
     * `updatedAt` field, the auto column is skipped for the declared field(s) so Prisma
     * never sees a duplicate column.
     *
     * @example Opt a single list out of timestamps even when enabled globally
     * ```typescript
     * Production: list({
     *   fields: { name: text() },
     *   db: { timestamps: false },
     * })
     * ```
     */
    timestamps?: boolean
    /**
     * How this list's `id` is minted, overriding the config-level
     * `db.idField` default (ADR-0048). A plugin pins this on every list it
     * injects so an app-level default cannot reach a table it owns.
     *
     * Refused on a singleton list: a singleton's id is derived from
     * `isSingleton`, and that is the one knob.
     *
     * @example A list with a serial integer key
     * ```typescript
     * Invoice: list({
     *   fields: { total: integer() },
     *   db: { idField: 'int autoincrement' },
     * })
     * ```
     */
    idField?: IdFieldStrategy
    /**
     * Also give the `id` column a database default, so an insert that names no
     * id succeeds. The stack still mints the id of every row it creates.
     *
     * Set it on a junction list over a Prisma 7 implicit many-to-many table
     * while an older app that writes only the pair shares the database.
     * `opensaas migrate junction-ids` then sets the default as it adds the
     * column. An `'int autoincrement'` id already has one.
     */
    idDatabaseDefault?: boolean
    /**
     * Model-level unique constraints and indexes spanning one or more of
     * this list's own fields (#864, #918). See the [reference
     * docs](https://stack.opensaas.au/docs/reference/config-api#dbindexes)
     * for the full explanation, arity, and error conditions.
     *
     * Field-level `isIndexed` (on a scalar or relationship field) is the
     * sugar for the unnamed single-column case. `db.indexes` is the full
     * form — reach for it when a constraint needs a `name` or spans more
     * than one column. Arity is incidental: each entry names one or more of
     * the list's own OpenSaaS field names, not raw database column names.
     * The generator resolves each to its underlying column — a scalar
     * field's own name (unaffected by `db.map`), or a relationship field's
     * foreign key column (`<field>Id`) when this side owns it.
     *
     * An index column carries no sort direction (ADR-0040): a `sort` key on
     * an entry's field reference fails `pnpm generate` naming the list and
     * the entry.
     *
     * A **unique** entry is the load-bearing case: it's the database-level
     * backstop for a business rule concurrent writes could otherwise both
     * slip past (e.g. "one booking per student per production", or a
     * single-column unique a live table already enforces under a name Prisma
     * wouldn't derive) — something a hook's existence check cannot close on
     * its own, and can't be retrofitted once duplicate rows exist. An
     * **index** (non-unique) entry is the equivalent performance-only case
     * (a hot lookup path).
     *
     * Two conditions fail `pnpm generate` with an error naming the list and
     * the entry: an empty `fields` array, and a single-field entry that
     * indexes the exact column a field-level `isIndexed` on the same list
     * already indexes (the error also names that field and its `isIndexed`
     * value — one of the two should be removed). An entry naming a field the
     * list doesn't have, a virtual field, a to-many relationship, or the
     * non-FK side of a one-to-one relationship fails the same way, naming
     * the bad field too — no entry is ever silently dropped or emitted as
     * invalid Prisma.
     *
     * `createdAt`/`updatedAt` are a valid entry even when the list has no
     * matching declared field — an entry may name either as long as the
     * list's auto-timestamps (`db.timestamps`, global or per-list) are
     * enabled for that column, since the auto-injected column has no `@map`
     * of its own and its Prisma field name is exactly `createdAt`/`updatedAt`.
     *
     * @example One audition per student per production (composite unique)
     * ```typescript
     * Audition: list({
     *   fields: {
     *     student: relationship({ ref: 'Student.auditions' }),
     *     production: relationship({ ref: 'Production.auditions' }),
     *   },
     *   db: {
     *     indexes: [{ fields: ['student', 'production'], unique: true }],
     *   },
     * })
     * // Contract: a unique constraint on [studentId, productionId]
     * ```
     *
     * @example Hot lookup path (composite index) with a name
     * ```typescript
     * AuthVerification: list({
     *   fields: {
     *     identifier: text(),
     *     createdAt: timestamp(),
     *   },
     *   db: {
     *     indexes: [
     *       {
     *         fields: ['identifier', 'createdAt'],
     *         name: 'AuthVerification_identifier_createdAt_idx',
     *       },
     *     ],
     *   },
     * })
     * ```
     *
     * @example Naming a single-column unique constraint
     * ```typescript
     * RateLimit: list({
     *   fields: { key: text() }, // no isIndexed here — db.indexes owns this column instead
     *   db: {
     *     indexes: [{ fields: ['key'], unique: true, name: 'RateLimit_key_key' }],
     *   },
     * })
     * // Setting key's own isIndexed too would duplicate this constraint and
     * // fail generation — one of the two must own the column.
     * ```
     */
    indexes?: ListIndex[]
    /**
     * Table-level foreign key constraints, including composite ones that
     * reference a composite unique on the target. Constraint-only: no
     * relationship, include or `connect` semantics come with it.
     *
     * `fields` resolve to columns the way `db.indexes` does. `references.fields`
     * must equal a declared unique on the target or its id; generation refuses
     * an unknown or virtual field, a to-many field, mismatched arity, and a
     * reference set that is not a declared unique.
     *
     * @example
     * ```typescript
     * LessonSourceSlot: list({
     *   fields: { enrolment: text(), student: text(), lessonTerm: text() },
     *   db: {
     *     foreignKeys: [
     *       {
     *         fields: ['enrolment', 'student', 'lessonTerm'],
     *         references: { list: 'Enrolment', fields: ['id', 'student', 'lessonTerm'] },
     *         onDelete: 'restrict',
     *         onUpdate: 'restrict',
     *       },
     *     ],
     *   },
     * })
     * ```
     */
    foreignKeys?: ListForeignKey[]
  }
  mcp?: ListMcpConfig
  /**
   * Restricts this list to a single record (singleton pattern)
   * When true:
   * - Prevents creating multiple records
   * - Auto-creates the single record on first access (if autoCreate: true, which is the default,
   *   and the list's `query` access rule answers a strict `true`, or the context is `sudo`)
   * - Provides a get() method for easy access to the singleton
   * - Blocks delete and the many-row read surface
   * - Changes UI to show edit form instead of list view
   *
   * @example Simple boolean (auto-create enabled)
   * ```typescript
   * isSingleton: true
   * ```
   *
   * @example With options
   * ```typescript
   * isSingleton: {
   *   autoCreate: false  // Don't auto-create, must be created manually
   * }
   * ```
   */
  isSingleton?:
    | boolean
    | {
        /**
         * Auto-create the singleton record on first access using field defaults.
         *
         * Fires only for a `query` access rule that answers a strict `true`, or
         * under `sudo`. A rule that answers a filter, answers `false`, or is
         * absent makes `get()` answer `null` and write nothing — a filter-scoped
         * singleton needs `query: () => true` with the scoping moved onto the
         * fields if the row is to be auto-created.
         * @default true
         */
        autoCreate?: boolean
      }
  /**
   * UI configuration for this list (admin interface).
   *
   * Mirrors Keystone's list-level `ui` block. Currently only `listView`
   * defaults (columns + sort) are supported.
   */
  ui?: ListUIConfig<TTypeInfo>
}

/**
 * List-level UI configuration for the admin interface.
 *
 * Mirrors Keystone's `ui` block on a list. List-view defaults (column
 * selection/order and default sort) and the label field are supported
 * today; other Keystone concerns (`label`, `description`) are intentionally
 * deferred as they cover navigation text rather than list-view or
 * row-labelling defaults.
 */
export type ListUIConfig<TTypeInfo extends TypeInfo = TypeInfo> = {
  /**
   * Default list-view (table) configuration for this list, mirroring
   * Keystone's `ui.listView`.
   */
  listView?: ListViewUIConfig<TTypeInfo>
  /**
   * Item-view (record edit page) configuration for this list — controls the
   * placement/order of the shape-derived Relationship-table sections (issue
   * #734). When omitted, sections appear in field-declaration order and the
   * layout is derived purely from the number of to-many relationships.
   */
  itemView?: ItemViewUIConfig
  /**
   * The field used to represent a row as a single label — in relationship
   * cells, dropdown options, and page headings. Must reference a declared,
   * non-relationship field on this list.
   *
   * When omitted, resolves via `getLabelFieldName`'s fallback order: `name`
   * → `title` → `id` (first field that exists on the list).
   *
   * @example
   * ```typescript
   * ui: { labelField: 'email' }
   * ```
   */
  labelField?: string
  /**
   * The list's plural, for the admin's confirmations ("Delete 3 people?"). When
   * omitted the list name is pluralised by English rules (Category →
   * categories), which suits regular names only.
   *
   * @example
   * ```typescript
   * ui: { plural: 'People' }
   * ```
   */
  plural?: string
  /**
   * Opt this list into an access-scoped record count next to its Admin chrome
   * nav item (issue #735). Default `false` — no count query runs for lists that
   * don't opt in. The count is fetched through the secured context, so it only
   * ever reflects what the current session may see; a list whose `query` the
   * session's vocabulary denies renders no count rather than a misleading zero.
   *
   * @example
   * ```typescript
   * ui: { navCount: true }
   * ```
   */
  navCount?: boolean
  /**
   * Opt this list's label column into an initials-avatar Cell (issue #735) — an
   * initials bubble whose text and colour derive deterministically from the row,
   * rendered ahead of the emphasized {@link getItemLabel Item label}. Default
   * `false` (text-only label). A per-field cell override (`ui.cell`) on the
   * label field still wins.
   *
   * @example
   * ```typescript
   * ui: { avatar: true }
   * ```
   */
  avatar?: boolean
  /**
   * Hide every Create affordance for this list in the admin UI — the list
   * header, the empty state, the dashboard quick actions and a relationship
   * table's create drawer — and render the `/create` route as not-found.
   * Takes a boolean, or a function of the session resolved on the server. Only
   * what the UI offers changes; access control, hooks and server actions are
   * untouched, so a write that bypasses the UI behaves exactly as before.
   *
   * @example
   * ```typescript
   * ui: { hideCreate: ({ session }) => session?.role !== 'SUPPORT' }
   * ```
   */
  hideCreate?: ListUIOption<boolean>
  /**
   * Hide every Delete affordance for this list in the admin UI — the list view
   * (row and bulk) and the item view. Same shape and guarantees as
   * {@link ListUIConfig.hideCreate}.
   *
   * @example
   * ```typescript
   * ui: { hideDelete: true }
   * ```
   */
  hideDelete?: ListUIOption<boolean>
}

/**
 * A list-level UI option: a literal, or a function of the live session
 * resolved on the server. The function never crosses to the client.
 */
export type ListUIOption<TValue> =
  | TValue
  | ((args: {
      session: import('../access/types.js').AccessContext['session']
      context: import('../access/types.js').AccessContext
    }) => TValue | Promise<TValue>)

/**
 * Item-view (record edit page) configuration, mirroring the `ui.listView`
 * shape but for the shape-derived item layout (issue #734).
 *
 * The layout itself — single card / two-column split / stacked — is derived
 * from the number of to-many relationships rendered as Relationship tables and
 * needs no configuration. This block only reorders those sections; the
 * per-relationship column/sum/picker overrides live on the relationship field
 * (`ui.itemView`, see {@link RelationshipItemViewConfig}).
 */
export type ItemViewUIConfig = {
  /**
   * The order of the Relationship-table sections, by their to-many
   * relationship field name. Listed fields come first in this order; any
   * to-many relationship not listed keeps its declaration order after them.
   *
   * @example
   * ```typescript
   * ui: { itemView: { order: ['orders', 'reviews'] } }
   * ```
   */
  order?: string[]
  /**
   * The mode the item view renders its fields in. `'read'` renders every field
   * read-only with no Save action; relationship sections still render. Takes a
   * value, or a function of the session resolved on the server. Defaults to
   * `'edit'`. UI-only: access control and server actions are unchanged.
   *
   * @example
   * ```typescript
   * ui: { itemView: { defaultFieldMode: 'read' } }
   * ```
   */
  defaultFieldMode?: ListUIOption<'edit' | 'read'>
}

/**
 * A button variant for a custom Bulk action, matching the admin UI's Button
 * variants. Serializable — it crosses to the client selection bar as a plain
 * string.
 */
export type BulkActionVariant =
  'default' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'link'

/**
 * Arguments passed to a custom Bulk action's server-side `handler` (issue #736).
 *
 * The handler runs entirely server-side — it is NEVER serialized to the client —
 * and must do all of its work through the SECURED `context` (never raw Prisma),
 * so per-row access control still applies and a denied row is a Silent failure.
 */
export interface BulkActionContext {
  /** The list the action was invoked on (PascalCase list key). */
  listKey: string
  /** The explicit set of selected row ids the admin chose. */
  ids: string[]
  /**
   * The access-scoped context. All database work MUST go through `context.db`
   * so the list's access control and hooks are enforced for every id.
   */
  context: import('../access/types.js').AccessContext
}

/**
 * The outcome a Bulk action `handler` returns. The optional `message` is shown
 * in the selection bar's status line once the action completes; returning
 * nothing yields a generic completion message.
 */
export interface BulkActionResult {
  /** Human-readable outcome shown to the admin (e.g. "Published 3 of 5"). */
  message?: string
  /**
   * How many of the selected rows the handler changed. When it is fewer than
   * were selected, the status line is a warning and says what may have stopped
   * the rest. Leave it out for an action that changes no rows.
   */
  changed?: number
}

/**
 * A list-specific custom Bulk action declared in `ui.listView.bulkActions`
 * (issue #736). Rendered as a button in the list view's selection bar, in
 * declaration order, alongside the built-in Delete.
 *
 * SERIALISATION BOUNDARY: only `key`, `label`, `variant` and `destructive`
 * cross to the client (as plain data). `handler` and `hasAccess` are
 * server-side functions and never leave the server — the client sends `key`
 * back through the generic server action, which looks the handler up and runs
 * it with the freshly-rebuilt secured context.
 *
 * Dispatch requires the list's `query` operation access; a handler with side
 * effects outside `context.db` still needs its own `hasAccess`.
 */
export interface BulkAction {
  /**
   * Stable identifier the client echoes back to dispatch this action
   * server-side. Must be unique within the list.
   */
  key: string
  /** Button label shown in the selection bar. */
  label: string
  /** Button variant (defaults to `'outline'`). */
  variant?: BulkActionVariant
  /**
   * When true, the admin is asked to confirm before the action runs, reusing
   * the same confirmation affordance as the built-in Delete.
   */
  destructive?: boolean
  /**
   * Optional visibility gate, evaluated server-side against the session before
   * the button is offered (user story 14 — "only see actions I may perform").
   * Only `true` shows the button and runs the action; anything else (or a
   * throw) hides it and refuses it on dispatch.
   *
   * This ONLY controls visibility; the `handler` always runs through the
   * secured context, so per-row access is enforced regardless. It is also
   * re-checked server-side on dispatch, so a hidden action cannot be invoked.
   */
  hasAccess?: (args: {
    session: import('../access/types.js').Session | null
    context: import('../access/types.js').AccessContext
    listKey: string
  }) => boolean | Promise<boolean>
  /**
   * The server-side handler. Receives the selected ids and the secured
   * `context`, bound to one transaction around the whole handler, so a throw
   * rolls back every write it made. Do all work through `context.db`, and keep
   * slow external calls out of it: they hold the transaction open. Returns an
   * optional `{ message }` shown in the status line when the action completes.
   */
  handler: (args: BulkActionContext) => BulkActionResult | void | Promise<BulkActionResult | void>
}

/**
 * The icons a Row action may name. Serialisable — the name crosses to the
 * client row menu as a plain string and the admin UI maps it to its own icon.
 */
export type RowActionIcon =
  | 'archive'
  | 'check'
  | 'copy'
  | 'download'
  | 'eye'
  | 'eye-off'
  | 'flag'
  | 'lock'
  | 'mail'
  | 'refresh'
  | 'send'
  | 'star'
  | 'trash'
  | 'undo'
  | 'unlock'
  | 'upload'

/**
 * A list's primary key at its own type: the generated item's `id` when the
 * list is typed through its `TypeInfo`, else {@link ListIdValue}.
 */
export type RowActionId<TTypeInfo extends TypeInfo = TypeInfo> =
  IsAny<TTypeInfo['item']> extends true
    ? ListIdValue
    : TTypeInfo['item'] extends { id: infer TId }
      ? TId
      : ListIdValue

/**
 * Arguments passed to a Row action's server-side `handler`. The handler runs
 * entirely on the server and must do its work through the secured `context`.
 */
export interface RowActionContext<TTypeInfo extends TypeInfo = TypeInfo> {
  /** The list the action was invoked on (PascalCase list key). */
  listKey: string
  /**
   * The id of the row the action targets, parsed through the list's id type:
   * a `number` on an `int autoincrement` list, a `string` on a `uuid7` or
   * `cuid2` one. Pass it straight to `context.db.<List>.update({ where: { id } })`.
   */
  id: RowActionId<TTypeInfo>
  /**
   * The row as this session reads it, re-read through the secured context at
   * dispatch after the row lock is taken: its own columns, foreign keys and
   * computed fields, with no relations.
   */
  item: Record<string, unknown>
  /**
   * The access-scoped context, bound to the dispatch's transaction. All
   * database work MUST go through `context.db` so the list's access control
   * and hooks are enforced, and so it commits or rolls back with the check.
   */
  context: import('../access/types.js').AccessContext
}

/**
 * The outcome a Row action `handler` returns. The optional `message` is shown
 * in the list view's status line; returning nothing yields a generic
 * completion message.
 */
export interface RowActionResult {
  /** Human-readable outcome shown to the admin (e.g. "Published"). */
  message?: string
  /** `0` when the handler changed nothing, which makes the status line a warning that says what may have stopped it. */
  changed?: number
}

/**
 * A list-specific Row action declared in `ui.listView.rowActions`, offered in
 * each row's menu after the built-in Edit and Copy link, and before Delete.
 *
 * Only `key`, `label`, `icon` and `destructive` cross to the client. `hasAccess`,
 * `isAvailable` and `handler` stay on the server: the client sends `key` and
 * the row id back through the generic server action, which re-checks
 * `hasAccess`, then opens a transaction, takes a row lock on the row, re-reads
 * it through the secured context, re-runs `isAvailable` and only then runs the
 * handler.
 */
export interface RowAction<TTypeInfo extends TypeInfo = TypeInfo> {
  /**
   * Stable identifier the client echoes back to dispatch this action. Must be
   * unique within the list.
   */
  key: string
  /** Menu item label. */
  label: string
  /** Optional icon shown beside the label. */
  icon?: RowActionIcon
  /**
   * When true, the menu item is styled as destructive and the admin is asked
   * to confirm before the action runs.
   */
  destructive?: boolean
  /**
   * Optional visibility gate, resolved once per request against the session.
   * Only `true` shows the action and runs it; anything else (or a throw) hides
   * it on every row and refuses it on dispatch. Re-checked on dispatch before
   * the row is read or locked.
   */
  hasAccess?: (args: {
    session: import('../access/types.js').Session | null
    context: import('../access/types.js').AccessContext
    listKey: string
  }) => boolean | Promise<boolean>
  /**
   * Optional per-row gate, evaluated on the server for every row the list view
   * renders and again on dispatch against the re-read row. It must be
   * synchronous, so a page of rows never fans out into queries; a throw or a
   * non-boolean result (a Promise) counts as unavailable. `item` carries
   * the row's own columns, foreign keys and computed fields, with no relations.
   *
   * @example
   * ```typescript
   * isAvailable: ({ item }) => item.status !== 'published'
   * ```
   */
  isAvailable?: (args: {
    item: Record<string, unknown>
    session: import('../access/types.js').Session | null
  }) => boolean
  /**
   * The server-side handler. Receives the row and the secured `context`; do all
   * work through `context.db`. Returns an optional `{ message }` shown in the
   * list view's status line.
   *
   * It runs inside a transaction that holds a row lock on the target row, so
   * its `context.db` writes commit atomically with the `hasAccess` and
   * `isAvailable` checks, a throw rolls them back, and a concurrent dispatch on
   * the same row waits and then re-checks against what this one committed.
   * The lock is held for as long as the handler runs: keep slow external
   * calls short, or make them after the handler returns.
   */
  handler: (
    args: RowActionContext<TTypeInfo>,
  ) => RowActionResult | void | Promise<RowActionResult | void>
}

/**
 * A Preset view declared in `ui.listView.presets`, shown as a tab above the
 * list view's Filter builder and opened by `?preset=<key>`.
 *
 * Only `key`, `label` and the active preset's `search` cross to the client, and
 * that `search` has every token naming a field the session can never read
 * removed first. `search` and `hasAccess` run on
 * the server for each request, so a shared `?preset=` link resolves against
 * the recipient's own session. The resolved `search` runs through the same
 * filter engine and secured context as a typed `?search=`, so a preset can
 * only narrow what the session may already see.
 */
export interface PresetView<TTypeInfo extends TypeInfo = TypeInfo> {
  /**
   * Stable identifier carried in `?preset=<key>`. Must be unique within the
   * list.
   */
  key: string
  /** Tab label. */
  label: string
  /**
   * The preset's filter query in the `?search=` grammar, or a function of the
   * session returning one. Resolved on the server per request; a throw falls
   * back to the plain list. `author:#<id>` matches exactly one related record;
   * any other value built from data goes through `quoteFilterValue`, so it
   * reads back as exactly one value however it is spelled.
   *
   * @example
   * ```typescript
   * search: ({ session }) => `status:draft author:#${session?.userId ?? ''}`
   * ```
   *
   * @example
   * ```typescript
   * search: ({ session }) => `title:${quoteFilterValue(String(session?.name ?? ''))}`
   * ```
   */
  search:
    | string
    | ((args: {
        session: import('../access/types.js').Session | null
        context: import('../access/types.js').AccessContext<HookDb<TTypeInfo>>
        listKey: string
      }) => string | Promise<string>)
  /**
   * Optional sort applied while the preset is open. It goes through the same
   * sort validation as `initialSort` and `?sort=`, so a field this session
   * cannot order by is ignored. When omitted, `initialSort` applies.
   */
  sort?: {
    /** The field to sort by. */
    field: string
    /** The sort direction. */
    direction: 'asc' | 'desc'
  }
  /**
   * Optional visibility gate, resolved per request against the session.
   * Only `true` opens the tab; anything else (or a throw) hides it, and a
   * `?preset=` link to it opens the plain list instead.
   */
  hasAccess?: (args: {
    session: import('../access/types.js').Session | null
    context: import('../access/types.js').AccessContext<HookDb<TTypeInfo>>
    listKey: string
  }) => boolean | Promise<boolean>
}

/**
 * Default list-view (table) configuration for a list, mirroring Keystone's
 * `ui.listView`.
 *
 * When omitted, the admin UI falls back to its existing defaults: every
 * field whose own `ui.listView.defaultColumn` declaration holds is shown as
 * a column (see {@link BaseFieldConfig.ui}) and no default sort is applied.
 */
export type ListViewUIConfig<TTypeInfo extends TypeInfo = TypeInfo> = {
  /**
   * The fields to show as columns in the list table, in order.
   *
   * Drives both the column **selection** and their **order**. When omitted,
   * every field whose own `ui.listView.defaultColumn` declaration holds is
   * shown (current default behaviour).
   *
   * @example
   * ```typescript
   * ui: { listView: { initialColumns: ['title', 'status', 'author'] } }
   * ```
   */
  initialColumns?: string[]
  /**
   * The default sort applied to the list table.
   *
   * When omitted, no default sort is applied (current default behaviour).
   *
   * @example
   * ```typescript
   * ui: { listView: { initialSort: { field: 'createdAt', direction: 'desc' } } }
   * ```
   */
  initialSort?: {
    /** The field to sort by. Must be a field defined on the list. */
    field: string
    /** The sort direction. */
    direction: 'asc' | 'desc'
  }
  /**
   * Custom list-specific Bulk actions shown in the list view's selection bar,
   * in declaration order, alongside the built-in Delete (issue #736). Each
   * action's `handler` runs server-side over the selected ids through the
   * secured context; only serializable metadata (`key`/`label`/`variant`/
   * `destructive`) crosses to the client.
   *
   * @example
   * ```typescript
   * ui: {
   *   listView: {
   *     bulkActions: [
   *       {
   *         key: 'publish',
   *         label: 'Publish',
   *         handler: async ({ ids, context }) => {
   *           let n = 0
   *           for (const id of ids) {
   *             const r = await context.db.Post.update({
   *               where: { id },
   *               data: { status: 'published' },
   *             })
   *             if (r) n++
   *           }
   *           return { message: `Published ${n} of ${ids.length}` }
   *         },
   *       },
   *     ],
   *   },
   * }
   * ```
   */
  bulkActions?: BulkAction[]
  /**
   * Custom Row actions offered in each row's menu, in declaration order,
   * between the built-in Edit / Copy link and Delete. `hasAccess` is resolved
   * once per request and `isAvailable` per row on the server, so a row only
   * offers the actions that apply to it. Dispatch re-reads the row through
   * the secured context and re-runs both checks before the `handler` runs; a
   * row that is missing, denied or no longer eligible reports the same
   * "not run" outcome.
   *
   * @example
   * ```typescript
   * ui: {
   *   listView: {
   *     rowActions: [
   *       {
   *         key: 'publish',
   *         label: 'Publish now',
   *         icon: 'send',
   *         isAvailable: ({ item }) => item.status !== 'published',
   *         handler: async ({ id, context }) => {
   *           const post = await context.db.Post.update({
   *             where: { id },
   *             data: { status: 'published' },
   *           })
   *           return { message: post ? 'Published' : 'Not published' }
   *         },
   *       },
   *     ],
   *   },
   * }
   * ```
   */
  rowActions?: RowAction<TTypeInfo>[]
  /**
   * Preset views offered as tabs above the Filter builder, in declaration
   * order, after an implicit "All" tab. `?preset=<key>` opens one; the first
   * change to the filter, sort, columns or page size expands it to the
   * equivalent `?search=` and leaves the preset. An unknown key, or one whose
   * `hasAccess` denies the session, opens the plain list.
   *
   * @example
   * ```typescript
   * ui: {
   *   listView: {
   *     presets: [
   *       {
   *         key: 'my-drafts',
   *         label: 'My drafts',
   *         search: ({ session }) => `status:draft author:#${session?.userId ?? ''}`,
   *         sort: { field: 'title', direction: 'asc' },
   *         hasAccess: ({ session }) => typeof session?.userId === 'string',
   *       },
   *       {
   *         key: 'named-for-me',
   *         label: 'Named for me',
   *         search: ({ session }) => `title:${quoteFilterValue(String(session?.name ?? ''))}`,
   *       },
   *     ],
   *   },
   * }
   * ```
   */
  presets?: PresetView<TTypeInfo>[]
}

/**
 * Input type for the list() function
 * Accepts both function shorthand and object form for access control.
 */
export type ListConfigInput<TTypeInfo extends TypeInfo> = Omit<ListConfig<TTypeInfo>, 'access'> & {
  /**
   * Access control configuration for this list.
   * Supports both function shorthand and object form.
   *
   * @example Function shorthand (applies to all operations)
   * ```typescript
   * access: isAdmin
   * ```
   *
   * @example Object form (per-operation)
   * ```typescript
   * access: { operation: { query: () => true, create: isAdmin } }
   * ```
   */
  access?: ListAccessControl<
    TTypeInfo['item'],
    RelationFieldKey<TTypeInfo['fields']>,
    TTypeInfo['inputs']['create']
  >
}

/**
 * How a list's `id` column is minted (ADR-0048). Every list carries a single
 * `id` column; this picks its shape.
 *
 * - `'uuid7'` — time-sortable UUID, minted by the ORM. The default.
 * - `'cuid2'` — CUID, minted by the ORM.
 * - `'cuid'` — a `text` column minted as cuid2. Use it to adopt a database whose
 *   ids are `text`; existing values of any shape are left alone and stay readable.
 * - `'int autoincrement'` — a serial integer key.
 *
 * A singleton list derives its id from `isSingleton` and refuses this option.
 */
export type IdFieldStrategy = 'uuid7' | 'cuid2' | 'cuid' | 'int autoincrement'

/**
 * A Prisma extension pack the contract declares (ADR-0049, ADR-0065). An
 * import descriptor rather than a pack value: the generated contract module is
 * standalone and fully literal, so it re-emits `from` as an import instead of
 * serialising an object out of the config.
 */
export type ExtensionDescriptor = {
  /**
   * The pack's binding name — the key that spells its types on a field
   * (`type.pgvector.Vector(n)`), and the identity two declarations are merged
   * on. The same `name` declared twice with a different `from` is refused.
   */
  name: string
  /**
   * The pack's package name (e.g. `'@prisma/orm-extension-pgvector'`). The
   * generator derives the `/pack`, `/control` and `/runtime` subpaths per
   * emission.
   */
  from: string
  /**
   * The Postgres extension the pack's column types need, which the contract
   * then declares so that a migration creates it. Known for
   * `@prisma/orm-extension-pgvector` and `@prisma/orm-extension-postgis`; set
   * it for any other pack that needs one, or to name a schema other than
   * `public`, which must be on the connection's search path.
   *
   * @example Supabase keeps extensions in their own schema
   * ```typescript
   * {
   *   name: 'pgvector',
   *   from: '@prisma/orm-extension-pgvector',
   *   postgresExtension: { name: 'vector', schema: 'extensions' },
   * }
   * ```
   */
  postgresExtension?: string | { name: string; schema?: string }
}

type PostgresBindingOptions = PostgresOptions<never>

/**
 * Per-deployment pool binding for the generated runtime client (ADR-0049,
 * ADR-0054). Nothing here reaches the contract; it is read only by the
 * generated `.opensaas/context.ts` when it constructs the client.
 */
export type DatabaseClientConfig = {
  /**
   * Pool options handed to the ORM client as-is when no `pg` factory is
   * given.
   */
  poolOptions?: PostgresOptionsBase['poolOptions']
  /**
   * A lazy factory for the `pg` pool or client the runtime should bind to.
   * A factory, not an instance: the config is loaded by the CLI and by tooling
   * that never issues a query, and none of it should open a connection. Called
   * at most once, after the config promise resolves, under the runtime's
   * client singleton.
   *
   * @example Serverless Postgres over a WebSocket pool
   * ```typescript
   * import { Pool, neonConfig } from '@neondatabase/serverless'
   * import ws from 'ws'
   *
   * db: {
   *   provider: 'postgresql',
   *   client: {
   *     pg: () => {
   *       neonConfig.webSocketConstructor = ws
   *       return new Pool({ connectionString: process.env.DATABASE_URL })
   *     },
   *   },
   * }
   * ```
   */
  pg?: () => NonNullable<PostgresBindingOptions['pg']>
}

export type DatabaseConfig = {
  /**
   * The database the stack targets. Postgres only.
   */
  provider: 'postgresql'
  /**
   * The id strategy every list gets unless it declares its own
   * `db.idField` (ADR-0048).
   *
   * @default 'uuid7'
   *
   * @example Small integer keys across the whole app
   * ```typescript
   * db: {
   *   provider: 'postgresql',
   *   idField: 'int autoincrement',
   * }
   * ```
   */
  idField?: IdFieldStrategy
  /**
   * Column defaults applied to every field of a type, plugin lists and the
   * auto `createdAt` and `updatedAt` included. A field's own `db.nativeType` wins.
   *
   * @example Keep `timestamp(3)` columns across every list, auth lists too
   * ```typescript
   * db: {
   *   provider: 'postgresql',
   *   defaults: { timestamp: { nativeType: 'Timestamp(3)' } },
   * }
   * ```
   */
  defaults?: {
    /** Applied to every `timestamp()` field that sets no `db.nativeType`. Must be a `Timestamp` or `Timestamptz` type. */
    timestamp?: { nativeType?: string }
  }
  /**
   * Extension packs the contract declares (ADR-0049). Each descriptor names a
   * package; one declaration drives the contract module, `prisma.config.ts`,
   * the runtime client and the pack's extension contract space under
   * `migrations/`. A plugin adds its own through
   * {@link PluginContext.addExtension}.
   *
   * Two entries with the same `name` are one declaration when their `from`
   * agrees and a config error when it does not.
   *
   * @example Declare pgvector for a native vector column
   * ```typescript
   * db: {
   *   provider: 'postgresql',
   *   extensions: [{ name: 'pgvector', from: '@prisma/orm-extension-pgvector' }],
   * }
   * ```
   */
  extensions?: ExtensionDescriptor[]
  /**
   * Pool binding for the generated runtime client — see
   * {@link DatabaseClientConfig}. Omit it to let the runtime open its own pool
   * from the resolved database URL.
   */
  client?: DatabaseClientConfig
  /**
   * Postgres multi-schema support.
   *
   * When set, the contract's `namespaces` collects these schemas (unioned
   * with every `db.schema` a list uses — see {@link ListConfig}) and Prisma
   * resolves each model's `namespace` against that list. Combine with a
   * per-list `db.schema` to place a model in a specific schema.
   *
   * Only applies to the `postgresql` provider. When unset, every model stays
   * in the default `public` schema.
   *
   * @example Separate `auth` schema alongside the default `public`
   * ```typescript
   * db: {
   *   provider: 'postgresql',
   *   schemas: ['public', 'auth'],
   *   // ...
   * }
   * ```
   */
  schemas?: string[]
  /**
   * Auto-inject `createdAt`/`updatedAt` timestamp columns into every generated model.
   *
   * Default: `false`. The generator does NOT add timestamps automatically — a list
   * opts in either by declaring the fields itself or by enabling this flag. This matches
   * Keystone 6, which never adds timestamps automatically, and keeps Keystone → stack
   * migrations non-destructive (Schema parity). See ADR-0004.
   *
   * When `true`, every list receives a `createdAt` column (a database `clock_timestamp()`
   * default) and an `updatedAt` column, maintained application-side with no
   * database backstop (ADR-0048).
   *
   * A per-list `db.timestamps` override takes precedence over this global setting. When
   * timestamps are enabled but a list already declares its own `createdAt`/`updatedAt`
   * field, the auto column is skipped for the declared field(s) so the contract never
   * carries a duplicate column.
   *
   * @default false
   *
   * @example Re-enable auto-timestamps globally
   * ```typescript
   * db: {
   *   provider: 'postgresql',
   *   timestamps: true,
   *   // ... rest of config
   * }
   * ```
   */
  timestamps?: boolean
  /**
   * Name every derived index, unique constraint and foreign key the way Prisma 7
   * did (`<Table>_<cols>_idx`, `_key`, `_fkey`, truncated to 63 bytes), so a plan
   * against a database Prisma 7 created shows no renames. Turning this on for a database
   * already migrated under Prisma 8's default names renames every index and foreign key.
   * Primary-key names are not affected. An explicit `name` on a
   * `db.indexes` entry still wins. Unset, Prisma 8's own derived names apply.
   *
   * @example
   * ```typescript
   * db: { provider: 'postgresql', indexNaming: 'prisma7' }
   * ```
   */
  indexNaming?: 'prisma7'
  /**
   * Name every to-one relationship's foreign-key column after the relationship
   * field, as stack releases on Prisma 7 did, so `author` is stored in a column
   * `author` rather than `authorId`. Set it, with `indexNaming`, when moving an
   * app from one of those releases, and its columns need no rename. The key is
   * still read as `authorId`. A field's own `db.foreignKey.map` wins. Turning
   * this on for a database already on the default names renames those columns.
   *
   * @example Move a database from a Prisma 7 release with nothing renamed
   * ```typescript
   * db: { provider: 'postgresql', foreignKeyNaming: 'prisma7', indexNaming: 'prisma7' }
   * ```
   */
  foreignKeyNaming?: 'prisma7'
  /**
   * Opt into Keystone-compat mode for generated schema defaults.
   *
   * Keystone 6 gives every non-null text column an implicit empty-string
   * default. With `keystoneCompat: true`, the contract mirrors that: a
   * non-null `text()` column that has no explicit `defaultValue` carries `''`,
   * so a migrating project reaches schema parity without hand-setting
   * `defaultValue: ''` on dozens of columns.
   *
   * Stays opt-in (default `false`) because a greenfield project would not want
   * implicit empty-string text defaults cluttering its schema. The flag never
   * affects nullable text, fields with an explicit `defaultValue`, or any
   * non-text field — an explicit `text({ defaultValue: 'x' })` always wins.
   *
   * A column default also makes the column optional on the generated create
   * input, so the compat default is carried only where the field's own create
   * validator accepts both the omission it fills and `''` itself — the same
   * verdict an explicit `defaultValue: ''` reaches through
   * `applyCreateDefaults`.
   *
   * **Known limit — the flag is inert for `validation: { isRequired: true }`
   * and for `validation: { length: { min: N } }` with `N > 0`, and
   * `isRequired` is Keystone's commonest text column.** Keystone 6 renders
   * both as `NOT NULL DEFAULT ''`, but here `''` is a value the field's own
   * validator refuses (and `isRequired` refuses the omission besides), so
   * carrying the default would write a row the config forbids. Full parity
   * would need the flag to relax the create validator too, which
   * `getZodSchema` has no config to read. Until then a migrating project sees
   * `DROP DEFAULT` in `prisma db update --dry-run` for those columns and must set
   * `defaultValue: ''` on them by hand — which is refused at runtime for the
   * same reason, so the validation has to be relaxed alongside it. A column
   * made non-null through `db: { isNullable: false }` alone still gets the
   * default, as does one declaring `length: { min: 0 }` or a `length.max`.
   *
   * @default false
   *
   * @example Reach schema parity when migrating from Keystone
   * ```typescript
   * db: {
   *   provider: 'postgresql',
   *   keystoneCompat: true, // non-null text without a default → default ''
   *   // ... rest of config
   * }
   * ```
   *
   * @see ADR-0004 (Keystone-compatible generator defaults)
   */
  keystoneCompat?: boolean
  /**
   * Override the Prisma `generator client { ... }` options the CLI emits for the
   * `.opensaas` prisma-client subtree.
   *
   * By default the generator emits `importFileExtension = "ts"` and
   * `moduleFormat = "esm"` so the whole generated bundle is statically
   * resolvable and matches the explicit `.ts` import-extension style the rest of
   * the `.opensaas` bundle uses (see ADR-0008). Supply this option only when you
   * need a different module/extension story (e.g. emitting `.js` extensions for a
   * Node-only consumer). Any value you provide wins; omitted keys fall back to
   * the `ts`/`esm` defaults.
   *
   * @example Emit `.js` extensions and CommonJS for a plain-Node consumer
   * ```typescript
   * db: {
   *   provider: 'postgresql',
   *   prismaGeneratorOptions: {
   *     importFileExtension: 'js',
   *     moduleFormat: 'commonjs',
   *   },
   *   // ... rest of config
   * }
   * ```
   */
  prismaGeneratorOptions?: {
    /**
     * Value for the generator's `importFileExtension` option. Defaults to `'ts'`.
     */
    importFileExtension?: 'ts' | 'js'
    /**
     * Value for the generator's `moduleFormat` option. Defaults to `'esm'`.
     */
    moduleFormat?: 'esm' | 'commonjs'
  }
}

export type ThemePreset = 'modern' | 'classic' | 'neon'

/**
 * Custom theme colors.
 *
 * Each value is passed through verbatim to the corresponding CSS custom
 * property, so any valid CSS color string works: `oklch(…)`, `#hex`, `rgb(…)`,
 * or a wrapped `hsl(…)`. Bare HSL triplets (`"220 20% 97%"`) are a clean break —
 * they are no longer accepted and trigger a dev-mode warning. See
 * `specs/THEMING.md` and ADR-0015.
 */
export type ThemeColors = {
  background?: string
  foreground?: string
  card?: string
  cardForeground?: string
  popover?: string
  popoverForeground?: string
  primary?: string
  primaryForeground?: string
  secondary?: string
  secondaryForeground?: string
  muted?: string
  mutedForeground?: string
  accent?: string
  accentForeground?: string
  destructive?: string
  destructiveForeground?: string
  success?: string
  successForeground?: string
  warning?: string
  warningForeground?: string
  border?: string
  input?: string
  ring?: string
  gradientFrom?: string
  gradientTo?: string
}

/**
 * Font family tokens. Each value is a CSS `font-family` string, designed to
 * compose with `next/font`: set the value to the font's CSS variable, e.g.
 * `sans: 'var(--font-inter), system-ui, sans-serif'`. `heading` defaults to the
 * `sans` value when omitted.
 */
export type ThemeFonts = {
  sans?: string
  mono?: string
  heading?: string
}

/**
 * Elevation shadow tokens. Each value is a CSS `box-shadow` string. Set them to
 * `'none'` for a fully flat theme without forking components.
 */
export type ThemeShadows = {
  sm?: string
  md?: string
  lg?: string
}

/**
 * Theme configuration. Compiles to token overrides written onto the same CSS
 * custom properties the UI package stylesheet declares — the config layer and
 * the stylesheet write to one token set so they can never drift (ADR-0015).
 */
export type ThemeConfig = {
  /**
   * Preset theme to start from. Individual tokens can be overridden on top.
   * @default "modern"
   */
  preset?: ThemePreset
  /**
   * Custom color overrides for light mode.
   */
  colors?: ThemeColors
  /**
   * Custom color overrides for dark mode.
   */
  darkColors?: ThemeColors
  /**
   * Font family overrides (`--font-sans`, `--font-mono`, `--font-heading`).
   */
  fonts?: ThemeFonts
  /**
   * Base border radius in rem. Derived sm/md/lg radii are computed from it.
   * @default 0.625
   */
  radius?: number
  /**
   * Elevation shadow overrides (`--shadow-sm`, `--shadow-md`, `--shadow-lg`).
   */
  shadows?: ThemeShadows
}

export type ActionErrorClassification = { code: string; message: string }

export type UIConfig = {
  basePath?: string
  theme?: ThemeConfig
  /**
   * The product name, and an optional logo URL, the admin shows in its sidebar
   * and narrow-screen top bar in place of "OpenSaas Admin".
   *
   * @example
   * ```typescript
   * ui: { brand: { name: 'Acme Console', logo: '/acme.svg' } }
   * ```
   */
  brand?: { name: string; logo?: string }
  /**
   * Maps an error thrown during a server action to a typed failure, applied
   * before the stack's default mapping. When it returns a value, the action
   * resolves `{ success: false, error: message, code }`. Returning `undefined`,
   * or throwing (the throw is logged, never surfaced), falls through to the
   * default mapping.
   *
   * @example
   * ```typescript
   * config({
   *   db: { provider: 'postgresql' },
   *   lists: {},
   *   ui: {
   *     classifyActionError: (error) =>
   *       error instanceof ClaimConflict
   *         ? { code: 'CLAIM_CONFLICT', message: 'Reload and try again.' }
   *         : undefined,
   *   },
   * })
   * ```
   */
  classifyActionError?: (error: unknown) => ActionErrorClassification | undefined
}

/**
 * MCP (Model Context Protocol) configuration
 */

/**
 * Which generated CRUD tools a list exposes over MCP.
 *
 * The query tool is on unless switched off here or by `mcp.defaultTools.read`.
 * The create, update and delete tools are off unless this list turns each one
 * on: enabling MCP never exposes a write on its own.
 *
 * @example
 * ```typescript
 * Post: list({
 *   fields: { title: text() },
 *   mcp: { tools: { create: true, update: true } },
 * })
 * ```
 */
export type McpToolsConfig = {
  /**
   * Enable the `list_<list>_query` tool
   * @default mcp.defaultTools.read, else true
   */
  read?: boolean
  /**
   * Enable the `list_<list>_create` tool
   * @default false
   */
  create?: boolean
  /**
   * Enable the `list_<list>_update` tool
   * @default false
   */
  update?: boolean
  /**
   * Enable the `list_<list>_delete` tool
   * @default false
   */
  delete?: boolean
}

/**
 * The app-wide default for the generated query tool. There is no app-wide
 * write default: a list enables `create`, `update` and `delete` itself with
 * `mcp.tools`, and a config setting one here is refused.
 */
export type McpDefaultToolsConfig = {
  /**
   * Enable the `list_<list>_query` tool on every list that does not set
   * `mcp.tools.read` itself
   * @default true
   */
  read?: boolean
}

/**
 * Custom MCP tool definition
 * Allows developers to add custom tools for specific lists
 */
export type McpCustomTool = {
  /**
   * Unique name for the tool
   */
  name: string
  description: string
  /**
   * OAuth scopes the session's token must carry to see or call this tool.
   * A token missing any of them gets a tool error naming them, and the tool is
   * left out of `tools/list`.
   *
   * On a list custom tool, omitting this requires the configured write scope
   * (`mcp.scopes.write`, or the list's own override) when scopes are
   * configured, and nothing otherwise. Pass `[]` to opt out explicitly.
   * A plugin-registered tool with no scopes requires nothing.
   */
  scopes?: string[]
  /**
   * Input schema (Zod schema)
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  inputSchema: any
  /**
   * Output schema (Zod schema or JSON Schema object). When set it is
   * advertised in `tools/list` and the handler's result is also returned as
   * `structuredContent`; the result must be a JSON object. A Zod schema is
   * checked against the result before it is returned, and a result that fails
   * is answered as a tool error.
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  outputSchema?: any
  /**
   * Runs with the engine context, which has no `transaction`. Writes that must
   * succeed or fail together belong in a Procedure exposed with
   * `expose: ['mcp']` and passed to `createMcpHandlers`.
   */
  handler: (args: {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    input: any
    context: import('../access/types.js').AccessContext
  }) => Promise<unknown>
}

/**
 * OAuth scopes gating the CRUD tools. `read` gates `query`; `write` gates
 * `create`, `update` and `delete`. Scopes are only enforced where configured.
 *
 * @example
 * ```typescript
 * mcp: { enabled: true, scopes: { read: 'mcp:read', write: ['mcp:write'] } }
 * ```
 */
export type McpScopesConfig = {
  /** Scope(s) a token must carry to call `query` tools */
  read?: string | string[]
  /** Scope(s) a token must carry to call `create`, `update` and `delete` tools */
  write?: string | string[]
}

export type ListMcpConfig = {
  /**
   * Enable MCP tools for this list
   * @default true
   */
  enabled?: boolean
  /**
   * Scopes required by this list's CRUD tools. Each of `read` and `write`
   * set here takes precedence over the config-level `mcp.scopes`.
   */
  scopes?: McpScopesConfig
  /**
   * Which generated CRUD tools this list exposes. Create, update and delete
   * are off unless enabled here.
   */
  tools?: McpToolsConfig
  /**
   * Custom tools specific to this list
   */
  customTools?: McpCustomTool[]
}

/**
 * Global MCP server configuration
 */
export type McpConfig = {
  /**
   * Enable MCP server globally
   * @default false
   */
  enabled?: boolean
  /**
   * Base path for MCP API routes
   * @default "/api/mcp"
   */
  basePath?: string
  /**
   * Guidance for a connecting agent on how to use this server as a whole, such as what
   * the lists mean or what order to call tools in. Returned as `instructions` in the
   * `initialize` result, which MCP clients pass to the model when the server connects.
   * An empty string is treated as unset.
   */
  instructions?: string
  /**
   * App-wide default for the generated query tool, overridable per list.
   * Write tools have no app-wide default: enable them per list with
   * `mcp.tools.create`, `mcp.tools.update` and `mcp.tools.delete`.
   */
  defaultTools?: McpDefaultToolsConfig
  /**
   * OAuth scopes the session's token must carry for CRUD tools. Not enforced
   * unless configured. Overridable per list with `list.mcp.scopes`.
   */
  scopes?: McpScopesConfig
}

/**
 * Storage configuration for file uploads
 * Maps storage provider names to their configurations
 *
 * @example
 * ```typescript
 * storage: {
 *   avatars: s3Storage({ bucket: 'my-avatars', region: 'us-east-1' }),
 *   documents: localStorage({ uploadDir: './uploads', serveUrl: '/api/files' })
 * }
 * ```
 */
/**
 * File metadata stored in the database (as JSON)
 * Used by file upload fields to track uploaded files
 */
export interface FileMetadata {
  /** Generated filename in storage */
  filename: string
  /** Original filename from upload */
  originalFilename: string
  /** Public URL to access the file */
  url: string
  /** MIME type */
  mimeType: string
  /** File size in bytes */
  size: number
  /** Upload timestamp */
  uploadedAt: string
  /** Storage provider name */
  storageProvider: string
  /** Additional provider-specific metadata */
  metadata?: Record<string, unknown>
}

/**
 * Image-specific metadata (extends FileMetadata)
 * Includes dimensions and optional transformations
 */
export interface ImageMetadata extends FileMetadata {
  /** Image width in pixels */
  width: number
  /** Image height in pixels */
  height: number
  /** Generated image transformations/variants */
  transformations?: Record<string, ImageTransformationResult>
}

/**
 * Result of an image transformation
 */
export interface ImageTransformationResult {
  /** URL to the transformed image */
  url: string
  /** Width in pixels */
  width: number
  /** Height in pixels */
  height: number
  /** File size in bytes */
  size: number
  /**
   * The storage key the provider's own `upload()` returned for this
   * transformation. Cleanup deletes by this key, never by parsing `url` —
   * a stored `url` is not a trustworthy source of a storage key (issue
   * #1619). Optional so a value written before this field existed still
   * type-checks; such a row's transformations are left undeleted by cleanup
   * rather than deleted by a parsed guess.
   */
  filename?: string
}

export type StorageConfig = Record<string, { type: string; [key: string]: unknown }>

/**
 * Plugin system types
 */

/**
 * Files generated by the core generators
 * Plugins can modify these during afterGenerate hooks
 */
export type GeneratedFiles = {
  contractModule: string
  types: string
  context: string
  [key: string]: string
}

/**
 * Context provided to plugins during initialization
 * Provides helpers for safely modifying config
 */
export type PluginContext = {
  /**
   * Current config state (read-only)
   * Plugins should use helper methods to modify config, not mutate directly
   */
  readonly config: OpenSaasConfig

  /**
   * Add a new list to the config
   * Throws error if list already exists
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Plugin API must accept any list config
  addList: (name: string, listConfig: ListConfig<any>) => void

  /**
   * Extend an existing list with additional fields, hooks, or MCP config.
   * Merges fields, hooks, and MCP config. Throws if the list doesn't exist,
   * or if the extension sets operation-level `access` — access control
   * belongs to whoever created the list, never a plugin extending it
   * (ADR-0013).
   */
  extendList: (
    name: string,
    extension: {
      fields?: Record<string, FieldConfig>
      hooks?: Hooks
      access?: {
        operation?: OperationAccess
      }
      mcp?: ListMcpConfig
    },
  ) => void

  /**
   * Register a field type globally
   * Useful for third-party field packages
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Plugin API must accept any field config builder
  registerFieldType?: (type: string, builder: (options?: unknown) => BaseFieldConfig<any>) => void

  /**
   * Register a custom MCP tool
   * Tools are added to the global MCP server
   */
  registerMcpTool?: (tool: McpCustomTool) => void

  /**
   * Declare an extension pack the plugin's field types need (ADR-0049), as
   * if the app had listed it under `db.extensions`. Idempotent when the
   * config already declares the same `name` from the same package; throws
   * when it declares that `name` from a different one.
   *
   * @example
   * ```typescript
   * init: async (context) => {
   *   context.addExtension({ name: 'pgvector', from: '@prisma/orm-extension-pgvector' })
   * }
   * ```
   */
  addExtension: (descriptor: ExtensionDescriptor) => void

  /**
   * Store plugin-specific data in config for runtime access
   * Prefixed with plugin name to avoid conflicts
   */
  setPluginData: <T>(pluginName: string, data: T) => void
}

/**
 * Plugin definition
 * Plugins can extend config, inject lists, add hooks, and participate in generation lifecycle
 */
export type Plugin = {
  /**
   * Unique plugin name (used for dependency resolution and data storage)
   */
  name: string

  /**
   * Plugin version (semantic versioning)
   */
  version?: string

  /**
   * Dependencies on other plugins (by name)
   * Ensures plugins execute in correct order
   */
  dependencies?: string[]

  /**
   * Main initialization hook
   * Called during config processing to extend or modify configuration
   */
  init: (context: PluginContext) => void | Promise<void>

  /**
   * Optional: Modify config before contract generation
   * Useful for programmatic config transformations
   */
  beforeGenerate?: (config: OpenSaasConfig) => OpenSaasConfig | Promise<OpenSaasConfig>

  /**
   * Optional: Post-process generated files
   * Allows plugins to modify the Contract module, types, or add custom generated files
   *
   * Runs before `prisma contract emit`, so a rewritten `contractModule` is the
   * one the emitted `contract.json` / `contract.d.ts` describe and the one the
   * relation-graph agreement gate checks. A rewrite that the contract toolchain
   * rejects therefore fails `opensaas generate` rather than landing on disk
   * unemitted.
   */
  afterGenerate?: (files: GeneratedFiles) => GeneratedFiles | Promise<GeneratedFiles>

  /**
   * Optional: Provide runtime services
   * Called when creating context to provide plugin-specific services
   * Return value is stored in context.plugins[pluginName]
   *
   * `sudo` returns an access-bypassing (but still hook-firing) `StackContext`
   * for the same request — use `sudo().db` for reads/writes that must not
   * depend on the caller's own list access policy (e.g. an identity lookup
   * like "who is this session"). Deliberately NOT a method on `AccessContext`
   * itself — a self-referential `sudo(): AccessContext` field on that shared,
   * widely-instantiated interface tripped up TypeScript's structural checking
   * of unrelated generated Prisma types elsewhere (nullable JSON `CreateInput`
   * fields) in a downstream app; passing it as a plain second argument avoids
   * that recursion entirely.
   *
   * A service closes over the base context, so its writes do not join a
   * hook's transaction, and a write to the row being written waits on that
   * row's lock forever. A method a hook calls should take the hook's own
   * `context` as an argument and use `context.db`, which is bound to the
   * write's transaction (ADR-0050).
   *
   * It is a `StackContext`, not the `AccessContext` of the first argument:
   * the two differ, and the difference bites. `StackContext` omits
   * `ormHandle`, `_isSudo`'s internal companions and `_config`, so a core
   * surface that needs the engine's own plumbing — `writePluginOwnedField`,
   * say — takes the first argument, never this one (ADR-0068).
   */
  runtime?: (
    context: import('../access/types.js').AccessContext,
    sudo: () => import('../types/context.js').StackContext,
  ) => unknown

  /**
   * Optional: the TypeScript type of the data this plugin stores with
   * `setPluginData`. Takes the same forms as a virtual field's `type`: a
   * primitive string, an import string, or `{ value, from, name? }`. The
   * generator emits it as this plugin's entry in the generated `PluginData`;
   * a plugin that declares nothing keeps `Record<string, unknown>`.
   *
   * @example
   * ```typescript
   * dataType: "import('@my-org/my-plugin').MyPluginData"
   * ```
   */
  dataType?: TypeDescriptor

  /**
   * Optional: Type metadata for runtime services
   * Enables type-safe code generation for context.plugins
   *
   * @example
   * ```typescript
   * {
   *   import: "import type { AuthRuntimeServices } from '@opensaas/stack-auth/runtime'",
   *   typeName: "AuthRuntimeServices"
   * }
   * ```
   */
  runtimeServiceTypes?: {
    /**
     * Import statement to include in generated types file
     * Must be a complete import statement with 'import type' and quotes
     */
    import: string
    /**
     * TypeScript type name to use in PluginServices interface
     * Should match the exported type from the import
     */
    typeName: string
  }
}

/**
 * Configurable generator output locations.
 *
 * Lets a project relocate the generated Contract module and the `.opensaas`
 * bundle directory. Paths are interpreted relative to the project root.
 *
 * @example
 * ```typescript
 * output: {
 *   contractModule: 'prisma-opensaas/contract.ts',
 *   opensaasDir: '.opensaas',
 * }
 * ```
 */
export interface OutputConfig {
  /**
   * Path to the generated Contract module. `contract.json` and `contract.d.ts`
   * are emitted into its directory, and `prisma.config.ts` points at it.
   * @default "prisma/contract.ts"
   */
  contractModule?: string
  /**
   * Directory for the generated `.opensaas` bundle (types, lists, context and
   * plugin types).
   * @default ".opensaas"
   */
  opensaasDir?: string
}

/** What {@link OpenSaasConfig.onAfterTransactionError} receives for one failed `afterTransaction` hook. */
export interface AfterTransactionErrorReport {
  error: unknown
  status: 'committed' | 'rolled-back'
  listKey: string
  operation: 'create' | 'update' | 'delete'
}

/**
 * Main configuration type.
 * Uses an interface, not a type alias, so it can be extended via module augmentation.
 */
export interface OpenSaasConfig {
  db: DatabaseConfig
  /**
   * Receives every error an `afterTransaction` hook throws. Such an error never
   * changes the write's or transaction's result: a committed write resolves and
   * a rolled-back one still rejects with its own error. Called once per failed
   * hook. When unset, or when this callback itself throws, the error is written
   * to `console.error`.
   *
   * @example
   * ```typescript
   * config({
   *   db: { provider: 'postgresql' },
   *   lists: {},
   *   onAfterTransactionError: ({ error, status, listKey, operation }) => {
   *     logger.error({ error, status, listKey, operation }, 'afterTransaction failed')
   *   },
   * })
   * ```
   */
  onAfterTransactionError?: (report: AfterTransactionErrorReport) => void | Promise<void>
  /**
   * Recognises a host framework's control flow — a redirect, a not-found, a
   * dynamic-rendering bailout — thrown from inside an access rule or a nav
   * count, so it propagates to the framework instead of being folded into a
   * logged deny. Consulted by the Session vocabulary, MCP's advertised
   * vocabulary and the admin's nav counts (ADR-0084).
   *
   * Added to the built-in recognition, never in place of it: a value is
   * control flow when this returns `true` **or** the built-in check of
   * Next.js's control-flow digests and React's postpone recognises it. As
   * with the built-in check, an `Error` whose `cause` chain reaches a
   * recognised value has that value rethrown, not the wrapper.
   *
   * A predicate that throws recognises nothing: the built-in check still
   * applies, a rule's own throw still denies and is logged, and the
   * predicate's failure is reported to `console.error` once per predicate.
   *
   * The generated context sets this to Next.js's own `unstable_rethrow` when
   * the project depends on `next` and `next/navigation` loads, OR'ed with any
   * predicate declared here.
   *
   * @param thrown - Any thrown value, which is why it is `unknown`.
   *
   * @example
   * ```typescript
   * config({
   *   db: { provider: 'postgresql' },
   *   lists: {},
   *   isFrameworkControlFlow: (thrown) => thrown instanceof Response,
   * })
   * ```
   */
  isFrameworkControlFlow?: (thrown: unknown) => boolean
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Config must accept any list configuration
  lists: Record<string, ListConfig<any>>
  ui?: UIConfig
  /**
   * MCP (Model Context Protocol) server configuration
   */
  mcp?: McpConfig
  /**
   * Storage configuration for file/image uploads
   * Maps named storage providers to their configurations
   */
  storage?: StorageConfig
  /**
   * Path where OpenSaas generates files (context, types, patched Prisma client)
   * @default ".opensaas"
   */
  opensaasPath?: string
  /**
   * Relocate the generator's output so `opensaas generate` can coexist with an
   * existing `prisma/` directory (e.g. during a Keystone → stack migration).
   *
   * Both fields are resolved relative to the project root (the directory the
   * CLI runs in). When omitted, defaults are unchanged: the Contract module is
   * written to `prisma/contract.ts` and the `.opensaas` bundle to `.opensaas/`.
   *
   * The generated files' cross-references follow these locations — `context.ts`
   * imports the generated types/lists from the resolved `.opensaas` dir, and the
   * top-level `prisma.config.ts` points at the configured Contract module path
   * so the `prisma` CLI keeps working.
   */
  output?: OutputConfig
  /**
   * Plugins to extend the stack
   * Executed in array order (or dependency order if dependencies specified)
   */
  plugins?: Plugin[]
  /**
   * Plugin-specific data storage
   * Keyed by plugin name, used for runtime configuration
   * @internal
   */
  _pluginData?: Record<string, unknown>
  /**
   * Sorted plugin instances (stored after plugin execution)
   * Used at runtime to call plugin.runtime() functions
   * @internal
   */
  _plugins?: Plugin[]
  /**
   * The dependency-set table and unique-constraint map `pnpm generate`
   * emitted (ADR-0051, ADR-0042), supplied by the generated context. Absent
   * for a config reached without generation, in which case the engine derives
   * the dependency table from this config through the same computation.
   * @internal
   */
  _tables?: GeneratedTables
}
