import type { FieldConfig, OpenSaasConfig } from '@opensaas/stack-core'

function hiddenOnItemView(field: FieldConfig): boolean {
  const ui: unknown = field.ui
  if (typeof ui !== 'object' || ui === null || !('itemView' in ui)) return false
  const itemView: unknown = ui.itemView
  return (
    typeof itemView === 'object' &&
    itemView !== null &&
    'fieldMode' in itemView &&
    itemView.fieldMode === 'hidden'
  )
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
