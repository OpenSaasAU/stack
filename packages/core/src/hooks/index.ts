import type { AddValidationError, Hooks } from '../config/types.js'
import type { AccessContext } from '../access/types.js'
import type { FieldConfig, ValidationDefaults } from '../config/types.js'
import { validateWithZod } from '../validation/schema.js'
import { formatFieldName } from '../fields/index.js'
import { checkFieldAccess, writeRuleRow } from '../access/field-access.js'
import type { ListMembers } from '../members/list-members.js'
import { FieldWriteRefusedError, UsageError, ValidationError } from '../lib/validation-error.js'
import { hookContextOf } from './hook-context.js'

export { ValidationError } from '../lib/validation-error.js'
export { DatabaseError } from '../lib/database-errors.js'

export async function executeResolveInput<
  TOutput = Record<string, unknown>,
  TCreateInput = Record<string, unknown>,
  TUpdateInput = Record<string, unknown>,
>(
  hooks: Hooks<TOutput, TCreateInput, TUpdateInput> | undefined,
  args:
    | {
        listKey: string
        operation: 'create'
        inputData: TCreateInput
        resolvedData: TCreateInput
        item: undefined
        context: AccessContext
      }
    | {
        listKey: string
        operation: 'update'
        inputData: TUpdateInput
        resolvedData: TUpdateInput
        item: TOutput
        context: AccessContext
      },
): Promise<TCreateInput | TUpdateInput> {
  if (!hooks?.resolveInput) {
    return args.resolvedData
  }

  const result = await hooks.resolveInput({ ...args, hookContext: hookContextOf(args.context) })
  if (!isPlainObject(result)) {
    throw new UsageError([
      `resolveInput on "${args.listKey}" must return the resolved data object, got ${result === null ? 'null' : typeof result}.`,
    ])
  }
  return result
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null) return false
  const proto: unknown = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

/** Supports both `validate` and the deprecated `validateInput` alias for backwards compatibility. */
export async function executeValidate<
  TOutput = Record<string, unknown>,
  TCreateInput = Record<string, unknown>,
  TUpdateInput = Record<string, unknown>,
>(
  hooks: Hooks<TOutput, TCreateInput, TUpdateInput> | undefined,
  args:
    | {
        listKey: string
        operation: 'create'
        inputData: TCreateInput
        resolvedData: TCreateInput
        item: undefined
        context: AccessContext
      }
    | {
        listKey: string
        operation: 'update'
        inputData: TUpdateInput
        resolvedData: TUpdateInput
        item: TOutput
        context: AccessContext
      }
    | {
        listKey: string
        operation: 'delete'
        item: TOutput
        context: AccessContext
      },
): Promise<void> {
  const validateHook = hooks?.validate || hooks?.validateInput
  if (!validateHook) {
    return
  }

  const errors: string[] = []
  const codes: string[] = []

  const addValidationError: AddValidationError = (msg, { code } = {}) => {
    errors.push(msg)
    if (code !== undefined) codes.push(code)
  }

  await validateHook({
    ...args,
    hookContext: hookContextOf(args.context),
    addValidationError,
  })

  if (errors.length > 0) {
    throw new ValidationError(errors, {}, codes)
  }
}

/**
 * @deprecated Use executeValidate instead. This alias is provided for backwards compatibility.
 */
export const executeValidateInput = executeValidate

/** Side effects only — cannot modify data before the database write. */
export async function executeBeforeOperation<
  TOutput = Record<string, unknown>,
  TCreateInput = Record<string, unknown>,
  TUpdateInput = Record<string, unknown>,
>(
  hooks: Hooks<TOutput, TCreateInput, TUpdateInput> | undefined,
  args:
    | {
        listKey: string
        operation: 'create'
        inputData: TCreateInput
        resolvedData: TCreateInput
        context: AccessContext
      }
    | {
        listKey: string
        operation: 'update'
        inputData: TUpdateInput
        item: TOutput
        resolvedData: TUpdateInput
        context: AccessContext
      }
    | {
        listKey: string
        operation: 'delete'
        item: TOutput
        context: AccessContext
      },
): Promise<void> {
  if (!hooks?.beforeOperation) {
    return
  }

  await hooks.beforeOperation({ ...args, hookContext: hookContextOf(args.context) })
}

export async function executeAfterOperation<
  TOutput = Record<string, unknown>,
  TCreateInput = Record<string, unknown>,
  TUpdateInput = Record<string, unknown>,
