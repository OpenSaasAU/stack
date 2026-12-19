import type { ListConfig, OpenSaasConfig, ValidationDefaults } from '../config/types.js'
import type { AccessContext } from '../access/types.js'
import {
  executeResolveInput,
  executeValidate,
  executeFieldResolveInputHooks,
  executeFieldValidateHooks,
  validateFieldRules,
  splitMultiColumnFields,
  ValidationError,
} from '../hooks/index.js'
import { applyCreateDefaults } from './apply-defaults.js'
import { checkFieldAccess, writeRuleRow } from '../access/field-access.js'
import { FieldWriteRefusedError } from '../lib/validation-error.js'
import { bindSessionReadOnly } from '../access/actor.js'
import { resolveListMembers } from '../members/list-members.js'

/**
 * The transform+validate span of a write. See the "Hook Pipeline" and "Write
 * Pipeline" glossary terms in CONTEXT.md for the full phase order and the
 * boundary with the Write Pipeline (which owns side-effect hooks, access,
 * writable-field filtering, nested operations, persistence, Field Visibility).
 */

export interface HookPipelineArgs {
  operation: 'create' | 'update'
  listName: string
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- ListConfig must accept any TypeInfo
  listConfig: ListConfig<any>
  config: OpenSaasConfig
  inputData: Record<string, unknown>
  item: Record<string, unknown> | undefined
  context: AccessContext
  defaults?: ValidationDefaults
}

export interface HookPipelineResult {
  /** The logical payload every hook sees; multi-column fields keep their logical key. */
  resolvedData: Record<string, unknown>
  /** `resolvedData` with each multi-column field replaced by its physical columns; what is persisted. */
  splitData: Record<string, unknown>
  /**
   * Every field key `applyCreateDefaults` filled on this run (empty for
   * `update`, since that function only runs on create) — see its own doc
   * comment for why the write pipeline exempts exactly these keys from
   * field-level `create` access.
   */
  defaultedFields: Set<string>
}

export interface HookPipeline {
  run(args: HookPipelineArgs): Promise<HookPipelineResult>
}

async function runHookPipeline(args: HookPipelineArgs): Promise<HookPipelineResult> {
  const { operation, listName, listConfig, config, inputData, item, context, defaults } = args
  const callerFields = Object.keys(inputData).filter((key) => inputData[key] !== undefined)

  let resolvedData = await executeResolveInput(
    listConfig.hooks,
    operation === 'create'
      ? {
          listKey: listName,
          operation: 'create',
          inputData,
          resolvedData: { ...inputData },
          item: undefined,
          context,
        }
      : {
          listKey: listName,
          operation: 'update',
          inputData,
          resolvedData: { ...inputData },
          item,
          context,
        },
  )

  resolvedData = await executeFieldResolveInputHooks(
    inputData,
    resolvedData,
    listConfig.fields,
    operation,
    context,
    listName,
    item,
  )

  const defaultedFields = new Set<string>()
  if (operation === 'create') {
    resolvedData = applyCreateDefaults(resolvedData, listConfig.fields, defaultedFields)
  }

  await executeValidate(
    listConfig.hooks,
    operation === 'create'
      ? {
          listKey: listName,
          operation: 'create',
          inputData,
          resolvedData,
          item: undefined,
          context,
        }
      : {
          listKey: listName,
          operation: 'update',
          inputData,
          resolvedData,
          item,
          context,
        },
  )

  await executeFieldValidateHooks(
    inputData,
    resolvedData,
    listConfig.fields,
    operation,
    context,
    listName,
    item,
  )

  const validation = validateFieldRules(resolvedData, listConfig.fields, operation, defaults)
  if (validation.errors.length > 0) {
    await refuseUnwritableInvalidFields({
      fieldErrors: validation.fieldErrors,
      callerFields,
      operation,
      listName,
      listConfig,
      config,
      inputData,
      item,
      context,
    })
    throw new ValidationError(validation.errors, validation.fieldErrors)
  }
  Object.assign(resolvedData, validation.coerced)

  const splitData = await splitMultiColumnFields(
    inputData,
    resolvedData,
    resolveListMembers(config, listName),
    operation,
    context,
    item,
  )

  return { resolvedData, splitData, defaultedFields }
}

async function refuseUnwritableInvalidFields(args: {
  fieldErrors: Record<string, string>
  callerFields: readonly string[]
  operation: 'create' | 'update'
  listName: string
  listConfig: HookPipelineArgs['listConfig']
  config: OpenSaasConfig
  inputData: Record<string, unknown>
  item: Record<string, unknown> | undefined
  context: AccessContext
}): Promise<void> {
  const { fieldErrors, operation, listConfig, context, item } = args
  const ruleRow = writeRuleRow(item, listConfig.fields, args.config, args.listName)
  for (const fieldName of args.callerFields) {
    if (!Object.hasOwn(fieldErrors, fieldName)) continue
    const fieldConfig = listConfig.fields[fieldName]
    const canWrite = await checkFieldAccess(fieldConfig?.access, operation, {
      session: context.session,
      item,
      context: bindSessionReadOnly({ ...context, _isSudo: context._isSudo }),
      inputData: args.inputData,
      ruleRow,
    })
    if (!canWrite) {
      throw new FieldWriteRefusedError(
        operation,
        fieldName,
        `Cannot ${operation} "${fieldName}": field-level access denied.`,
      )
    }
  }
}

export const hookPipeline: HookPipeline = {
  run: runHookPipeline,
}
