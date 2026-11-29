'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation.js'
import { cn, formatFieldName, formatListName, isNumericField } from '../lib/utils.js'
import { STICKY_ACTIONS_CELL, VISIBLE_TABLE_MESSAGE } from '../lib/tableClasses.js'
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '../primitives/table.js'
import { Card } from '../primitives/card.js'
import { Button } from '../primitives/button.js'
import { ConfirmDialog } from './ConfirmDialog.js'
import { CellRenderer, rendersAnchorFreeCell } from './cells/CellRenderer.js'
import { RelationshipTableCell } from './RelationshipTableCell.js'
import { RelationshipCreateDrawer } from './RelationshipCreateDrawer.js'
import { RelationshipLinkControl } from './RelationshipLinkControl.js'
import { readLinkOutcome } from '../lib/applyEdgeWrites.js'
import type { LinkEdgeData } from './RelationshipTable.js'
import type { SerializableFieldConfig } from '../lib/serializeFieldConfig.js'
import type { ServerActionInput } from '../server/types.js'

/**
 * Which removal control a Relationship-table row shows (ADR-0018, issue #739):
 * - `'disconnect'` — a ✕ that unlinks the related row (non-destructive).
 * - `'delete'` — a ✕ that deletes the related row after a confirmation.
 * - `null` — no control (removeAction `'none'`, a required-FK relationship, or
 *   the session lacks the related list's update/delete access).
 */
export type RemoveMode = 'disconnect' | 'delete' | null

export interface RelationshipTableClientProps {
  /** Section heading (the relationship field name, title-cased). */
  title: string
  /** URL key of the related list, for row-click navigation. */
  relatedUrlKey: string
  /** Admin base path (e.g. `/admin`). */
  basePath: string
  /** Column field names, in order. */
  columns: string[]
  /** Serialised field config per column, driving Cell resolution. */
  fields: Record<string, SerializableFieldConfig>
  /**
   * Serialised, access-filtered related rows (relationship values pre-resolved),
   * BOUNDED by the section's `take` (issue #752) — at most `take` rows.
   */
  rows: Array<Record<string, unknown>>
  /**
   * The number of rows rendered (N in "showing N of M") — the bounded row count,
   * always shown in the footer.
   */
  count: number
  /**
   * The full access-scoped total of related rows (M in "showing N of M", issue
   * #752). Defaults to `count` when absent, so the footer still shows the row
   * count. Always ≥ `count`; 0 for a denied related list (never a leaked total).
   */
  total?: number
  /** The related list can filter by the back-reference's record id, so the footer may link to the full list. */
  canViewAll?: boolean
  /**
   * The read withheld this relation, so nothing here is known about it: not
   * that it is empty, and not how many rows it has.
   */
  unavailable?: boolean
  /** Columns summed in the footer (explicit opt-in only). */
  sumColumns: string[]
  /** Per-column footer sum, rendered through that column's Cell. */
  sums: Record<string, number>
  /** The removal control to render per row (issue #739); `null` renders none. */
  removeMode: RemoveMode
  /** The related list key — the target of the disconnect/delete server action. */
  relatedListKey: string
  /** The back-reference field on the related list (present when disconnectable). */
  backReferenceField?: string
  /** The parent record id — the link the pre-linked create drawer presets. */
  parentId: string
  /** The list being edited (used for accessible labelling). */
  parentListKey: string
  /** The to-many field on the parent list this section renders (#1329). */
  fieldName?: string
  /**
   * The add-an-edge control's data, present only when the session may write
   * this section's edges on the list that holds them. Absent hides the control
   * entirely.
   */
  linkEdge?: LinkEdgeData
  /** The far endpoint's list title when rows are junction edges; the delete dialog says that record is kept. */
  junctionTargetTitle?: string
  /** Server action that runs removals through the secured context. */
  serverAction: (input: ServerActionInput) => Promise<unknown>
  /**
   * Whether the pre-linked create drawer's "+ Add" is offered (issue #738):
   * `true` only when the session may create on the related list AND a
   * back-reference exists to preset the link (gated server-side). `false` hides
   * the control entirely.
   */
  canCreate?: boolean
  /**
   * Serialised field configs for the create drawer's form (the related list's
   * fields with the back-reference removed — it is preset + hidden). Required
   * when `canCreate` is `true`.
   */
  createFields?: Record<string, SerializableFieldConfig>
  /** Relationship options for the create form's own relationship fields, if any. */
  createRelationshipData?: Record<string, Array<{ id: string; label: string }>>
  /** Display name of the related list, used for the "+ Add" button + drawer heading. */
  relatedListTitle?: string
  /** Where {@link rows} start in the access-scoped total, and the links to the pages around them. */
  pagination?: RelationshipTablePagination
  /** The related list's label field, when it is one of {@link columns}: it names each row and carries its link. */
  labelColumn?: string
  /**
   * Columns whose cells are inline-editable for this session (issue #737),
   * decided server-side from the related list's operation- and field-level
   * update access. A column absent here renders a read-only Cell (and its row
   * click still navigates); a listed column renders an editable cell that
   * commits a single-field update through the secured context. Defaults to none
   * (fully read-only), preserving the #734 behaviour.
   */
  editableColumns?: string[]
  /**
   * Each row's own write answers, keyed by row id, resolved server-side against
   * the stored rows. A row listed here is editable only in the columns it names
   * and shows the removal control only when `removable`; a row absent from it
   * is read-only. Without this prop the table-wide {@link editableColumns} and
   * {@link removeMode} apply to every row.
   */
  rowAccess?: Record<string, RowAccess>
}