>(
  hooks: Hooks<TOutput, TCreateInput, TUpdateInput> | undefined,
  args:
    | {
        listKey: string
        operation: 'create'
        inputData: TCreateInput
        item: TOutput
        resolvedData: TCreateInput
        context: AccessContext
      }
    | {
        listKey: string
        operation: 'update'
        inputData: TUpdateInput
        originalItem: TOutput
        item: TOutput
        resolvedData: TUpdateInput
        context: AccessContext
      }
    | {
        listKey: string
        operation: 'delete'
        originalItem: TOutput
        context: AccessContext
      },
): Promise<void> {
  if (!hooks?.afterOperation) {
    return
  }

  await hooks.afterOperation({ ...args, hookContext: hookContextOf(args.context) })
}

/**
 * Execute list-level beforeTransaction hook (#590 / ADR-0028).
 *
 * Transaction-boundary hook: runs OUTSIDE the write's transaction, BEFORE it
 * opens. A throw here aborts the write (the transaction never opens). The
 * arguments mirror `beforeOperation` minus `resolvedData` (no input-shaping has
 * run yet at the transaction boundary).
 */
export async function executeBeforeTransaction<
  TOutput = Record<string, unknown>,
  TCreateInput = Record<string, unknown>,
  TUpdateInput = Record<string, unknown>,
>(
  hooks: Hooks<TOutput, TCreateInput, TUpdateInput> | undefined,
  args:
    | {
        listKey: string
        operation: 'create'
        inputData: TCreateInput
        context: AccessContext
      }
    | {
        listKey: string
        operation: 'update'
        inputData: TUpdateInput
        item: TOutput | undefined
        context: AccessContext
      }
    | {
        listKey: string
        operation: 'delete'
        item: TOutput | undefined
        context: AccessContext
      },
): Promise<void> {
  if (!hooks?.beforeTransaction) {
    return
  }
  await hooks.beforeTransaction({ ...args, hookContext: hookContextOf(args.context) })
}

/**
 * Execute list-level afterTransaction hook (#590 / ADR-0028).
 *
 * Transaction-boundary hook: runs OUTSIDE the write's transaction, AFTER it
 * settles, and ALWAYS runs when the paired `beforeTransaction` ran. The
 * `status` discriminant tells the hook whether the write committed (persisted
 * `item` present) or rolled back (no `item`, `error` present).
 */
export async function executeAfterTransaction<
  TOutput = Record<string, unknown>,
  TCreateInput = Record<string, unknown>,
  TUpdateInput = Record<string, unknown>,
>(
  hooks: Hooks<TOutput, TCreateInput, TUpdateInput> | undefined,
  args:
    | {
        listKey: string
        operation: 'create'
        status: 'committed'
        inputData: TCreateInput
        item: TOutput
        context: AccessContext
      }
    | {
        listKey: string
        operation: 'create'
        status: 'rolled-back'
        inputData: TCreateInput
        error: unknown
        context: AccessContext
      }
    | {
        listKey: string
        operation: 'update'
        status: 'committed'
        inputData: TUpdateInput
        originalItem: TOutput
        item: TOutput
        context: AccessContext
      }
    | {
        listKey: string
        operation: 'update'
        status: 'rolled-back'
        inputData: TUpdateInput
        originalItem: TOutput | undefined
        error: unknown
        context: AccessContext
      }
    | {
        listKey: string
        operation: 'delete'
        status: 'committed'
        originalItem: TOutput
        context: AccessContext
      }
    | {
        listKey: string
        operation: 'delete'
        status: 'rolled-back'
        originalItem: TOutput | undefined
        error: unknown
        context: AccessContext
      },
): Promise<void> {
  if (!hooks?.afterTransaction) {
    return
  }
  await hooks.afterTransaction({ ...args, hookContext: hookContextOf(args.context) })
}

/**
 * Execute field-level beforeTransaction hooks (#590 / ADR-0028).
 *
 * Runs each field's `beforeTransaction` (side effects only). Like the list-level
 * hook, these run OUTSIDE the transaction before it opens; a throw aborts the
 * write. For create/update the field is only invoked when it appears in
 * `inputData` (mirroring the field beforeOperation gate); for delete all fields
 * with the hook run against the existing `item`.
 */
