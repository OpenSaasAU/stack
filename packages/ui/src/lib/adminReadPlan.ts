import { unstable_rethrow } from 'next/navigation.js'
import type { AnyStackContext, FieldConfig, OpenSaasConfig } from '@opensaas/stack-core'
import { getLabelFieldName } from '@opensaas/stack-core'
import { isRelationshipField } from '@opensaas/stack-core/fields'
import type { SessionVocabulary } from '@opensaas/stack-core/internal'
import { fieldReadable, vocabularyQuestionsOf } from './vocabularyQuestions.js'

export interface AdminReadPlan {
  /** The columns to `select`, leaving out every field the session can never read. */
  readonly columns: readonly string[]
  /** The relationships whose target list's `query` answers deny, or cannot be asked. */
  readonly unavailableRelations: ReadonlySet<string>
  /** The target column each available relationship's label reads, when the session can read it. */
  readonly relationColumns: ReadonlyMap<string, readonly string[]>
}

function readableColumns(
  vocabulary: SessionVocabulary,
  fields: Record<string, FieldConfig>,
): string[] {
  return Object.entries(fields)
    .filter(
      ([name, field]) =>
        !isRelationshipField(field) && vocabulary.fields.get(name)?.read !== 'deny',
    )
    .map(([name]) => name)
}

/**
 * What an admin read asks for, taken from the Session vocabulary: only fields
 * the session can read (or might, per row), and no relation to a list it cannot
 * query. A rule that throws answers deny there, so it never reaches the read.
 */
export async function planAdminRead(
  context: AnyStackContext,
  config: OpenSaasConfig,
  listKey: string,
  vocabulary: SessionVocabulary,
): Promise<AdminReadPlan> {
  const fields = config.lists[listKey].fields
  const unavailableRelations = new Set<string>()
  const relationColumns = new Map<string, readonly string[]>()
  await Promise.all(
    Object.entries(fields).map(async ([name, field]) => {
      if (!isRelationshipField(field)) return
      if (vocabulary.fields.get(name)?.read === 'deny') {
        unavailableRelations.add(name)
        return
      }
      const target = field.ref.split('.')[0]
      if (!Object.hasOwn(config.lists, target)) {
        unavailableRelations.add(name)
        return
      }
      try {
        const questions = vocabularyQuestionsOf(context, target)
        if (questions === null || (await questions.operation('query')) === 'deny') {
          unavailableRelations.add(name)
          return
        }
        const labelField = getLabelFieldName(config.lists[target])
        relationColumns.set(
          name,
          (await fieldReadable(questions, labelField)) ? [labelField] : ['id'],
        )
      } catch (error) {
        unstable_rethrow(error)
        console.error(`The relationship "${listKey}.${name}" could not be resolved:`, error)
        unavailableRelations.add(name)
      }
    }),
  )
  return { columns: readableColumns(vocabulary, fields), unavailableRelations, relationColumns }
}
