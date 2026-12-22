import type { BaseFieldConfig, FieldKeys, TypeInfo } from '@opensaas/stack-core/extend'
import type { TextField } from '@opensaas/stack-core/fields'
import type { SearchableOptions, SearchableMetadata } from '../config/types.js'

/**
 * High-level field wrapper that automatically adds embedding field and hooks
 *
 * This wrapper makes it easy to add semantic search to any text field by
 * automatically creating a companion embedding field that stays in sync.
 *
 * @example
 * ```typescript
 * import { text } from '@opensaas/stack-core/fields'
 * import { searchable } from '@opensaas/stack-rag/fields'
 *
 * fields: {
 *   content: searchable(text(), {
 *     provider: 'openai',
 *     dimensions: 1536
 *   })
 * }
 * ```
 *
 * This is equivalent to the manual pattern:
 * ```typescript
 * fields: {
 *   content: text(),
 *   contentEmbedding: embedding({
 *     sourceField: 'content',
 *     provider: 'openai',
 *     dimensions: 1536,
 *     autoGenerate: true
 *   })
 * }
 * ```
 *
 * @param field - The field to make searchable (must be text(); other types fail `opensaas generate`)
 * @param options - Embedding provider and dimensions for the companion embedding field
 * @returns The same field with searchable metadata attached
 */
export function searchable<
  TTypeInfo extends TypeInfo = TypeInfo,
  TKey extends FieldKeys<TTypeInfo['fields']> = FieldKeys<TTypeInfo['fields']>,
>(
  field: TextField<TTypeInfo, TKey>,
  options?: SearchableOptions,
): TextField<TTypeInfo, TKey> & { _searchable: SearchableMetadata }
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Searchable must accept any field config
export function searchable<T extends BaseFieldConfig<any>>(
  field: T,
  options?: SearchableOptions,
): T & { _searchable: SearchableMetadata }
export function searchable<T extends object>(
  field: T,
  options: SearchableOptions = {},
): T & { _searchable: SearchableMetadata } {
  const { embeddingFieldName, provider, dimensions } = options

  return {
    ...field,
    _searchable: {
      embeddingFieldName: embeddingFieldName || '',
      provider,
      dimensions,
    },
  }
}