export async function executeFieldBeforeTransactionHooks(
  inputData: Record<string, unknown> | undefined,
  fields: Record<string, FieldConfig>,
  operation: 'create' | 'update' | 'delete',
  context: AccessContext,
  listKey: string,
  item?: Record<string, unknown>,
): Promise<void> {
  for (const [fieldKey, fieldConfig] of Object.entries(fields)) {
    if (!fieldConfig.hooks?.beforeTransaction) continue
    if (operation !== 'delete' && !(inputData && fieldKey in inputData)) continue

    if (operation === 'delete') {
      await fieldConfig.hooks.beforeTransaction({
        listKey,
        fieldKey,
        operation: 'delete',
        item,
        context,
        hookContext: hookContextOf(context),
      })
    } else if (operation === 'create') {
      await fieldConfig.hooks.beforeTransaction({
        listKey,
        fieldKey,
        operation: 'create',
        inputData,
        context,
        hookContext: hookContextOf(context),
      })
    } else {
      await fieldConfig.hooks.beforeTransaction({
        listKey,
        fieldKey,
        operation: 'update',
        inputData,
        item,
        context,
        hookContext: hookContextOf(context),
      })
    }
  }
}

/**
 * Outcome of a settled write transaction, passed to afterTransaction hooks.
 *
 *  - `committed`: the write persisted; the persisted `item` (and, for
 *    update/delete, `originalItem`) is available.
 *  - `rolled-back`: the write was aborted/rolled back; NO persisted `item` —
 *    only `inputData`/`originalItem` and the `error` that caused the rollback,
 *    so hooks can compensate.
 */
export type TransactionOutcome =
  { status: 'committed'; item: Record<string, unknown> } | { status: 'rolled-back'; error: unknown }

/**
 * Execute field-level afterTransaction hooks (#590 / ADR-0028).
 *
 * Runs each field's `afterTransaction` (side effects only) with the settled
 * transaction outcome. On commit the field receives the persisted `item`/
 * `originalItem`; on rollback the `error` and NO `item`. Unlike the field
 * `afterOperation` gate, EVERY field with the hook runs (compensation must not
 * depend on the field appearing in the payload).
 */
export async function executeFieldAfterTransactionHooks(
  outcome: TransactionOutcome,
  inputData: Record<string, unknown> | undefined,
  fields: Record<string, FieldConfig>,
  operation: 'create' | 'update' | 'delete',
  context: AccessContext,
  listKey: string,
  originalItem: Record<string, unknown> | undefined,
  onError: (error: unknown) => void,
): Promise<void> {
  const committedItem = outcome.status === 'committed' ? outcome.item : undefined
  const committedOriginalItem = originalItem

  const runField = async (fieldKey: string, fieldConfig: FieldConfig): Promise<void> => {
    if (!fieldConfig.hooks?.afterTransaction) return

    const base = { listKey, fieldKey, context, hookContext: hookContextOf(context) }

    if (outcome.status === 'rolled-back') {
      if (operation === 'delete') {
        await fieldConfig.hooks.afterTransaction({
          ...base,
          operation: 'delete',
          status: 'rolled-back',
          originalItem,
          error: outcome.error,
        })
      } else if (operation === 'create') {
        await fieldConfig.hooks.afterTransaction({
          ...base,
          operation: 'create',
          status: 'rolled-back',
          inputData,
          error: outcome.error,
        })
      } else {
        await fieldConfig.hooks.afterTransaction({
          ...base,
          operation: 'update',
          status: 'rolled-back',
          inputData,
          originalItem,
          error: outcome.error,
        })
      }
      return
    }

    if (operation === 'delete') {
      await fieldConfig.hooks.afterTransaction({
        ...base,
        operation: 'delete',
        status: 'committed',
        originalItem: committedOriginalItem,
      })
    } else if (operation === 'create') {
      await fieldConfig.hooks.afterTransaction({
        ...base,
        operation: 'create',
        status: 'committed',
        inputData,
        item: committedItem,
      })
    } else {
      await fieldConfig.hooks.afterTransaction({
        ...base,
        operation: 'update',
        status: 'committed',
        inputData,
        originalItem: committedOriginalItem,
        item: committedItem,
      })
    }
  }

  for (const [fieldKey, fieldConfig] of Object.entries(fields)) {
    try {
      await runField(fieldKey, fieldConfig)
    } catch (err) {
      onError(err)
    }
  }
}

/**
 * NOTE (#789): multi-column fields (e.g. storage image()/file() in
 * Keystone-parity mode) are NOT split here. This phase only resolves each
 * field's value under its LOGICAL key, so that phases 2-3 (list/field
 * `validate` → `validateFieldRules`) run against the same shape a
 * single-column field would present — including an unrecognised/invalid value
 * a field's `resolveInput` chose to pass through for validation to catch. The
 * split into physical columns happens strictly AFTER validation passes; see
 * {@link splitMultiColumnFields}.
 */
