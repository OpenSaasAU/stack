import type {
  FieldConfig,
  FieldKeys,
  OpenSaasConfig,
  RelationshipField,
  TypeInfo,
} from './types.js'

export type ForeignKeyOwnership =
  { kind: 'owner' } | { kind: 'inverse' } | { kind: 'invalid'; reason: string }

function parseRef(ref: string): { list: string; field?: string } | null {
  const parts = ref.split('.')
  if (parts.length === 1) return parts[0] ? { list: parts[0] } : null
  if (parts.length === 2 && parts[0] && parts[1]) return { list: parts[0], field: parts[1] }
  return null
}

function isRelationship(field: FieldConfig): field is RelationshipField {
  return field.type === 'relationship'
}

function claims<TTypeInfo extends TypeInfo, TKey extends FieldKeys<TTypeInfo['fields']>>(
  field: RelationshipField<TTypeInfo, TKey>,
): boolean {
  return field.db?.foreignKey === true
}

/**
 * Answers whether `field`'s side of its relationship owns the foreign key
 * column, without throwing: `owner`, `inverse`, or `invalid` with the reason.
 */
export function resolveForeignKeyOwnership<
  TTypeInfo extends TypeInfo,
  TKey extends FieldKeys<TTypeInfo['fields']> = FieldKeys<TTypeInfo['fields']>,
>(
  listKey: string,
  fieldName: string,
  field: RelationshipField<TTypeInfo, TKey>,
  config: OpenSaasConfig,
): ForeignKeyOwnership {
  const ref = parseRef(field.ref)
  if (!ref) return { kind: 'invalid', reason: `Invalid relationship ref: ${field.ref}` }
  const { list: targetList, field: targetField } = ref

  if (!targetField) return { kind: 'owner' }
  if (field.many) return { kind: 'inverse' }

  const targetListConfig = config.lists[targetList]
  if (!targetListConfig) {
    return { kind: 'invalid', reason: `Referenced list "${targetList}" not found in config` }
  }
  const targetFieldConfig = targetListConfig.fields[targetField]
  if (!targetFieldConfig) {
    return {
      kind: 'invalid',
      reason: `Referenced field "${targetList}.${targetField}" not found. If you want a one-sided relationship, use ref: "${targetList}" instead of ref: "${targetList}.${targetField}"`,
    }
  }
  if (!isRelationship(targetFieldConfig)) {
    return {
      kind: 'invalid',
      reason: `Referenced field "${targetList}.${targetField}" is not a relationship field`,
    }
  }
  const target = targetFieldConfig

  if (target.many) return { kind: 'owner' }

  const thisSideClaims = claims(field)
  const otherSideClaims = claims(target)
  if (thisSideClaims && otherSideClaims) {
    return {
      kind: 'invalid',
      reason: `Invalid one-to-one relationship: both "${listKey}.${fieldName}" and "${targetList}.${targetField}" have db.foreignKey set to true. Only one side can store the foreign key.`,
    }
  }
  if (thisSideClaims) return { kind: 'owner' }
  if (otherSideClaims) return { kind: 'inverse' }

  const comparison = listKey.localeCompare(targetList)
  if (comparison !== 0) return { kind: comparison < 0 ? 'owner' : 'inverse' }
  return { kind: fieldName.localeCompare(targetField) < 0 ? 'owner' : 'inverse' }
}
