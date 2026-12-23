import type { AccessContext } from '../access/types.js'
import type { OpenSaasConfig } from '../config/types.js'
import { deriveContract } from '../contract/derive.js'
import type { ContractData } from '../contract/types.js'
import { DEPENDENT_RECORDS_MESSAGE, DatabaseError, ForeignKeyViolation } from './database-errors.js'
import { humanizeKey } from './prisma-errors.js'

const derivedModels = new WeakMap<OpenSaasConfig, ContractData['models']>()

function modelsOf(config: OpenSaasConfig): ContractData['models'] {
  const known = derivedModels.get(config)
  if (known !== undefined) return known
  const { models } = deriveContract(config)
  derivedModels.set(config, models)
  return models
}

function dependentListOf(
  config: OpenSaasConfig,
  listKey: string,
  table: string | undefined,
): string | undefined {
  if (table === undefined) return undefined
  try {
    const dependents = modelsOf(config).filter(
      (model) =>
        (model.table ?? model.name) === table &&
        [...model.foreignKeys, ...(model.compositeForeignKeys ?? [])].some(
          (foreignKey) => foreignKey.references.model === listKey,
        ),
    )
    return dependents.length === 1 ? dependents[0]?.name : undefined
  } catch {
    return undefined
  }
}

/**
 * The error a delete of `listKey` raises when the database refuses it because
 * other records point at the row. It names their list only to a session that
 * may query that list.
 */
export async function blockedDeleteError(
  error: ForeignKeyViolation,
  listKey: string,
  config: OpenSaasConfig,
  context: AccessContext,
): Promise<DatabaseError> {
  const dependent = dependentListOf(config, listKey, error.table)
  const questions =
    dependent === undefined ? undefined : context._sessionVocabularyQuestions?.(dependent)
  const nameable = questions && (await questions.operation('query')) !== 'deny'
  const message =
    dependent !== undefined && nameable
      ? `This ${humanizeKey(listKey).toLowerCase()} still has records in ${humanizeKey(dependent)}. Delete or reassign them first.`
      : DEPENDENT_RECORDS_MESSAGE
  return new ForeignKeyViolation(message, error.table, { cause: error.cause })
}