export async function executeFieldResolveInputHooks(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  inputData: Record<string, any>,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  resolvedData: Record<string, any>,
  fields: Record<string, FieldConfig>,
  operation: 'create' | 'update',
  context: AccessContext,
  listKey: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  item?: any,
): Promise<Record<string, unknown>> {
  let result = { ...resolvedData }

  for (const [fieldKey, fieldConfig] of Object.entries(fields)) {
    if (!(fieldKey in result)) continue
    if (!fieldConfig.hooks?.resolveInput) continue

    const resolvedValue = await fieldConfig.hooks.resolveInput({
      listKey,
      fieldKey,
      operation,
      inputData,
      item,
      resolvedData: { ...result },
      context,
      hookContext: hookContextOf(context),
    })

    result = { ...result, [fieldKey]: resolvedValue }
  }

  return result
}

/**
 * Split multi-column fields' resolved LOGICAL values into their physical
 * per-part columns (e.g. storage image()/file() in Keystone-parity mode — see
 * ADR-0006).
 *
 * Runs AFTER `validateFieldRules` has passed (#789): a multi-column field's
 * `getZodSchema` gets a genuine chance to reject an unrecognised/invalid
 * logical value BEFORE it is split into `null`/`undefined` physical columns
 * and silently written. Previously this split ran inline inside
 * `executeFieldResolveInputHooks` (Phase 1.5, BEFORE validation), which let an
 * unrecognised value bypass validation entirely.
 *
 * Preserves the field-level write-access gate exactly as before: the raw
 * per-part column keys are not declared in `fieldConfigs`, so
 * `filterWritableFields`'s undeclared-key reject cannot enforce this field's
 * own write access — enforce it HERE, using the canonical field-access
 * evaluator with the same arguments the write pipeline uses. A denied field
 * throws the same `ValidationError` a denied single-column field throws in
 * `filterWritableFields` (#568); sudo bypasses via `checkFieldAccess`.
 */
export async function splitMultiColumnFields(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  inputData: Record<string, any>,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  resolvedData: Record<string, any>,
  members: ListMembers,
  operation: 'create' | 'update',
  context: AccessContext,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  item?: any,
): Promise<Record<string, unknown>> {
  let result = { ...resolvedData }
  const fields: Record<string, FieldConfig> = {}
  for (const member of members.members.values()) {
    if (member.kind === 'field') fields[member.name] = member.field
  }

  for (const member of members.members.values()) {
    if (member.kind !== 'field' || member.storage.kind !== 'columns') continue
    const { name: fieldKey, field: fieldConfig } = member
    if (!fieldConfig.splitColumns) continue
    if (!(fieldKey in result)) continue

    const resolvedValue = result[fieldKey]

    const callerSupplied = inputData[fieldKey] !== undefined
    const canWrite =
      !callerSupplied ||
      (await checkFieldAccess(fieldConfig.access, operation, {
        session: context.session,
        item,
        context,
        inputData,
        ruleRow: writeRuleRow(item, fields, undefined, undefined),
      }))

    if (!canWrite) {
      throw new FieldWriteRefusedError(
        operation,
        fieldKey,
        `Cannot ${operation} "${fieldKey}": field-level access denied.`,
      )
    }

    const next = { ...result }
    delete next[fieldKey]
    result = next

    if (resolvedValue === undefined) continue

    const columns = fieldConfig.splitColumns(fieldKey, resolvedValue)
    result = { ...result, ...columns }
  }

  return result
}

/** Runs after resolveInput and before the database write. */
export async function executeFieldValidateHooks(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  inputData: Record<string, any> | undefined,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  resolvedData: Record<string, any> | undefined,
  fields: Record<string, FieldConfig>,
  operation: 'create' | 'update' | 'delete',
  context: AccessContext,
  listKey: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  item?: any,
): Promise<void> {
  const errors: string[] = []
  const fieldErrors: Record<string, string> = {}
  const codes: string[] = []

  const addValidationError =
    (fieldKey: string): AddValidationError =>
    (msg, { code } = {}) => {
      errors.push(msg)
      fieldErrors[fieldKey] = msg
      if (code !== undefined) codes.push(code)
    }

  for (const [fieldKey, fieldConfig] of Object.entries(fields)) {
    const validateHook = fieldConfig.hooks?.validate ?? fieldConfig.hooks?.validateInput
    if (!validateHook) continue

    if (operation === 'delete') {
      await validateHook({
        listKey,
        fieldKey,
        operation: 'delete',
        item,
        context,
        hookContext: hookContextOf(context),
        addValidationError: addValidationError(fieldKey),
      })
    } else if (operation === 'create') {
      await validateHook({
        listKey,
        fieldKey,
        operation: 'create',
        inputData,
        item: undefined,
        resolvedData,
        context,
        hookContext: hookContextOf(context),
        addValidationError: addValidationError(fieldKey),
      })
    } else {
      await validateHook({
        listKey,
        fieldKey,
        operation: 'update',
        inputData,
        item,
        resolvedData,
        context,
        hookContext: hookContextOf(context),
        addValidationError: addValidationError(fieldKey),
      })
    }
  }

  if (errors.length > 0) {
    throw new ValidationError(errors, fieldErrors, codes)
  }
}

