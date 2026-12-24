'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation.js'
import { isHiddenValue } from '../lib/hiddenValue.js'
import { cn, formatFieldName } from '../lib/utils.js'
import { CellRenderer } from './cells/CellRenderer.js'
import type { CellValue } from './cells/registry.js'
import { FieldRenderer } from './fields/FieldRenderer.js'
import { getFieldComponent } from './fields/registry.js'
import type { SerializableFieldConfig } from '../lib/serializeFieldConfig.js'
import type { ServerActionInput } from '../server/types.js'
import { openedValuesOf } from '../lib/useItemForm.js'
import { ChangedFieldsDialog } from './ChangedFieldsDialog.js'
import {
  FieldValidityContext,
  type FieldFocusTarget,
  type FieldValidityChannel,
} from '../lib/fieldValidity.js'

export interface RelationshipTableCellProps {
  rowId: string
  column: string
  /** The access-filtered, JSON-serialisable current value for this cell. */
  value: unknown
  /** Serialised field config — drives both the Cell and the edit control. */
  field: SerializableFieldConfig
  /** Admin base path, forwarded to relationship Cells for links. */
  basePath?: string
  /** Right-align (numeric columns) to match the header/read cell. */
  numeric?: boolean
  /**
   * Whether this column is inline-editable for the session: the related list's
   * update access is potentially allowed AND the session's vocabulary does not
   * deny the field's `update` (decided server-side, #737). `false` renders a plain
   * read-only Cell with no edit affordance.
   */
  editable: boolean
  /** The related list key — the target list of the secured `updateRelated`. */
  relatedListKey: string
  /** Server action that runs the single-field update through the secured context. */
  serverAction: (input: ServerActionInput) => Promise<unknown>
}

type UpdateOutcome =
  | { kind: 'saved'; saved: Record<string, unknown> }
  | { kind: 'changed'; theirs: unknown }
  | { kind: 'refused'; error?: string; fieldError?: string }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function readUpdateOutcome(result: unknown, column: string): UpdateOutcome {
  if (!isRecord(result)) return { kind: 'refused' }
  const { updated, saved, changed, error, fieldErrors } = result
  if (updated === true) return { kind: 'saved', saved: isRecord(saved) ? saved : {} }
  if (isRecord(changed) && Object.hasOwn(changed, column)) {
    return { kind: 'changed', theirs: changed[column] }
  }
  const fieldError = isRecord(fieldErrors) ? fieldErrors[column] : undefined
  return {
    kind: 'refused',
    error: typeof error === 'string' ? error : undefined,
    fieldError: typeof fieldError === 'string' ? fieldError : undefined,
  }
}

function withOpened(column: string, opened: unknown): { opened?: unknown } {
  const comparable = openedValuesOf({ [column]: opened }, [column])
  return Object.hasOwn(comparable, column) ? { opened: comparable[column] } : {}
}

function emptyIfHidden(value: unknown): unknown {
  return isHiddenValue(value) ? undefined : value
}

function firstFocusable(root: HTMLElement | null): HTMLElement | null {
  return root?.querySelector<HTMLElement>('input, textarea, select, button, [tabindex]') ?? null
}

function isInOverlay(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return (
    target.closest('[data-radix-popper-content-wrapper],[role="listbox"],[role="dialog"]') !== null
  )
}

/**
 * Inline cell edit for a Relationship table (issue #737, ADR-0018). The
 * `relationship-table-cell` seam's content: an editable cell that reuses the
 * shared registries — the Cell registry (`CellRenderer`) for its read display so
 * badges/formatting match the related list's own page, and the field-component
 * registry (`FieldRenderer`) for the edit control, so there is no bespoke
 * per-type input and no switch on field type.
 *
 * Interaction: clicking an editable cell enters edit mode (Enter/Space on the
 * focused display also works); Enter or blur commits, Escape cancels. A commit
 * is a single-field update on the RELATED row through the secured context
 * (`updateRelated`), so the related list's operation- and field-level update
 * access plus hooks/validation apply — never the parent's. The table is
 * refreshed on success. When the cell is stored differently from what it held
 * when it was opened, nothing is written and both values are shown to pick
 * from, as on the item form. A Silent failure (access
 * denied / row gone) or a validation error reverts the cell to its original
 * value and shows the reason (role="alert"), with any inline field error.
 *
 * Editable cells stop click propagation so they never also navigate the row;
 * non-editable cells render a plain read-only Cell and let the click bubble to
 * the row's navigation.
 */