export interface RowAccess {
  editableColumns: string[]
  removable: boolean
}

export interface RelationshipTablePagination {
  offset: number
  previousHref?: string
  nextHref?: string
  /** Present when the page asked for is past the end: the table moves there. */
  lastPageHref?: string
}

/**
 * The footer's "showing N of M" label (issue #752). When `total` is omitted it
 * falls back to `count`, so the row count is always shown (e.g. "Showing 3 of 3 rows").
 */
export function formatCountLabel(
  count: number,
  total: number | undefined,
  pagination?: RelationshipTablePagination,
): string {
  const m = total ?? count
  const rows = m === 1 ? 'row' : 'rows'
  if (pagination && count > 0 && (pagination.offset > 0 || m > count)) {
    return `Showing ${pagination.offset + 1}–${pagination.offset + count} of ${m} ${rows}`
  }
  return `Showing ${count} of ${m} ${rows}`
}

function PageLinks({
  title,
  pagination,
  onNavigate,
}: {
  title: string
  pagination: RelationshipTablePagination
  onNavigate: (href: string) => void
}) {
  const links = [
    { href: pagination.previousHref, label: 'Previous', name: `Previous page of ${title}` },
    { href: pagination.nextHref, label: 'Next', name: `Next page of ${title}` },
  ]
  return (
    <span data-slot="relationship-table-pages">
      {links.map(({ href, label, name }) =>
        href === undefined ? null : (
          <React.Fragment key={label}>
            {' · '}
            <a
              href={href}
              aria-label={name}
              className="underline"
              onClick={(event) => followLink(event, href, onNavigate)}
            >
              {label}
            </a>
          </React.Fragment>
        ),
      )}
    </span>
  )
}

/** Read the `{ removed, error? }` outcome a row-removal server action returns. */
function readRemoveOutcome(result: unknown): { ok: boolean; error?: string } {
  if (typeof result === 'object' && result !== null && 'removed' in result) {
    const record = result as { removed?: unknown; error?: unknown }
    return {
      ok: record.removed === true,
      error: typeof record.error === 'string' ? record.error : undefined,
    }
  }
  // An unrecognised shape is treated as a failure so the row is never silently lost.
  return { ok: false }
}

const UNDO_WINDOW_MS = 8000

type UnlinkNotice =
  | { kind: 'unlinked'; rowId: string; label: string }
  | { kind: 'undoFailed'; label: string; error: string }

function readLabel(value: unknown): string | undefined {
  if (typeof value === 'number') return String(value)
  if (typeof value === 'string') return value.trim() === '' ? undefined : value
  if (typeof value === 'object' && value !== null && 'label' in value) {
    return readLabel(value.label)
  }
  return undefined
}

function followLink(
  event: React.MouseEvent<HTMLAnchorElement>,
  href: string,
  onNavigate: (href: string) => void,
) {
  event.stopPropagation()
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return
  event.preventDefault()
  onNavigate(href)
}

