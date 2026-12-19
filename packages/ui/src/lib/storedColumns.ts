const columnsKey = (listKey: string) => `opensaas-list-columns:${listKey}`

/** The column set the admin last chose for `listKey`, limited to `available`. */
export function readStoredColumns(listKey: string, available: readonly string[]): string[] {
  try {
    const stored = localStorage.getItem(columnsKey(listKey))
    if (!stored) return []
    return stored.split(',').filter((name) => available.includes(name))
  } catch {
    return []
  }
}

/** Remember `columns` for `listKey`, or forget the choice when `columns` is `null`. */
export function storeColumns(listKey: string, columns: readonly string[] | null): void {
  try {
    if (columns === null) localStorage.removeItem(columnsKey(listKey))
    else localStorage.setItem(columnsKey(listKey), columns.join(','))
  } catch {}
}
