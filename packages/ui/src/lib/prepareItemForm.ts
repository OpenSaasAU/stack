import {
  type AccessContext,
  getLabelFieldName,
  getRelationshipOptions,
  OpenSaasConfig,
  resolveForeignKeyOwnership,
} from '@opensaas/stack-core'
import { isRelationshipField } from '@opensaas/stack-core/fields'
import type { FieldConfig, ListConfig } from '@opensaas/stack-core'
import type { SessionVocabulary } from '@opensaas/stack-core/internal'
import type { SerializableFieldConfig } from './serializeFieldConfig.js'
import {
  formValuesForSession,
  readId,
  readSessionVocabulary,
  serializeFieldsForSession,
  SessionVocabularyUnavailableError,
  withheldFieldNames,
} from './sessionFieldConfigs.js'
import { fieldReadable, vocabularyQuestionsOf } from './vocabularyQuestions.js'

function unreadableForeignKeys(
  vocabulary: SessionVocabulary,
  config: OpenSaasConfig,
  listKey: string,
  fields: Record<string, FieldConfig>,
): string[] {
  return Object.entries(fields).flatMap(([fieldName, field]) => {
    if (vocabulary.fields.get(fieldName)?.read !== 'deny') return []
    if (!isRelationshipField(field)) return []
    if (!Object.hasOwn(config.lists, field.ref.split('.')[0])) return []
    const ownership = resolveForeignKeyOwnership(listKey, fieldName, field, config)
    return ownership.kind === 'owner' ? [`${fieldName}Id`] : []
  })
}

function extractSelectedIds(value: unknown, many: boolean | undefined): string[] {
  if (many) {
    return Array.isArray(value) ? value.map(readId).filter((id): id is string => id !== null) : []
  }
  const id = readId(value)
  return id === null ? [] : [id]
}

/**
 * Data prepared on the server for the client item form.
 *
 * Everything here is JSON-serializable and contains only what `ItemFormClient`
 * needs to render — see the repo rule on minimal, serializable client props.
 */
export interface PreparedItemForm {
  /** Field configs stripped of functions/non-serializable props. */
  serializableFields: Record<string, SerializableFieldConfig>
  /** Initial form values (relationships reduced to ids, client transforms applied). */
  initialData: Record<string, unknown>
  /** Relationship options keyed by field name. */
  relationshipData: Record<string, Array<{ id: string; label: string }>>
}

/** The relation names an item form's own read reaches, one hop each. */
export function buildRelationshipInclude(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- ListConfig is generic over TypeInfo
  listConfig: ListConfig<any>,
): string[] {
  return Object.entries(listConfig.fields)
    .filter(([, fieldConfig]) => (fieldConfig as { type: string }).type === 'relationship')
    .map(([fieldName]) => fieldName)
}

/**
 * Prepare the serializable props for `ItemFormClient` from an already-fetched
 * record (or an empty object for create).
 *
 * This is shared by `ItemForm` (which fetches through the composed read) and
 * `SingletonView` (which resolves via the singleton `get()`), so the
 * relationship/serialization logic lives in exactly one place.
 *
 * `operation` is the write this form performs: a field the session's Session
 * vocabulary denies for it is marked read-only, and a field it can never read
 * is withheld unless the form may write it.
 *
 * `itemId` is the record an update form edits. When given, core answers each
 * row-dependent write rule for that row as stored, as the update decides it
 * (#1402), so a field its rule denies there renders read-only. `itemData` is
 * the session's own secured read, so a row-dependent `read` rule has already
 * been applied to it.
 */
export async function prepareItemForm(
  context: AccessContext,
  config: OpenSaasConfig,
  listKey: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- ListConfig is generic over TypeInfo
  listConfig: ListConfig<any>,
  itemData: Record<string, unknown>,
  operation: 'create' | 'update',
  itemId?: string | number,
  resolvedVocabulary?: SessionVocabulary,
): Promise<PreparedItemForm> {
  const vocabularyPromise = resolvedVocabulary
    ? Promise.resolve(resolvedVocabulary)
    : readSessionVocabulary(context, listKey, operation === 'update' ? itemId : undefined)
  const relationshipData: Record<string, Array<{ id: string; label: string }>> = {}
  const relationshipFields = Object.entries(listConfig.fields).filter(
    ([, fieldConfig]) => (fieldConfig as { type: string }).type === 'relationship',
  ) as Array<[string, { type: string; ref?: string; many?: boolean }]>

  const relationshipResults = await Promise.all(
    relationshipFields.map(async ([fieldName, fieldConfigAny]) => {
      const ref = fieldConfigAny.ref
      if (!ref) return null
      const relatedListName = ref.split('.')[0]
      if (!Object.hasOwn(config.lists, relatedListName)) return null
      const relatedListConfig = config.lists[relatedListName]

      try {
        const related = vocabularyQuestionsOf(context, relatedListName)
        if (related === null) throw new SessionVocabularyUnavailableError(relatedListName)
        const [vocabulary, relatedQuery] = await Promise.all([
          vocabularyPromise,
          related.operation('query'),
        ])
        if (withheldFieldNames(vocabulary, [fieldName], operation).has(fieldName)) return null
        if (relatedQuery === 'deny') return [fieldName, []] as const
        const labelField = getLabelFieldName(relatedListConfig)
        const options = await getRelationshipOptions(context, config, relatedListName, {
          labelReadable: await fieldReadable(related, labelField),
          selectedIds: extractSelectedIds(itemData[fieldName], fieldConfigAny.many),
          ...(itemId !== undefined && relatedListName === listKey
            ? { scope: { id: { notIn: [itemId] } } }
            : {}),
        })
        return [fieldName, options] as const
      } catch (error) {
        console.error(`Failed to fetch relationship items for ${fieldName}:`, error)
        return [fieldName, []] as const
      }
    }),
  )

  for (const result of relationshipResults) {
    if (result) relationshipData[result[0]] = [...result[1]]
  }

  const vocabulary = await vocabularyPromise
  const { fields: serializableFields } = serializeFieldsForSession({
    vocabulary,
    config,
    listKey,
    fields: listConfig.fields,
    purpose: operation,
    itemId: readId(itemData),
  })

  const formData = { ...itemData }
  for (const [fieldName, fieldConfig] of Object.entries(listConfig.fields)) {
    const fieldConfigAny = fieldConfig as {
      type: string
      many?: boolean
    }
    if (fieldConfigAny.type === 'relationship' && formData[fieldName]) {
      const value = formData[fieldName]
      if (fieldConfigAny.many && Array.isArray(value)) {
        formData[fieldName] = value.map(readId).filter((id): id is string => id !== null)
      } else {
        const id = readId(value)
        if (id !== null) formData[fieldName] = id
      }
    }
  }

  const initialData = formValuesForSession({
    vocabulary,
    fields: listConfig.fields,
    values: formData,
    purpose: operation,
  })
  for (const key of unreadableForeignKeys(vocabulary, config, listKey, listConfig.fields)) {
    delete initialData[key]
  }

  return { serializableFields, initialData, relationshipData }
}