function ViewAllLink({ href, onNavigate }: { href: string; onNavigate: (href: string) => void }) {
  return (
    <>
      {' · '}
      <a
        href={href}
        data-slot="relationship-table-view-all"
        className="underline"
        onClick={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return
          event.preventDefault()
          onNavigate(href)
        }}
      >
        View all
      </a>
    </>
  )
}

/**
 * Relationship table (issue #734) with row removal (issue #739) and inline cell
 * edit (issue #737), client half. Renders related rows as a table whose cells
 * come from the cell registry (`CellRenderer`), so badges/formatting match the
 * related list's own page. Rows navigate to the related record on click, except
 * on an editable cell, which edits in place.
 *
 * Inline cell edit (ADR-0018): columns listed in `editableColumns` render an
 * editable cell ({@link RelationshipTableCell}) that commits a single-field
 * update on the RELATED row through the secured context (subject to that list's
 * access + hooks, never the parent's), optimistically with revert-on-failure.
 * Every other column stays read-only.
 *
 * Row removal (ADR-0018): when `removeMode` is set, each row gains a trailing ✕.
 * `'disconnect'` unlinks the row (an update on the related list, nulling the
 * back-reference); `'delete'` confirms then deletes it. Both run through the
 * secured context, so a denial is a Silent failure — the row stays with a
 * visible reason. A success refreshes the table (`router.refresh`).
 *
 * Named Slots (the reviewed extension seams for the follow-up tickets):
 * - `relationship-table` — the section container.
 * - `relationship-table-toolbar` — header actions region; the pre-linked create
 *   drawer's "+ Add" (#738) and the edge control's "Link" (#1329) mount here.
 * - `relationship-table-link` — the add-an-edge control (#1329), present only
 *   for a section that is an edge across an explicit junction list.
 * - `relationship-table-row` — a related row; the removal ✕ (#739) is its
 *   trailing affordance.
 * - `relationship-table-remove` — the row-removal control (#739).
 * - `relationship-table-cell` — a rendered cell; inline cell edit (#737) wraps
 *   the Cell here.
 * - `relationship-table-footer` — the totals footer (count + configured sums).
 */
