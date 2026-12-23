import type { FieldConfig, OpenSaasConfig } from '@opensaas/stack-core'

export function itemViewFieldMode(field: FieldConfig): 'edit' | 'read' | 'hidden' {
  const ui: unknown = field.ui
  if (typeof ui !== 'object' || ui === null || !('itemView' in ui)) return 'edit'
  const itemView: unknown = ui.itemView
  if (typeof itemView !== 'object' || itemView === null || !('fieldMode' in itemView)) return 'edit'
  const { fieldMode } = itemView
  return fieldMode === 'read' || fieldMode === 'hidden' ? fieldMode : 'edit'
}

function hiddenOnItemView(field: FieldConfig): boolean {
  return itemViewFieldMode(field) === 'hidden'
}

export function withoutItemViewHiddenFields(
  config: OpenSaasConfig,
  listKey: string,
): OpenSaasConfig {
  const listConfig = config.lists[listKey]
  const fields = Object.entries(listConfig.fields)
  if (!fields.some(([, field]) => hiddenOnItemView(field))) return config
  return {
    ...config,
    lists: {
      ...config.lists,
      [listKey]: {
        ...listConfig,
        fields: Object.fromEntries(fields.filter(([, field]) => !hiddenOnItemView(field))),
      },
    },
  }
}
