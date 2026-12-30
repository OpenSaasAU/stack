'use client'

import * as React from 'react'
import { useFocusRescue } from '../lib/useFocusRescue.js'
import { readStoredColumns, storeColumns } from '../lib/storedColumns.js'
import Link from 'next/link.js'
import { AlertTriangle, ArrowUpDown, Columns3, Funnel, Inbox, Plus, SearchX } from 'lucide-react'
import { useRouter } from 'next/navigation.js'
import { cn, formatFieldName, isCountAlignedColumn, pluralize } from '../lib/utils.js'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableSortButton,
} from '../primitives/table.js'
import { Button } from '../primitives/button.js'
import { SelectionCheckbox } from './SelectionCheckbox.js'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../primitives/dropdown-menu.js'
import { EmptyState } from './EmptyState.js'
import { CellRenderer, rendersAnchorFreeCell } from './cells/CellRenderer.js'
import { isHiddenValue } from '../lib/hiddenValue.js'
import type { CellValue } from './cells/registry.js'
import { FilterBuilder, type FilterBuilderHandle } from './FilterBuilder.js'
import { AvatarLabelCell } from './cells/AvatarLabelCell.js'
import { RowSelectionBar } from './RowSelectionBar.js'
import { BulkActions, type SerializedBulkAction } from './BulkActions.js'
import { RowActions, type SerializedRowAction } from './RowActions.js'
import { PresetTabs, type SerializedPresetView } from './PresetTabs.js'
import { useRowSelection, getPageCheckboxState } from '../lib/useRowSelection.js'
import { useBulkStatus, type BulkReport } from '../lib/useBulkStatus.js'
import type { SerializableFieldConfig } from '../lib/serializeFieldConfig.js'
import { isDefaultColumnField } from '../lib/defaultColumns.js'
import {
  readServerDensity,
  readStoredDensity,
  storeDensity,
  subscribeDensity,
} from '../lib/density.js'
import { DEFAULT_PAGE_SIZE } from '../lib/pageSize.js'
import {
  CARD_CELL,
  CARD_PINNED_CELL,
  CARD_ROW,
  CARD_TITLE_CELL,
  WIDE_STICKY_ACTIONS_CELL,
} from '../lib/tableClasses.js'
import type { ServerActionInput } from '../server/types.js'
import {
  describeToken,
  fieldToken,
  entriesQuery,
  hydrateEntries,
  isRecordLookupField,
  placeEntries,
  type FilterFields,
  type ResolvedFilterRecord,
} from '../lib/filterBuilderOptions.js'
import {
  recordIdFilterToken,
  serializeFilterQuery,
  type FilterFieldSuggestion,
  type FilterToken,
} from '@opensaas/stack-core/client-safe'

/** Where a to-many count links: the other list's URL key and its field naming this list. */
export interface CountFilterLink {
  urlKey: string
  field: string
}

/**
 * The filter term whose removal returns the most rows when the applied query
 * returns none, resolved on the server for this session.
 */
export interface FilterRemoval {
  /** The applied query the removal was counted against. */
  search: string
  /** The query without the term. */
  query: string
  /** The term's chip text, e.g. `Status is Draft`. */
  sentence: string
  /** How many rows `query` returns for this session. */
  rows: number
}

function valueFilterToken(
  suggestion: FilterFieldSuggestion | undefined,
  column: string,
  value: unknown,
): { token: FilterToken; label: string | null } | null {
  if (!suggestion) return null
  if (isRecordLookupField(suggestion)) {
    if (typeof value !== 'object' || value === null || !('id' in value)) return null
    const id = value.id
    if (typeof id !== 'string' && typeof id !== 'number') return null
    const label = 'label' in value && typeof value.label === 'string' ? value.label : null
    return { token: recordIdFilterToken(column, String(id)), label }
  }
  if (suggestion.valueSource.kind !== 'enum') return null
  if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') {
    return null
  }
  const option = suggestion.valueSource.options.find(
    (candidate) => candidate.value === String(value),
  )
  return option ? { token: fieldToken(column, 'eq', option.value), label: null } : null
}

function parseBulkDeleteResult(
  result: unknown,
  attempted: number,
): { deleted: number; total: number } {
  if (typeof result === 'object' && result !== null && 'deleted' in result && 'total' in result) {
    const { deleted, total } = result as { deleted: unknown; total: unknown }
    if (typeof deleted === 'number' && typeof total === 'number') return { deleted, total }
  }
  return { deleted: 0, total: attempted }
}

function parseDeleteReason(result: unknown): string | undefined {
  if (typeof result !== 'object' || result === null || !('reason' in result)) return undefined
  const { reason } = result
  return typeof reason === 'string' && reason.length > 0 ? reason : undefined
}

const OUTCOME_UNKNOWN = 'the result is unknown — refresh to check'

function warning(text: string): BulkReport {
  return { text, tone: 'warning' }
}

function asSentence(text: string): string {
  return /[.!?…]$/.test(text) ? text : `${text}.`
}

function incompleteReason(changed: number, attempted: number): string {
  const missed = changed > 0 ? 'The rest' : attempted === 1 ? 'The record' : 'The records'
  return `${missed} may be gone, or you may not have permission.`
}

function deleteReport(deleted: number, attempted: number): BulkReport {
  const counted = `${deleted} of ${attempted} deleted`
  if (deleted >= attempted) return { text: counted }
  const outcome = deleted === 0 ? 'Nothing was deleted' : counted
  return warning(`${asSentence(outcome)} ${incompleteReason(deleted, attempted)}`)
}

