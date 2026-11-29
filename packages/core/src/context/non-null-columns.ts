import type { ListConfig, OpenSaasConfig } from '../config/types.js'
import { ValidationError } from '../hooks/index.js'

interface NotNullColumn {
  field: string
  column: string
  hasDefault: boolean
}

function notNullColumns(
  listName: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- ListConfig must accept any TypeInfo
  listConfig: ListConfig<any>,
  config: OpenSaasConfig,
): NotNullColumn[] {
  const columns: NotNullColumn[] = []
  for (const [field, fieldConfig] of Object.entries(listConfig.fields)) {
    if (typeof fieldConfig.getContractField !== 'function') continue
    const descriptor = fieldConfig.getContractField(field, listName, config)
    if (descriptor.kind === 'column' && !descriptor.nullable) {
      columns.push({ field, column: descriptor.name, hasDefault: descriptor.default !== undefined })
    } else if (
      descriptor.kind === 'relation' &&
      descriptor.foreignKey !== undefined &&
      !descriptor.foreignKey.nullable
    ) {
      columns.push({ field, column: descriptor.foreignKey.name, hasDefault: false })
    }
  }
  return columns
}

export function assertNonNullColumns(
  listName: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- ListConfig must accept any TypeInfo
  listConfig: ListConfig<any>,
  config: OpenSaasConfig,
  operation: 'create' | 'update',
  writeData: Record<string, unknown>,
): void {
  const errors: string[] = []
  for (const { field, column, hasDefault } of notNullColumns(listName, listConfig, config)) {
    const value = writeData[column]
    const cleared = value === null
    const missing = operation === 'create' && value === undefined && !hasDefault
    if (cleared || missing) errors.push(`${listName}.${field} is required and cannot be empty`)
  }
  if (errors.length > 0) throw new ValidationError(errors)
}
