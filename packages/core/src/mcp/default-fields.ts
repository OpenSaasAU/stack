import type { OpenSaasConfig } from '../config/types.js'

function nonDefaultFields(config: OpenSaasConfig, listKey: string): readonly string[] {
  return Object.entries(config.lists[listKey].fields)
    .filter(([, field]) => field.mcp?.defaultField === false)
    .map(([name]) => name)
}

/** `row` as a tool returns it when the caller named no fields. */
export function defaultItem(
  config: OpenSaasConfig,
  listKey: string,
  row: Record<string, unknown>,
): Record<string, unknown> {
  const left = new Set(nonDefaultFields(config, listKey))
  return Object.fromEntries(Object.entries(row).filter(([name]) => !left.has(name)))
}

/** The sentence a query tool adds for the fields it returns only by name, out of `selectable`. */
export function nonDefaultFieldsNote(
  config: OpenSaasConfig,
  listKey: string,
  selectable: Record<string, unknown>,
): string {
  const named = nonDefaultFields(config, listKey).filter((name) => Object.hasOwn(selectable, name))
  return named.length === 0 ? '' : `. Returns ${named.join(', ')} only when "fields" names it`
}
