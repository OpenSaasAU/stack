import type { ListConfig } from '@opensaas/stack-core'

export type AnyField = ListConfig<
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- ListConfig must accept any TypeInfo
  any
>['fields'][string] & {
  ref?: string
  isIndexed?: true | 'unique'
  validation?: { isRequired?: boolean }
  db?: { foreignKey?: boolean; onDelete?: string }
}

export type AnyListConfig = Omit<
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- ListConfig must accept any TypeInfo
  ListConfig<any>,
  'fields'
> & { fields: Record<string, AnyField> }

export type AnyLists = Record<string, AnyListConfig>