export function RelationshipTableCell({
  rowId,
  column,
  value,
  field,
  basePath,
  numeric,
  editable,
  relatedListKey,
  serverAction,
}: RelationshipTableCellProps) {
  const router = useRouter()

  const [displayValue, setDisplayValue] = React.useState<unknown>(value)
  const [isEditing, setIsEditing] = React.useState(false)
  const [draft, setDraft] = React.useState<unknown>(value)
  const [pending, setPending] = React.useState(false)
  const [error, setError] = React.useState<string | undefined>(undefined)
  const [fieldError, setFieldError] = React.useState<string | undefined>(undefined)
  const [conflict, setConflict] = React.useState<{ mine: unknown; theirs: unknown } | null>(null)

  const editorRef = React.useRef<HTMLDivElement>(null)
  const draftRef = React.useRef<unknown>(value)
  const openedRef = React.useRef<unknown>(value)
  const invalidFieldsRef = React.useRef(
    new Map<string, { focusTarget: FieldFocusTarget; onRefused: () => void }>(),
  )
  const validityChannel = React.useMemo<FieldValidityChannel>(
    () => ({
      markInvalid: (fieldName, focusTarget, onRefused) => {
        const entry = { focusTarget, onRefused }
        invalidFieldsRef.current.set(fieldName, entry)
        return () => {
          if (invalidFieldsRef.current.get(fieldName) === entry) {
            invalidFieldsRef.current.delete(fieldName)
          }
        }
      },
    }),
    [],
  )
  const settledRef = React.useRef(false)
  const triggerRef = React.useRef<HTMLButtonElement>(null)
  const refocusTriggerRef = React.useRef(false)

  const [syncedValue, setSyncedValue] = React.useState<unknown>(value)
  if (value !== syncedValue) {
    setSyncedValue(value)
    setDisplayValue(value)
  }

  React.useEffect(() => {
    if (!isEditing) return
    firstFocusable(editorRef.current)?.focus()
  }, [isEditing])

  React.useEffect(() => {
    if (isEditing || !refocusTriggerRef.current) return
    refocusTriggerRef.current = false
    triggerRef.current?.focus()
  }, [isEditing])

  const hasFieldComponent = Boolean(
    field.ui?.component || getFieldComponent(field.ui?.fieldType ?? field.type),
  )
  const canEdit = editable && hasFieldComponent

  if (!canEdit) {
    return (
      <div data-slot="relationship-table-cell-display">
        <CellRenderer
          value={displayValue as CellValue}
          field={field}
          fieldName={column}
          basePath={basePath}
        />
      </div>
    )
  }

  const label = field.label ?? formatFieldName(column)

  const startEdit = () => {
    settledRef.current = false
    openedRef.current = displayValue
    draftRef.current = emptyIfHidden(displayValue)
    setDraft(emptyIfHidden(displayValue))
    setError(undefined)
    setFieldError(undefined)
    setIsEditing(true)
  }

  const cancel = () => {
    settledRef.current = true
    setIsEditing(false)
  }

  const save = async (mine: unknown) => {
    setPending(true)
    try {
      const outcome = readUpdateOutcome(
        await serverAction({
          listKey: relatedListKey,
          action: 'updateRelated',
          id: rowId,
          field: column,
          value: mine,
          ...withOpened(column, openedRef.current),
        }),
        column,
      )

      if (outcome.kind === 'changed') {
        setConflict({ mine, theirs: outcome.theirs })
        return
      }
      if (outcome.kind === 'saved') {
        setDisplayValue(Object.hasOwn(outcome.saved, column) ? outcome.saved[column] : mine)
        setError(undefined)
        setFieldError(undefined)
        router.refresh()
      } else {
        setError(outcome.error ?? 'Access denied or update failed')
        setFieldError(outcome.fieldError)
      }
      setIsEditing(false)
    } catch {
      setError('Update failed')
      setIsEditing(false)
    } finally {
      setPending(false)
    }
  }

  const resolveConflict = (takeTheirs: boolean) => {
    if (conflict === null) return
    setConflict(null)
    refocusTriggerRef.current = true
    if (takeTheirs) {
      setDisplayValue(conflict.theirs)
      setIsEditing(false)
      router.refresh()
      return
    }
    openedRef.current = conflict.theirs
    void save(conflict.mine)
  }

  const keepEditing = () => {
    settledRef.current = false
    setConflict(null)
  }

  const commit = async (source: 'enter' | 'blur') => {
    if (settledRef.current) return

    const invalid = [...invalidFieldsRef.current.values()]
    if (invalid.length > 0) {
      if (source === 'enter') {
        for (const entry of invalid) entry.onRefused()
        invalid[0]?.focusTarget.current?.focus()
        return
      }
      settledRef.current = true
      setError(`${label} has input that can't be saved; the previous value was kept`)
      setFieldError(undefined)
      setIsEditing(false)
      return
    }

    settledRef.current = true
    if (draftRef.current === emptyIfHidden(openedRef.current)) {
      setIsEditing(false)
      return
    }
    await save(draftRef.current)
  }

  if (isEditing) {
    return (
      <>
        <div
          ref={editorRef}
          data-slot="relationship-table-cell-editor"
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              event.stopPropagation()
              refocusTriggerRef.current = true
              void commit('enter')
            } else if (event.key === 'Escape') {
              event.preventDefault()
              event.stopPropagation()
              refocusTriggerRef.current = true
              cancel()
            }
          }}
          onBlur={(event) => {
            const next = event.relatedTarget
            if (editorRef.current && next instanceof Node && editorRef.current.contains(next))
              return
            if (isInOverlay(next)) return
            refocusTriggerRef.current = false
            void commit('blur')
          }}
        >
          <FieldValidityContext.Provider value={validityChannel}>
            <FieldRenderer
              fieldName={column}
              fieldConfig={field}
              value={draft}
              onChange={(next) => {
                draftRef.current = next
                setDraft(next)
              }}
              mode="edit"
              disabled={pending}
              error={fieldError}
              basePath={basePath}
            />
          </FieldValidityContext.Provider>
        </div>
        <div className="contents" onClick={(event) => event.stopPropagation()}>
          <ChangedFieldsDialog
            changedFields={conflict ? [{ fieldName: column, ...conflict }] : []}
            fields={{ [column]: field }}
            relationshipData={{}}
            listKey={relatedListKey}
            basePath={basePath ?? ''}
            serverAction={serverAction}
            onResolve={(takeTheirs) => resolveConflict(takeTheirs.has(column))}
            onDismiss={keepEditing}
            onClosed={() => (firstFocusable(editorRef.current) ?? triggerRef.current)?.focus()}
          />
        </div>
      </>
    )
  }

  return (
    <div data-slot="relationship-table-cell-display">
      <button
        ref={triggerRef}
        type="button"
        data-slot="relationship-table-cell-edit-trigger"
        title={`Edit ${label}`}
        className={cn(
          'w-full rounded px-1 py-0.5 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          numeric ? 'text-right' : 'text-left',
        )}
        onClick={(event) => {
          event.stopPropagation()
          startEdit()
        }}
      >
        <CellRenderer
          value={displayValue as CellValue}
          field={field}
          fieldName={column}
          basePath={basePath}
        />
      </button>
      {(fieldError || error) && (
        <p
          role="alert"
          data-slot="relationship-table-cell-error"
          className="mt-1 text-xs text-destructive"
        >
          {fieldError ?? error}
        </p>
      )}
    </div>
  )
}