function textIn(result: object, key: 'message' | 'error'): string | undefined {
  const value: unknown = Reflect.get(result, key)
  return typeof value === 'string' && value.length > 0 ? value : undefined
}

function actionReport(
  result: unknown,
  key: 'bulkAction' | 'rowAction',
  label: string,
  {
    attempted,
    fallback,
    errorPrefix = '',
  }: { attempted: number; fallback: BulkReport; errorPrefix?: string },
): BulkReport {
  if (typeof result !== 'object' || result === null || !(key in result)) return fallback
  const message = textIn(result, 'message')
  if (Reflect.get(result, key) !== true) {
    const error = textIn(result, 'error')
    return error === undefined ? fallback : warning(`${errorPrefix}${error}`)
  }
  const changed: unknown = Reflect.get(result, 'changed')
  if (typeof changed !== 'number' || changed >= attempted) {
    return { text: message ?? `${label} complete` }
  }
  const outcome =
    message ??
    `${label}: ${changed === 0 ? 'nothing was changed' : `${changed} of ${attempted} changed`}`
  return warning(`${asSentence(outcome)} ${incompleteReason(changed, attempted)}`)
}

const PAGE_SIZES = [
  { value: 25, label: '25' },
  { value: 50, label: '50' },
  { value: 100, label: '100' },
]

const DENSITIES = [
  { value: 'comfortable', label: 'Comfortable' },
  { value: 'compact', label: 'Compact' },
] as const