function fieldIsInWrite(
  fieldKey: string,
  operation: 'create' | 'update' | 'delete',
  resolvedData: Record<string, unknown> | undefined,
): boolean {
  return operation === 'delete' || (resolvedData !== undefined && fieldKey in resolvedData)
}

export async function executeFieldBeforeOperationHooks(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  inputData: Record<string, any>,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  resolvedData: Record<string, any>,
  fields: Record<string, FieldConfig>,
  operation: 'create' | 'update' | 'delete',
  context: AccessContext,
  listKey: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  item?: any,
): Promise<void> {
  for (const [fieldKey, fieldConfig] of Object.entries(fields)) {
    if (!fieldConfig.hooks?.beforeOperation) continue
    if (!fieldIsInWrite(fieldKey, operation, resolvedData)) continue

    if (operation === 'delete') {
      await fieldConfig.hooks.beforeOperation({
        listKey,
        fieldKey,
        operation: 'delete',
        item,
        context,
        hookContext: hookContextOf(context),
      })
    } else if (operation === 'create') {
      await fieldConfig.hooks.beforeOperation({
        listKey,
        fieldKey,
        operation: 'create',
        inputData,
        resolvedData,
        context,
        hookContext: hookContextOf(context),
      })
    } else {
      await fieldConfig.hooks.beforeOperation({
        listKey,
        fieldKey,
        operation: 'update',
        inputData,
        item,
        resolvedData,
        context,
        hookContext: hookContextOf(context),
      })
    }
  }
}

export async function executeFieldAfterOperationHooks(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  item: any,
  inputData: Record<string, unknown> | undefined,
  resolvedData: Record<string, unknown> | undefined,
  fields: Record<string, FieldConfig>,
  operation: 'create' | 'update' | 'delete',
  context: AccessContext,
  listKey: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  originalItem?: any,
): Promise<void> {
  for (const [fieldKey, fieldConfig] of Object.entries(fields)) {
    if (!fieldConfig.hooks?.afterOperation) continue
    if (!fieldIsInWrite(fieldKey, operation, resolvedData)) continue

    if (operation === 'delete') {
      await fieldConfig.hooks.afterOperation({
        listKey,
        fieldKey,
        operation: 'delete',
        originalItem,
        context,
        hookContext: hookContextOf(context),
      })
    } else if (operation === 'create') {
      await fieldConfig.hooks.afterOperation({
        listKey,
        fieldKey,
        operation: 'create',
        inputData,
        item,
        resolvedData,
        context,
        hookContext: hookContextOf(context),
      })
    } else {
      await fieldConfig.hooks.afterOperation({
        listKey,
        fieldKey,
        operation: 'update',
        inputData,
        originalItem,
        item,
        resolvedData,
        context,
        hookContext: hookContextOf(context),
      })
    }
  }
}

export function validateFieldRules(
  data: Record<string, unknown>,
  fieldConfigs: Record<string, FieldConfig>,
  operation: 'create' | 'update' = 'create',
  defaults?: ValidationDefaults,
): { errors: string[]; fieldErrors: Record<string, string>; coerced: Record<string, bigint> } {
  const result = validateWithZod(data, fieldConfigs, operation, defaults)

  if (result.success) {
    const coerced: Record<string, bigint> = {}
    for (const [key, value] of Object.entries(result.data)) {
      if (typeof value === 'bigint' && key in data && typeof data[key] !== 'bigint')
        coerced[key] = value
    }
    return { errors: [], fieldErrors: {}, coerced }
  }

  const fieldErrors = Object.fromEntries(
    Object.entries(result.errors).map(([field, message]) =>
      data[field] === undefined && fieldConfigs[field]?.db?.suppliedByHook === true
        ? [field, `${formatFieldName(field)} is required, and no hook supplied it`]
        : [field, message],
    ),
  )

  return { errors: Object.values(fieldErrors), fieldErrors, coerced: {} }
}