export function RelationshipTableClient({
  title,
  relatedUrlKey,
  basePath,
  columns,
  fields,
  rows,
  count,
  total,
  canViewAll = false,
  unavailable = false,
  sumColumns,
  sums,
  removeMode,
  relatedListKey,
  backReferenceField,
  parentId,
  parentListKey,
  fieldName,
  linkEdge,
  junctionTargetTitle,
  serverAction,
  canCreate = false,
  createFields,
  createRelationshipData,
  relatedListTitle,
  labelColumn,
  pagination,
  editableColumns,
  rowAccess,
}: RelationshipTableClientProps) {
  const router = useRouter()
  const sumColumnSet = React.useMemo(() => new Set(sumColumns), [sumColumns])

  // Rows optimistically hidden after a successful removal (until the refresh
  // re-fetch settles), per-row failure reasons, the in-flight row, and the row
  // awaiting a delete confirmation.
  const [removedIds, setRemovedIds] = React.useState<Set<string>>(() => new Set())
  const [errors, setErrors] = React.useState<Record<string, string>>({})
  const [pendingId, setPendingId] = React.useState<string | null>(null)
  const [confirmId, setConfirmId] = React.useState<string | null>(null)
  const [notice, setNotice] = React.useState<UnlinkNotice | null>(null)

  React.useEffect(() => {
    if (notice?.kind !== 'unlinked') return
    const timer = setTimeout(() => setNotice(null), UNDO_WINDOW_MS)
    return () => clearTimeout(timer)
  }, [notice])

  // Rows optimistically shown after a successful pre-linked create (#1376),
  // before `rows` (the server-confirmed prop) has caught up with them. Once a
  // real row with the same id arrives, it takes over and the optimistic one
  // is dropped rather than shown twice.
  const [createdRows, setCreatedRows] = React.useState<Array<Record<string, unknown>>>([])
  const realRowIds = React.useMemo(() => new Set(rows.map((row) => String(row.id))), [rows])
  const pendingCreatedRows = createdRows.filter((row) => !realRowIds.has(String(row.id)))

  const columnFieldType = (column: string): string | undefined => fields[column]?.type
  const countLabel = unavailable ? '' : formatCountLabel(count, total, pagination)
  const lastPageHref = pagination?.lastPageHref
  React.useEffect(() => {
    if (lastPageHref !== undefined) router.replace(lastPageHref, { scroll: false })
  }, [lastPageHref, router])
  const stayOnItem = (href: string) => router.push(href, { scroll: false })
  const isPartial = !unavailable && total !== undefined && total > count
  const viewAllHref =
    isPartial && canViewAll && backReferenceField
      ? `${basePath}/${relatedUrlKey}?search=${encodeURIComponent(`${backReferenceField}:#${parentId}`)}`
      : null
  const showRemove = removeMode !== null
  const removeVerb = removeMode === 'delete' && !junctionTargetTitle ? 'Delete' : 'Unlink'
  const titleColumn =
    labelColumn && columns.includes(labelColumn)
      ? labelColumn
      : (columns.find((column) => fields[column]?.type !== 'relationship') ?? columns[0])
  const itemHref = (rowId: string) => `${basePath}/${relatedUrlKey}/${rowId}`
  const totalColumns = columns.length + (showRemove ? 1 : 0)

  const performRemove = async (rowId: string) => {
    setPendingId(rowId)
    setErrors((prev) => {
      const next = { ...prev }
      delete next[rowId]
      return next
    })

    try {
      let input: ServerActionInput
      if (removeMode === 'delete') {
        input = { listKey: relatedListKey, action: 'removeRelated', mode: 'delete', id: rowId }
      } else if (removeMode === 'disconnect' && backReferenceField) {
        input = {
          listKey: relatedListKey,
          action: 'removeRelated',
          mode: 'disconnect',
          id: rowId,
          field: backReferenceField,
          parentId,
        }
      } else {
        return
      }

      const outcome = readRemoveOutcome(await serverAction(input))
      if (outcome.ok) {
        setRemovedIds((prev) => new Set(prev).add(rowId))
        setNotice(
          removeMode === 'disconnect'
            ? { kind: 'unlinked', rowId, label: rowLabelOf(rowId) }
            : null,
        )
        router.refresh()
      } else {
        // Silent failure: leave the row and show why (never leak "denied vs
        // does not exist" — the reason is the generic access message).
        setErrors((prev) => ({
          ...prev,
          [rowId]: outcome.error ?? 'Access denied or removal failed',
        }))
      }
    } catch {
      setErrors((prev) => ({ ...prev, [rowId]: 'Removal failed' }))
    } finally {
      setPendingId(null)
      setConfirmId(null)
    }
  }

  const undoUnlink = async (rowId: string, label: string) => {
    if (!backReferenceField) return
    setNotice(null)
    const fail = (error: string) => setNotice({ kind: 'undoFailed', label, error })
    try {
      const outcome = readLinkOutcome(
        await serverAction({
          listKey: relatedListKey,
          action: 'linkRelated',
          id: rowId,
          field: backReferenceField,
          parentId,
        }),
      )
      if (!outcome.ok) {
        fail(outcome.error ?? 'Access denied or link failed')
        return
      }
      setRemovedIds((prev) => {
        const next = new Set(prev)
        next.delete(rowId)
        return next
      })
      router.refresh()
    } catch {
      fail('Link failed')
    }
  }

  const onRemoveClick = (rowId: string) => {
    if (removeMode === 'delete') {
      setConfirmId(rowId)
    } else {
      void performRemove(rowId)
    }
  }

  const allRows = [...rows, ...pendingCreatedRows]
  function rowLabelOf(rowId: string): string {
    const index = allRows.findIndex((row) => String(row.id) === rowId)
    const label = labelColumn ? readLabel(allRows[index]?.[labelColumn]) : undefined
    return label === undefined ? `row ${index + 1}` : `“${label}”`
  }
  const visibleRows = allRows.filter((row) => !removedIds.has(String(row.id)))
  const confirmLabel = confirmId === null ? '' : rowLabelOf(confirmId)

  return (
    <Card data-slot="relationship-table" className="overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-border p-4 max-md:flex-wrap">
        <h2 className="font-heading text-lg font-semibold">{title}</h2>
        <div
          data-slot="relationship-table-toolbar"
          className="flex items-center gap-2 max-md:flex-wrap"
        >
          {linkEdge && fieldName && (
            <RelationshipLinkControl
              parentListKey={parentListKey}
              fieldName={fieldName}
              parentId={parentId}
              edge={
                linkEdge.mode === 'junction'
                  ? {
                      mode: 'junction',
                      junctionListKey: linkEdge.junctionListKey,
                      targetField: linkEdge.targetField,
                    }
                  : {
                      mode: 'foreignKey',
                      relatedListKey: linkEdge.relatedListKey,
                      backReferenceField: linkEdge.backReferenceField,
                    }
              }
              targetListTitle={formatListName(linkEdge.targetListKey)}
              serverAction={serverAction}
            />
          )}
          {canCreate && createFields && (
            <RelationshipCreateDrawer
              relatedListKey={relatedListKey}
              title={relatedListTitle ?? title}
              fields={createFields}
              relationshipData={createRelationshipData}
              backReferenceField={backReferenceField}
              parentId={parentId}
              basePath={basePath}
              serverAction={serverAction}
              onRowCreated={(row) => setCreatedRows((prev) => [...prev, row])}
            />
          )}
        </div>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            {columns.map((column) => {
              const numeric = isNumericField(columnFieldType(column))
              return (
                <TableHead key={column} className={cn(numeric && 'text-right')}>
                  {formatFieldName(column)}
                </TableHead>
              )
            })}
            {showRemove && (
              <TableHead
                className={cn('w-0 text-right max-md:before:bg-card', STICKY_ACTIONS_CELL)}
              >
                <span className="sr-only">Actions</span>
              </TableHead>
            )}
          </TableRow>
        </TableHeader>

        <TableBody>
          {visibleRows.length === 0 ? (
            <TableRow>
              <TableCell
                data-slot="relationship-table-empty"
                colSpan={Math.max(totalColumns, 1)}
                className="py-8 text-center text-sm text-muted-foreground"
              >
                <div className={VISIBLE_TABLE_MESSAGE}>
                  {unavailable
                    ? `${title} can't be shown here.`
                    : `No related ${title.toLowerCase()} yet.`}
                </div>
              </TableCell>
            </TableRow>
          ) : (
            visibleRows.map((row) => {
              const rowId = String(row.id)
              const rowEditable = new Set(
                rowAccess ? (rowAccess[rowId]?.editableColumns ?? []) : editableColumns,
              )
              const error = errors[rowId]
              return (
                <TableRow
                  key={rowId}
                  data-slot="relationship-table-row"
                  className="cursor-pointer"
                  onClick={() => router.push(itemHref(rowId))}
                >
                  {columns.map((column) => {
                    const numeric = isNumericField(columnFieldType(column))
                    const cell = (
                      <RelationshipTableCell
                        rowId={rowId}
                        column={column}
                        value={row[column]}
                        field={fields[column] ?? { type: 'text' }}
                        basePath={basePath}
                        numeric={numeric}
                        editable={rowEditable.has(column)}
                        relatedListKey={relatedListKey}
                        serverAction={serverAction}
                      />
                    )
                    const wrapsLink =
                      !rowEditable.has(column) &&
                      rendersAnchorFreeCell(fields[column] ?? { type: 'text' })
                    return (
                      <TableCell
                        key={column}
                        data-slot="relationship-table-cell"
                        className={cn(numeric && 'text-right')}
                      >
                        {column !== titleColumn ? (
                          cell
                        ) : wrapsLink ? (
                          <a
                            href={itemHref(rowId)}
                            data-slot="relationship-table-row-link"
                            className="font-medium text-foreground hover:underline focus-visible:underline"
                            onClick={(event) => followLink(event, itemHref(rowId), router.push)}
                          >
                            {cell}
                          </a>
                        ) : (
                          <span className="inline-flex items-center gap-2">
                            {cell}
                            <a
                              href={itemHref(rowId)}
                              data-slot="relationship-table-row-link"
                              aria-label={`Open ${rowLabelOf(rowId).replace(/^“|”$/g, '')}`}
                              className="text-xs font-medium text-muted-foreground hover:underline focus-visible:underline"
                              onClick={(event) => followLink(event, itemHref(rowId), router.push)}
                            >
                              Open
                            </a>
                          </span>
                        )}
                      </TableCell>
                    )
                  })}
                  {showRemove && (
                    <TableCell
                      className={cn(
                        'text-right align-top max-md:before:bg-card',
                        STICKY_ACTIONS_CELL,
                      )}
                    >
                      {(rowAccess ? (rowAccess[rowId]?.removable ?? false) : true) && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          data-slot="relationship-table-remove"
                          aria-label={`${removeVerb} ${rowLabelOf(rowId)}`}
                          disabled={pendingId === rowId}
                          onClick={(event) => {
                            // Don't let the removal click also navigate the row.
                            event.stopPropagation()
                            onRemoveClick(rowId)
                          }}
                        >
                          <span aria-hidden="true">✕</span>
                        </Button>
                      )}
                      {error && (
                        <p
                          role="alert"
                          data-slot="relationship-table-remove-error"
                          className="mt-1 text-xs text-destructive"
                        >
                          {error}
                        </p>
                      )}
                    </TableCell>
                  )}
                </TableRow>
              )
            })
          )}
        </TableBody>

        <TableFooter>
          <TableRow data-slot="relationship-table-footer">
            {columns.length === 0 ? (
              // No columns (related list curates to nothing but the back-reference):
              // still always show the row count, mirroring the empty-body colSpan.
              <TableCell
                colSpan={Math.max(totalColumns, 1)}
                className="text-sm text-muted-foreground"
              >
                <span>{countLabel}</span>
                {pagination && !unavailable && (
                  <PageLinks title={title} pagination={pagination} onNavigate={stayOnItem} />
                )}
                {viewAllHref && <ViewAllLink href={viewAllHref} onNavigate={router.push} />}
              </TableCell>
            ) : (
              <>
                {columns.map((column, index) => {
                  const numeric = isNumericField(columnFieldType(column))
                  const isSummed = sumColumnSet.has(column)
                  return (
                    <TableCell key={column} className={cn(numeric && 'text-right')}>
                      {index === 0 && (
                        <span className="text-sm text-muted-foreground">
                          <span>{countLabel}</span>
                          {pagination && !unavailable && (
                            <PageLinks
                              title={title}
                              pagination={pagination}
                              onNavigate={stayOnItem}
                            />
                          )}
                          {viewAllHref && (
                            <ViewAllLink href={viewAllHref} onNavigate={router.push} />
                          )}
                        </span>
                      )}
                      {isSummed && !unavailable && (
                        <span className={cn('font-medium', index === 0 && 'ml-2')}>
                          <CellRenderer
                            value={sums[column]}
                            field={fields[column] ?? { type: 'text' }}
                            fieldName={column}
                            basePath={basePath}
                          />
                          {isPartial && (
                            <span className="ml-1 text-xs font-normal text-muted-foreground">
                              (visible rows)
                            </span>
                          )}
                        </span>
                      )}
                    </TableCell>
                  )
                })}
                {showRemove && <TableCell className="w-0" />}
              </>
            )}
          </TableRow>
        </TableFooter>
      </Table>

      {notice && (
        <div
          role="status"
          data-slot="relationship-table-notice"
          className="flex items-center gap-3 border-t border-border px-4 py-2 text-sm"
        >
          {notice.kind === 'unlinked' ? (
            <>
              <span>Unlinked {notice.label}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void undoUnlink(notice.rowId, notice.label)}
              >
                Undo
              </Button>
            </>
          ) : (
            <span className="text-destructive">
              Couldn’t link {notice.label} back: {notice.error}
            </span>
          )}
        </div>
      )}

      <ConfirmDialog
        isOpen={confirmId !== null}
        title={
          junctionTargetTitle
            ? `Unlink ${confirmLabel}?`
            : `Delete this ${relatedListTitle ?? formatListName(relatedListKey)}?`
        }
        message={
          junctionTargetTitle
            ? `This removes the link only. The ${junctionTargetTitle.toLowerCase()} record itself is kept.`
            : `${confirmLabel} will be permanently deleted. This cannot be undone.`
        }
        confirmLabel="Delete"
        variant="danger"
        onConfirm={() => {
          if (confirmId) void performRemove(confirmId)
        }}
        onCancel={() => setConfirmId(null)}
      />
    </Card>
  )
}