function SegmentedControl<T extends string | number>({
  label,
  slot,
  options,
  value,
  onChange,
  className,
}: {
  label: string
  slot: string
  options: ReadonlyArray<{ value: T; label: string }>
  value: T
  onChange: (value: T) => void
  className?: string
}) {
  return (
    <div
      role="group"
      aria-label={label}
      data-slot={slot}
      className="inline-flex overflow-hidden rounded-md border"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            'h-9 px-3 font-sans text-sm text-muted-foreground transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring aria-pressed:bg-muted aria-pressed:font-medium aria-pressed:text-foreground',
            className,
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

interface ListUrlState {
  preset: string | null
  search: string
  sort: { field: string; direction: 'asc' | 'desc' } | null
  page: number
  pageSize: number
  columns: string[] | null
}

export interface ListViewClientProps {
  items: Array<Record<string, unknown>>
  fieldTypes: Record<string, string>
  /**
   * Serialised per-field config, keyed by field name. Drives Cell resolution
   * (per-field override, select option variants, relationship ref) and, absent
   * an explicit `columns` list, default-column curation (issue #1018, see
   * `isDefaultColumnField`). Optional, and may cover only a subset of
   * `fieldTypes`' keys — `columnField` below synthesises a fallback per-column
   * for cell rendering, and a column missing an entry here has no
   * `ui.listView.defaultColumn` declaration to curate by, so it defaults to
   * shown, the same as when `fields` is omitted entirely.
   */
  fields?: Record<string, SerializableFieldConfig>
  relationshipRefs: Record<string, string>
  columns?: string[]
  /**
   * Every column the column picker offers, in order. `ListView` passes the
   * list's displayable fields, after any configured column outside them. The
   * picker writes `?columns=`, so it is offered only when this is supplied by
   * a page that reads that param back into `columns`.
   */
  availableColumns?: string[]
  /**
   * The column set shown when no `?columns=` is chosen. A pick that lands on
   * exactly this set drops `?columns=` instead of writing it.
   */
  defaultColumns?: string[]
  /**
   * Whether `columns` is the admin's own `?columns=` choice, which navigation
   * then carries along and the picker offers to reset.
   */
  columnsChosen?: boolean
  /**
   * Whether to offer the rows-per-page control. It writes `?pageSize=`, so a
   * page sets this only when it reads that param back into `pageSize`.
   */
  pageSizeControl?: boolean
  /**
   * Which columns offer a sort affordance, keyed by column name. `ListView`
   * resolves this on the server by asking whether this session's read can order
   * by each column; a column absent here is not sortable.
   */
  sortableFields?: Record<string, boolean>
  /**
   * Default sort for the table (from the list's `ui.listView.initialSort`).
   * Seeds the initial sort column/direction. When omitted, the table starts
   * unsorted (current default behaviour).
   */
  initialSort?: { field: string; direction: 'asc' | 'desc' }
  listKey: string
  urlKey: string
  basePath: string
  page: number
  /**
   * The page the URL asks for, when it differs from the `page` shown. A bulk
   * action's report stays up until this changes. Defaults to `page`.
   */
  requestedPage?: number
  pageSize: number
  total: number
  search?: string
  /**
   * Serializable per-field filter metadata (from the core engine's
   * `collectFilterSuggestions`) that drives the Filter builder's field /
   * operator / value pickers. When empty, the builder shows only free-text search.
   */
  filterSuggestions?: FilterFieldSuggestion[]
  /**
   * The Preset views this session may open, as `{ key, label }`, in
   * declaration order. When non-empty, they render as tabs after an implicit
   * "All" tab.
   */
  presets?: SerializedPresetView[]
  /**
   * The key of the open Preset view. `search` and `initialSort` then carry its
   * resolved query and sort, so the first edit writes them out as `?search=`
   * and `?sort=` and drops `?preset=`, leaving the rows on screen unchanged.
   */
  activePreset?: string
  /**
   * The records the `field:#id` tokens in `search` name, keyed by field: each
   * id the related list accepts, with the Item label resolved server-side
   * through the secured context, or `null` when the session cannot read it.
   */
  recordLabels?: Record<string, ResolvedFilterRecord[]>
  /**
   * The to-many columns whose count links to the matching rows on the other
   * list, filtered by `field:#id`, keyed by column.
   */
  countLinks?: Record<string, CountFilterLink>
  /**
   * The generic server action (rebuilds the session context server-side). Used
   * by the built-in Bulk action Delete to remove each selected row through the
   * secured context. When omitted, no bulk delete is offered.
   */
  serverAction?: (input: ServerActionInput) => Promise<unknown>
  /**
   * Whether the built-in Delete and the selection affordance are offered.
   * `ListView` sets it from `ui.hideDelete` and the session's vocabulary.
   * Per-row denials are absorbed by Silent failure into the "N of M deleted"
   * report.
   */
  canDelete?: boolean
  /** The list's `ui.plural`, which the confirmations use instead of English plural rules. */
  pluralLabel?: string
  /** Whether the Create affordance is offered. `ListView` sets it from `ui.hideCreate` and the session's vocabulary. Defaults to `true`. */
  canCreate?: boolean
  /**
   * The label column to render with an initials-avatar Cell (issue #735). Set by
   * `ListView` to the list's resolved label field when the list opts in via
   * `ui.avatar`; omitted otherwise (text-only label, the default). A per-field
   * cell override on that field still wins.
   */
  avatarColumn?: string
  /** The column holding each row's Item label, which names the row's checkbox. */
  labelColumn?: string
  /**
   * Serialisable metadata for the list's custom Bulk actions (issue #736), in
   * declaration order. Carries only `key`/`label`/`variant`/`destructive` — the
   * server-side handlers never cross the boundary. `ListView` filters this to
   * the actions the session may see (each action's `hasAccess`) before passing
   * it here. When non-empty, row selection is enabled even if delete is denied.
   */
  bulkActions?: SerializedBulkAction[]
  /**
   * Serialisable metadata for the Row actions this session may see, in
   * declaration order. Handlers never cross the boundary.
   */
  rowActions?: SerializedRowAction[]
  /**
   * The keys of the Row actions each row offers, keyed by row id, resolved on
   * the server from each action's `isAvailable`. A row absent here offers only
   * the built-in actions.
   */
  rowActionKeys?: Record<string, string[]>
  /**
   * The columns shown only because the applied query filters on them,
   * resolved on the server and shown after `columns`. They are never written
   * to `?columns=` and never become the row's title column.
   */
  autoColumns?: string[]
  /**
   * When the applied query returns no rows, the term whose removal returns
   * the most, counted on the server through the secured context. `null` or
   * absent when no single removal returns any.
   */
  filterRemoval?: FilterRemoval | null
}

function connectorPairOf(label: string | null): string | null {
  const at = label?.indexOf(' between ') ?? -1
  return label && at >= 0 ? label.slice(at) : null
}

function listViewLanding(
  root: HTMLElement,
  lost: HTMLElement,
  focusFilter: () => HTMLElement | null,
): HTMLElement | null {
  const find = (selector: string) => root.querySelector<HTMLElement>(selector)
  const pair = connectorPairOf(
    lost.dataset.slot === 'filter-builder-connector' ? lost.getAttribute('aria-label') : null,
  )
  const sameConnector =
    pair === null
      ? null
      : ([...root.querySelectorAll<HTMLElement>('[data-slot="filter-builder-connector"]')].find(
          (connector) => connectorPairOf(connector.getAttribute('aria-label')) === pair,
        ) ?? null)
  return (
    sameConnector ??
    find('[data-slot="selection-status-dismiss"]') ??
    (lost.closest('[data-slot="selection-bar"]') !== null ||
    lost.dataset.slot?.startsWith('selection')
      ? find('[aria-label="Select all rows on this page"]')
      : null) ??
    focusFilter()
  )
}

export function ListViewClient({
  items,
  fieldTypes,
  fields,
  relationshipRefs,
  columns,
  availableColumns,
  defaultColumns,
  columnsChosen = false,
  pageSizeControl = false,
  sortableFields = {},
  initialSort,
  listKey,
  urlKey,
  basePath,
  page,
  requestedPage = page,
  pageSize,
  total,
  search: initialSearch,
  filterSuggestions = [],
  presets = [],
  activePreset,
  recordLabels,
  countLinks = {},
  serverAction,
  canDelete = false,
  pluralLabel,
  canCreate = true,
  avatarColumn,
  labelColumn,
  bulkActions = [],
  rowActions = [],
  rowActionKeys = {},
  autoColumns = [],
  filterRemoval,
}: ListViewClientProps) {
  const viewRoot = React.useRef<HTMLDivElement>(null)
  const filterBuilder = React.useRef<FilterBuilderHandle>(null)
  useFocusRescue(viewRoot, (lost) =>
    viewRoot.current
      ? listViewLanding(viewRoot.current, lost, () => filterBuilder.current?.focusInput() ?? null)
      : null,
  )
  const router = useRouter()
  const filterFields: FilterFields = React.useMemo(
    () => new Map(filterSuggestions.map((suggestion) => [suggestion.field, suggestion])),
    [filterSuggestions],
  )
  const appliedEntries = React.useMemo(() => hydrateEntries(initialSearch ?? ''), [initialSearch])
  const [isFiltering, startFiltering] = React.useTransition()
  const sortBy = initialSort?.field ?? null
  const sortOrder = initialSort?.direction ?? 'asc'
  const density = React.useSyncExternalStore(subscribeDensity, readStoredDensity, readServerDensity)
  const compact = density === 'compact'

  const filterKey = initialSearch ?? ''
  const selection = useRowSelection(listKey, filterKey)

  const hasCustomBulkActions = bulkActions.length > 0
  const selectionEnabled = canDelete || hasCustomBulkActions
  const canBulkDelete = canDelete && !!serverAction
  const canRunBulkActions = hasCustomBulkActions && !!serverAction

  const {
    status: bulkStatus,
    setStatus: setBulkStatus,
    clearStatus,
    keepThroughNextReset,
  } = useBulkStatus(
    listKey,
    JSON.stringify([initialSort ?? null, initialSearch ?? null, requestedPage, pageSize]),
  )

  const pageIds = items.map((item) => String(item.id))
  const itemName = formatFieldName(listKey).toLowerCase()
  const itemPlural = pluralLabel ? pluralLabel.toLowerCase() : pluralize(itemName)
  const [bulkRunning, setBulkRunning] = React.useState(false)
  const runBulk = async (unknownLabel: string, run: () => Promise<BulkReport>) => {
    if (!serverAction) return
    setBulkRunning(true)
    try {
      setBulkStatus(await run(), { handoff: true })
      selection.clear()
    } catch {
      setBulkStatus(warning(`${unknownLabel}: ${OUTCOME_UNKNOWN}`), { handoff: true })
    } finally {
      setBulkRunning(false)
      router.refresh()
    }
  }

  const handleToggle = (id: string) => {
    clearStatus()
    selection.toggle(id)
  }
  const handleTogglePage = () => {
    clearStatus()
    selection.togglePage(pageIds)
  }

  const baseColumns =
    columns || Object.keys(fieldTypes).filter((key) => isDefaultColumnField(fields?.[key]))
  const chosenColumns = baseColumns.filter((column) => !autoColumns.includes(column))
  const displayColumns = [
    ...baseColumns,
    ...autoColumns.filter((column) => !baseColumns.includes(column)),
  ]
  const totalPages = Math.ceil(total / pageSize)
  const hasNextPage = page < totalPages
  const hasPrevPage = page > 1

  const activePresetLabel =
    activePreset === undefined
      ? undefined
      : presets.find((preset) => preset.key === activePreset)?.label

  const current: ListUrlState = {
    preset: activePreset ?? null,
    search: initialSearch ?? '',
    sort: sortBy ? { field: sortBy, direction: sortOrder } : null,
    page,
    pageSize,
    columns: columnsChosen ? chosenColumns : null,
  }

  const buildUrl = (changes: Partial<ListUrlState>) => {
    const next = { ...current, ...changes }
    const params = new URLSearchParams()
    const search = next.search.trim()
    if (next.preset) params.set('preset', next.preset)
    else if (search) params.set('search', search)
    if (next.sort) params.set('sort', `${next.sort.field}:${next.sort.direction}`)
    params.set('page', String(next.page))
    if (next.pageSize !== DEFAULT_PAGE_SIZE) params.set('pageSize', String(next.pageSize))
    if (next.columns && next.columns.length > 0) params.set('columns', next.columns.join(','))
    return `${basePath}/${urlKey}?${params.toString()}`
  }

  const editUrl = (changes: Partial<ListUrlState>) => buildUrl({ ...changes, preset: null })

  const presetHref = (key: string | null) =>
    buildUrl({ preset: key, search: '', sort: null, page: 1 })

  const sortTo = (field: string, direction: 'asc' | 'desc') =>
    startFiltering(() => router.push(editUrl({ sort: { field, direction }, page: 1 })))

  const handleSort = (column: string) => {
    sortTo(column, sortBy === column ? (sortOrder === 'asc' ? 'desc' : 'asc') : 'asc')
  }

  const applyQuery = (query: string) => {
    startFiltering(() => router.push(editUrl({ search: query, page: 1 })))
  }

  const appliedQuery = entriesQuery(appliedEntries)

  const isAppliedFilter = (token: FilterToken) =>
    entriesQuery(
      placeEntries(appliedEntries, [{ token, group: null }], null, filterFields, true),
    ) === appliedQuery

  const removal = filterRemoval && filterRemoval.search === appliedQuery ? filterRemoval : null

  const applyRemoval = (chosen: FilterRemoval) => {
    const builder = filterBuilder.current
    if (builder && builder.currentQuery() === chosen.search) builder.applyQuery(chosen.query)
  }

  const buildPaginationUrl = (newPage: number) => buildUrl({ page: newPage })

  const lastPage = Math.max(1, totalPages)
  const pastTheEnd = page > lastPage
  const lastPageUrl = pastTheEnd ? buildPaginationUrl(lastPage) : null
  React.useEffect(() => {
    if (lastPageUrl !== null) router.replace(lastPageUrl)
  }, [lastPageUrl, router])

  const confirmedColumns = chosenColumns.join(',')
  const [pendingColumns, setPendingColumns] = React.useState<{
    over: string
    columns: string[]
  } | null>(null)
  if (pendingColumns !== null && pendingColumns.over !== confirmedColumns) setPendingColumns(null)
  const pending = pendingColumns?.over === confirmedColumns ? pendingColumns.columns : null
  const pickedColumns = pending ?? chosenColumns

  const isDefaultSet = (names: string[]) =>
    defaultColumns !== undefined &&
    names.length === defaultColumns.length &&
    names.every((name) => defaultColumns.includes(name))

  const pickerOrder = (name: string) => availableColumns?.indexOf(name) ?? -1

  const withColumn = (column: string) => {
    const others = pickedColumns.filter((name) => name !== column)
    const before = others.findIndex((name) => pickerOrder(name) > pickerOrder(column))
    return before === -1
      ? [...others, column]
      : [...others.slice(0, before), column, ...others.slice(before)]
  }

  const refreshFromFirstPage = () => {
    if (page !== 1) keepThroughNextReset()
    router.refresh()
    router.push(buildPaginationUrl(1))
  }

  const toggleColumn = (column: string, shown: boolean) => {
    const next = shown ? withColumn(column) : pickedColumns.filter((name) => name !== column)
    if (next.length === 0) return
    const backToDefault = isDefaultSet(next)
    setPendingColumns({
      over: confirmedColumns,
      columns: backToDefault && defaultColumns ? defaultColumns : next,
    })
    storeColumns(listKey, backToDefault ? null : next)
    router.push(editUrl({ columns: backToDefault ? null : next }))
  }

  const resetColumns = () => {
    setPendingColumns(null)
    storeColumns(listKey, null)
    router.push(editUrl({ columns: null }))
  }

  const restoreStoredColumns = React.useEffectEvent(() => {
    if (columnsChosen || availableColumns === undefined) return
    const stored = readStoredColumns(listKey, availableColumns)
    if (stored.length === 0 || isDefaultSet(stored)) return
    router.replace(editUrl({ columns: stored }))
  })
  React.useEffect(() => restoreStoredColumns(), [listKey])

  const canResetColumns = pending ? !isDefaultSet(pending) : columnsChosen

  const pageSizeOptions = PAGE_SIZES.some((option) => option.value === pageSize)
    ? PAGE_SIZES
    : [...PAGE_SIZES, { value: pageSize, label: String(pageSize) }].sort(
        (a, b) => a.value - b.value,
      )
  const showPageSizes = pageSizeControl && total > PAGE_SIZES[0].value

  const sortOptions = displayColumns.filter((column) => sortableFields[column] === true)
  if (sortBy && !sortOptions.includes(sortBy)) sortOptions.push(sortBy)

  const handleBulkDelete = async () => {
    const ids = [...selection.selectedIds]
    const noun = ids.length === 1 ? itemName : itemPlural
    await runBulk(`Delete ${ids.length} ${noun}`, async () => {
      const result = await serverAction?.({ listKey, action: 'bulkDelete', ids })
      const { deleted, total } = parseBulkDeleteResult(result, ids.length)
      return deleteReport(deleted, total)
    })
  }

  const handleBulkAction = async (key: string) => {
    const ids = [...selection.selectedIds]
    const label = bulkActions.find((a) => a.key === key)?.label ?? 'Action'
    await runBulk(label, async () =>
      actionReport(
        await serverAction?.({ listKey, action: 'bulkAction', key, ids }),
        'bulkAction',
        label,
        { attempted: ids.length, fallback: { text: `${label} complete` } },
      ),
    )
  }

  const itemHref = (id: string) => `${basePath}/${urlKey}/${id}`

  const handleCopyLink = async (id: string) => {
    const url = new URL(itemHref(id), window.location.origin).toString()
    try {
      await navigator.clipboard.writeText(url)
      setBulkStatus({ text: 'Link copied' })
    } catch {
      setBulkStatus({ text: `Copy this link: ${url}` })
    }
  }

  const handleRowDelete = async (id: string, name: string) => {
    if (!serverAction) return
    let result: unknown
    try {
      result = await serverAction({ listKey, action: 'bulkDelete', ids: [id] })
    } catch {
      setBulkStatus(warning(`Delete “${name}”: ${OUTCOME_UNKNOWN}`), { handoff: true })
      router.refresh()
      return
    }
    const { deleted } = parseBulkDeleteResult(result, 1)
    const reason = deleted === 1 ? undefined : parseDeleteReason(result)
    setBulkStatus(
      deleted === 1
        ? { text: `“${name}” deleted` }
        : warning(
            reason
              ? `“${name}” not deleted: ${reason}`
              : `“${name}” not deleted. ${incompleteReason(0, 1)}`,
          ),
      { handoff: true },
    )
    if (deleted === 1 && selection.isSelected(id)) selection.toggle(id)
    if (deleted === 1 && items.length === 1 && page > 1) refreshFromFirstPage()
    else router.refresh()
  }

  const handleRowAction = async (id: string, key: string) => {
    if (!serverAction) return
    const label = rowActions.find((a) => a.key === key)?.label ?? 'Action'
    try {
      const result = await serverAction({ listKey, action: 'rowAction', key, id })
      setBulkStatus(
        actionReport(result, 'rowAction', label, {
          attempted: 1,
          fallback: warning(`${label}: this action was not run`),
          errorPrefix: `${label}: `,
        }),
        { handoff: true },
      )
    } catch {
      setBulkStatus(warning(`${label}: ${OUTCOME_UNKNOWN}`), { handoff: true })
    } finally {
      router.refresh()
    }
  }

  const rowActionsFor = (id: string): SerializedRowAction[] => {
    const keys = rowActionKeys[id]
    return keys ? rowActions.filter((action) => keys.includes(action.key)) : []
  }

  const rowName = (item: Record<string, unknown>, index: number) => {
    const label = labelColumn && labelColumn !== 'id' ? item[labelColumn] : undefined
    const hasLabel = typeof label === 'number' || (typeof label === 'string' && label.trim() !== '')
    return hasLabel ? String(label) : `row ${(page - 1) * pageSize + index + 1}`
  }

  const columnField = (column: string): SerializableFieldConfig => {
    if (fields?.[column]) return fields[column]
    const ref = relationshipRefs[column]
    return {
      type: fieldTypes[column],
      ...(ref ? { ref } : {}),
    }
  }

  const titleColumn =
    labelColumn && labelColumn !== 'id' && chosenColumns.includes(labelColumn)
      ? labelColumn
      : (chosenColumns.find((column) => !relationshipRefs[column]) ?? chosenColumns[0])

  const renderCell = (column: string, item: Record<string, unknown>) => {
    const field = columnField(column)
    const countLink = Object.hasOwn(countLinks, column) ? countLinks[column] : undefined
    const id = typeof item.id === 'string' || typeof item.id === 'number' ? String(item.id) : null
    const href =
      countLink && id !== null
        ? `${basePath}/${countLink.urlKey}?search=${encodeURIComponent(
            serializeFilterQuery({ terms: [recordIdFilterToken(countLink.field, id)] }),
          )}`
        : undefined
    const cellProps = {
      value: item[column] as CellValue,
      field,
      fieldName: column,
      basePath,
      ...(href ? { href } : {}),
    }
    const cell =
      column === avatarColumn && !field.ui?.cell && !isHiddenValue(item[column]) ? (
        <AvatarLabelCell {...cellProps} />
      ) : (
        <CellRenderer {...cellProps} />
      )
    const funnel =
      column === titleColumn
        ? null
        : valueFilterToken(filterFields.get(column), column, item[column])
    if (!funnel || isAppliedFilter(funnel.token)) return cell
    const sentence = describeToken(funnel.token, filterFields, (_, recordId) =>
      funnel.label === null ? undefined : { id: recordId, label: funnel.label },
    ).sentence
    return (
      <span
        data-slot="list-view-value-filter"
        className="group/value inline-flex items-center gap-1"
      >
        {cell}
        <button
          type="button"
          data-slot="list-view-value-filter-button"
          aria-label={`Filter to ${sentence}`}
          title={`Filter to ${sentence}`}
          onClick={() => filterBuilder.current?.addTokens([funnel.token])}
          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground opacity-0 transition-opacity hover:bg-muted hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover/value:opacity-100 max-md:opacity-100"
        >
          <Funnel className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </span>
    )
  }

  const headerFilter = (column: string) =>
    filterFields.has(column) ? (
      <button
        type="button"
        data-slot="list-view-header-filter"
        aria-label={`Filter by ${formatFieldName(column)}`}
        title={`Filter by ${formatFieldName(column)}`}
        onClick={() => filterBuilder.current?.startFilter(column)}
        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Funnel className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    ) : null

  return (
    <div ref={viewRoot} tabIndex={-1} className="space-y-4 outline-none">
      {presets.length > 0 && (
        <PresetTabs
          presets={presets}
          activePreset={activePreset}
          searching={(initialSearch ?? '').trim() !== ''}
          hrefFor={presetHref}
          label={`${formatFieldName(listKey)} views`}
        />
      )}
      <FilterBuilder
        ref={filterBuilder}
        suggestions={filterSuggestions}
        defaultValue={initialSearch ?? ''}
        onApply={applyQuery}
        listKey={listKey}
        serverAction={serverAction}
        recordLabels={recordLabels}
        label={`Filter ${formatFieldName(listKey).toLowerCase()}`}
        resultCount={total}
      />

      <div data-slot="list-view-toolbar" className="flex flex-wrap items-center justify-end gap-2">
        {sortOptions.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-slot="list-view-sort"
                aria-label={
                  sortBy
                    ? `Sort: ${formatFieldName(sortBy)}, ${sortOrder === 'asc' ? 'ascending' : 'descending'}`
                    : 'Sort'
                }
              >
                <ArrowUpDown aria-hidden="true" />
                <span>
                  {sortBy
                    ? `Sort: ${formatFieldName(sortBy)} ${sortOrder === 'asc' ? '↑' : '↓'}`
                    : 'Sort'}
                </span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>Sort by</DropdownMenuLabel>
              <DropdownMenuRadioGroup
                value={sortBy ?? ''}
                onValueChange={(field) => {
                  if (field !== sortBy) sortTo(field, sortBy ? sortOrder : 'asc')
                }}
              >
                {sortOptions.map((column) => (
                  <DropdownMenuRadioItem key={column} value={column}>
                    {formatFieldName(column)}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
              <DropdownMenuSeparator />
              <DropdownMenuRadioGroup
                value={sortBy ? sortOrder : ''}
                onValueChange={(direction) => {
                  if (
                    sortBy &&
                    direction !== sortOrder &&
                    (direction === 'asc' || direction === 'desc')
                  )
                    sortTo(sortBy, direction)
                }}
              >
                <DropdownMenuRadioItem value="asc" disabled={!sortBy}>
                  Ascending
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="desc" disabled={!sortBy}>
                  Descending
                </DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        {availableColumns && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="outline" size="sm" data-slot="list-view-columns">
                <Columns3 aria-hidden="true" />
                <span>Columns</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>Show columns</DropdownMenuLabel>
              {availableColumns.map((column) => {
                const filtered = autoColumns.includes(column)
                const shown = filtered || pickedColumns.includes(column)
                return (
                  <DropdownMenuCheckboxItem
                    key={column}
                    checked={shown}
                    disabled={filtered || (shown && pickedColumns.length === 1)}
                    onSelect={(event) => event.preventDefault()}
                    onCheckedChange={(checked) => toggleColumn(column, checked === true)}
                  >
                    {formatFieldName(column)}
                  </DropdownMenuCheckboxItem>
                )
              })}
              {canResetColumns && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={resetColumns}>Reset columns</DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        <SegmentedControl
          label="Row density"
          slot="list-view-density"
          options={DENSITIES}
          value={density}
          onChange={storeDensity}
        />
      </div>

      {bulkStatus && (
        <div
          data-slot="selection-status"
          data-tone={bulkStatus.tone}
          role="status"
          className="flex items-start justify-between gap-3 rounded-lg border bg-muted/50 px-4 py-2 text-sm text-foreground data-[tone=warning]:border-warning data-[tone=warning]:bg-warning/15"
        >
          <span className="flex items-start gap-2">
            {bulkStatus.tone === 'warning' && (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            {bulkStatus.text}
          </span>
          <button
            type="button"
            data-slot="selection-status-dismiss"
            aria-label="Dismiss"
            className="-my-0.5 rounded px-1 text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            onClick={clearStatus}
          >
            <span aria-hidden="true">✕</span>
          </button>
        </div>
      )}

      {selectionEnabled && (
        <RowSelectionBar
          count={selection.selectedCount}
          onClear={selection.clear}
          onDelete={canBulkDelete ? handleBulkDelete : undefined}
          itemName={itemName}
          itemPlural={itemPlural}
          busy={bulkRunning}
          actions={
            canRunBulkActions ? (
              <BulkActions
                actions={bulkActions}
                onRun={handleBulkAction}
                count={selection.selectedCount}
                itemName={itemName}
                itemPlural={itemPlural}
                disabled={bulkRunning}
              />
            ) : undefined
          }
        />
      )}

      <div
        data-slot="list-view-table"
        data-density={density}
        aria-busy={isFiltering || undefined}
        className="rounded-lg border transition-opacity aria-busy:opacity-60 md:overflow-hidden max-md:border-0 max-md:*:overflow-visible"
      >
        <Table role="table" className="max-md:block">
          <TableHeader
            role="rowgroup"
            className={selectionEnabled ? 'max-md:block' : 'max-md:sr-only'}
          >
            <TableRow
              role="row"
              className="max-md:flex max-md:border-0 max-md:hover:bg-transparent"
            >
              {selectionEnabled && (
                <TableHead
                  role="columnheader"
                  data-slot="selection-header"
                  className={cn('w-10', compact && 'h-9', 'max-md:h-auto max-md:px-3 max-md:pb-2')}
                >
                  <SelectionCheckbox
                    aria-label="Select all rows on this page"
                    checked={getPageCheckboxState(selection.selectedIds, pageIds)}
                    onCheckedChange={handleTogglePage}
                    disabled={pageIds.length === 0}
                  />
                </TableHead>
              )}
              {displayColumns.map((column) => {
                const field = columnField(column)
                const numeric = isCountAlignedColumn(field)
                const sortable = sortableFields[column] === true
                const filter = headerFilter(column)
                const sortButton = (
                  <TableSortButton
                    numeric={numeric}
                    direction={sortBy === column ? sortOrder : undefined}
                    onClick={() => handleSort(column)}
                    className={cn(compact && 'min-h-9')}
                  >
                    {formatFieldName(column)}
                  </TableSortButton>
                )
                return (
                  <TableHead
                    key={column}
                    role="columnheader"
                    className={cn(
                      sortable && 'p-0',
                      compact && 'h-9',
                      'max-md:sr-only max-md:focus-within:not-sr-only',
                    )}
                    aria-sort={
                      sortable && sortBy === column
                        ? sortOrder === 'asc'
                          ? 'ascending'
                          : 'descending'
                        : undefined
                    }
                  >
                    {sortable && filter ? (
                      <div className="flex items-center pr-2">
                        {sortButton}
                        {filter}
                      </div>
                    ) : sortable ? (
                      sortButton
                    ) : (
                      <div
                        className={cn(
                          'flex items-center space-x-1',
                          numeric && 'justify-end text-right',
                        )}
                      >
                        <span>{formatFieldName(column)}</span>
                        {filter}
                      </div>
                    )}
                  </TableHead>
                )
              })}
              <TableHead
                role="columnheader"
                className={cn(
                  'text-right',
                  WIDE_STICKY_ACTIONS_CELL,
                  compact && 'h-9',
                  'max-md:sr-only max-md:focus-within:not-sr-only',
                )}
              >
                Actions
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody role="rowgroup" className="max-md:block max-md:space-y-2 max-md:p-px">
            {items.length === 0 ? (
              <TableRow
                role="row"
                className="max-md:block max-md:rounded-lg max-md:ring-1 max-md:ring-border"
              >
                <TableCell
                  role="cell"
                  data-slot="list-view-empty"
                  colSpan={displayColumns.length + 1 + (selectionEnabled ? 1 : 0)}
                  className="p-0 max-md:block"
                >
                  {pastTheEnd ? (
                    <p role="status" className="p-6 text-center text-sm text-muted-foreground">
                      Going to the last page…
                    </p>
                  ) : initialSearch ? (
                    <EmptyState
                      className="border-0"
                      icon={<SearchX className="h-6 w-6" />}
                      title="No matches found"
                      description={
                        activePresetLabel === undefined
                          ? appliedEntries.some((entry) => entry.token.field !== null)
                            ? 'Nothing matched these filters. Try changing or removing one.'
                            : `Nothing matched “${initialSearch}”. Try a different search term.`
                          : `No rows in “${activePresetLabel}”.`
                      }
                      actions={
                        <>
                          {removal && (
                            <Button
                              size="sm"
                              data-slot="list-view-empty-remove"
                              onClick={() => applyRemoval(removal)}
                            >
                              {`Remove “${removal.sentence}” to see ${removal.rows} ${removal.rows === 1 ? 'row' : 'rows'}`}
                            </Button>
                          )}
                          <Button variant="outline" size="sm" onClick={() => applyQuery('')}>
                            {activePresetLabel === undefined ? 'Clear filters' : 'Show all'}
                          </Button>
                        </>
                      }
                    />
                  ) : (
                    <EmptyState
                      className="border-0"
                      icon={<Inbox className="h-6 w-6" />}
                      title="No items yet"
                      description={
                        canCreate
                          ? 'Create your first record to see it listed here.'
                          : 'Records will be listed here.'
                      }
                      actions={
                        canCreate ? (
                          <Button asChild size="sm">
                            <Link href={`${basePath}/${urlKey}/create`}>
                              <Plus aria-hidden="true" />
                              Create
                            </Link>
                          </Button>
                        ) : undefined
                      }
                    />
                  )}
                </TableCell>
              </TableRow>
            ) : (
              items.map((item, index) => {
                const rowId = String(item.id)
                return (
                  <TableRow
                    key={rowId}
                    role="row"
                    data-state={selection.isSelected(rowId) ? 'selected' : undefined}
                    className={cn(CARD_ROW, selectionEnabled && 'max-md:pl-11')}
                  >
                    {selectionEnabled && (
                      <TableCell
                        role="cell"
                        data-slot="selection-cell"
                        className={cn(
                          'w-10',
                          compact && 'py-1.5',
                          CARD_PINNED_CELL,
                          'max-md:left-3',
                        )}
                      >
                        <SelectionCheckbox
                          aria-label={`Select ${rowName(item, index)}`}
                          checked={selection.isSelected(rowId)}
                          onCheckedChange={() => handleToggle(rowId)}
                        />
                      </TableCell>
                    )}
                    {displayColumns.map((column) => (
                      <TableCell
                        key={column}
                        role="cell"
                        data-label={formatFieldName(column)}
                        className={cn(
                          isCountAlignedColumn(columnField(column)) && 'text-right',
                          compact && 'py-1.5',
                          CARD_CELL,
                          column === titleColumn && cn(CARD_TITLE_CELL, 'md:min-w-56'),
                        )}
                      >
                        {column !== titleColumn ? (
                          renderCell(column, item)
                        ) : rendersAnchorFreeCell(columnField(column)) ? (
                          <Link
                            href={itemHref(rowId)}
                            data-slot="row-title-link"
                            className="font-medium text-foreground hover:underline focus-visible:underline"
                          >
                            {renderCell(column, item)}
                          </Link>
                        ) : (
                          <span className="inline-flex items-center gap-2">
                            {renderCell(column, item)}
                            <Link
                              href={itemHref(rowId)}
                              data-slot="row-title-link"
                              aria-label={`Open ${rowName(item, index)}`}
                              className="text-xs font-medium text-muted-foreground hover:underline focus-visible:underline"
                            >
                              Open
                            </Link>
                          </span>
                        )}
                      </TableCell>
                    ))}
                    <TableCell
                      role="cell"
                      className={cn(
                        'text-right',
                        WIDE_STICKY_ACTIONS_CELL,
                        compact && 'py-1.5',
                        CARD_PINNED_CELL,
                        'max-md:right-3',
                      )}
                    >
                      <RowActions
                        rowLabel={rowName(item, index)}
                        href={itemHref(rowId)}
                        actions={rowActionsFor(rowId)}
                        onRun={serverAction ? (key) => handleRowAction(rowId, key) : undefined}
                        onCopyLink={() => handleCopyLink(rowId)}
                        onDelete={
                          canBulkDelete
                            ? () => handleRowDelete(rowId, rowName(item, index))
                            : undefined
                        }
                        onStillRunning={() =>
                          setBulkStatus({
                            text: `Another action on “${rowName(item, index)}” is still running`,
                          })
                        }
                        itemName={itemName}
                        className="max-md:-m-1.5 max-md:h-11 max-md:w-11"
                      />
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      {total > 0 && !pastTheEnd && (
        <div
          data-slot="list-view-pagination"
          className="flex flex-wrap items-center justify-between gap-2"
        >
          {totalPages > 1 ? (
            <p className="text-sm tabular-nums text-muted-foreground">
              Showing {(page - 1) * pageSize + 1} to {Math.min(page * pageSize, total)} of {total}{' '}
              results
            </p>
          ) : (
            <span />
          )}
          <div className="flex flex-wrap items-center gap-2">
            {showPageSizes && (
              <SegmentedControl
                label="Rows per page"
                slot="list-view-page-size"
                options={pageSizeOptions}
                value={pageSize}
                onChange={(size) =>
                  startFiltering(() => router.push(editUrl({ page: 1, pageSize: size })))
                }
                className="min-w-10 tabular-nums"
              />
            )}
            {totalPages > 1 && (
              <>
                <Button
                  variant="outline"
                  onClick={() => startFiltering(() => router.push(buildPaginationUrl(page - 1)))}
                  disabled={!hasPrevPage}
                >
                  Previous
                </Button>
                <span className="text-sm text-muted-foreground">
                  Page {page} of {totalPages}
                </span>
                <Button
                  variant="outline"
                  onClick={() => startFiltering(() => router.push(buildPaginationUrl(page + 1)))}
                  disabled={!hasNextPage}
                >
                  Next
                </Button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
