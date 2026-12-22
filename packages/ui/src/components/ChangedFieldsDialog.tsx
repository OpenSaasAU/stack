'use client'

import * as React from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../primitives/dialog.js'
import { Button } from '../primitives/button.js'
import type { SerializableFieldConfig } from '../lib/serializeFieldConfig.js'
import type { ChangedField } from '../lib/useItemForm.js'
import { resolveFieldLabel } from '../lib/utils.js'
import type { ServerActionInput } from '../server/types.js'
import { FieldRenderer } from './fields/FieldRenderer.js'
import { FieldReadValue } from './fields/field-shell.js'

type RelatedItem = { id: string; label: string }

interface ChangedFieldsDialogProps {
  changedFields: ChangedField[]
  fields: Record<string, SerializableFieldConfig>
  relationshipData: Record<string, RelatedItem[]>
  listKey: string
  basePath: string
  serverAction: (input: ServerActionInput) => Promise<unknown>
  onResolve: (takeTheirs: ReadonlySet<string>) => void
  onDismiss: () => void
  onClosed: () => void
}

function isRelatedItem(value: unknown): value is RelatedItem {
  return (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    typeof value.id === 'string' &&
    'label' in value &&
    typeof value.label === 'string'
  )
}

async function fetchRelatedItem(
  serverAction: ChangedFieldsDialogProps['serverAction'],
  listKey: string,
  field: string,
  id: string,
): Promise<RelatedItem | undefined> {
  try {
    const result = await serverAction({
      listKey,
      action: 'relationshipOptions',
      field,
      selectedIds: [id],
    })
    if (typeof result !== 'object' || result === null || !('options' in result)) return undefined
    const options: unknown[] = Array.isArray(result.options) ? result.options : []
    return options.filter(isRelatedItem).find((option) => option.id === id)
  } catch {
    return undefined
  }
}

function useStoredRelatedItem(
  { fieldName, theirs }: ChangedField,
  known: RelatedItem[],
  { listKey, serverAction }: Pick<ChangedFieldsDialogProps, 'listKey' | 'serverAction'>,
  isRelationship: boolean,
): RelatedItem[] {
  const [fetched, setFetched] = React.useState<RelatedItem | null>(null)
  const id =
    isRelationship && typeof theirs === 'string' && !known.some((item) => item.id === theirs)
      ? theirs
      : null

  React.useEffect(() => {
    if (id === null) return
    let current = true
    void fetchRelatedItem(serverAction, listKey, fieldName, id).then((item) => {
      if (current && item) setFetched(item)
    })
    return () => {
      current = false
    }
  }, [id, fieldName, listKey, serverAction])

  if (id === null) return known
  return [...known, fetched?.id === id ? fetched : { id, label: id }]
}

function ChangedFieldChoice({
  changed,
  fieldConfig,
  known,
  takesTheirs,
  onChoose,
  ...shared
}: {
  changed: ChangedField
  fieldConfig: SerializableFieldConfig
  known: RelatedItem[]
  takesTheirs: boolean
  onChoose: (takeTheirs: boolean) => void
} & Pick<ChangedFieldsDialogProps, 'listKey' | 'basePath' | 'serverAction'>) {
  const { fieldName, mine, theirs } = changed
  const group = React.useId()
  const items = useStoredRelatedItem(changed, known, shared, fieldConfig.type === 'relationship')
  const choices = [
    { label: 'Your change', value: mine, takeTheirs: false },
    { label: 'Saved now', value: theirs, takeTheirs: true },
  ]

  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="text-sm font-medium">{resolveFieldLabel(fieldName, fieldConfig)}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {choices.map(({ label, value, takeTheirs }) => (
          <div
            key={label}
            data-slot="changed-field-choice"
            className="flex min-w-0 items-start gap-2 rounded-md border border-border p-3 has-[:checked]:border-primary"
            onClick={() => onChoose(takeTheirs)}
          >
            <input
              type="radio"
              className="mt-1.5"
              name={group}
              aria-label={label}
              checked={takesTheirs === takeTheirs}
              onChange={() => onChoose(takeTheirs)}
            />
            <div className="max-h-48 min-w-0 flex-1 overflow-auto break-words">
              {value instanceof File ? (
                <>
                  <p className="text-sm text-muted-foreground">{label}</p>
                  <FieldReadValue>{value.name}</FieldReadValue>
                </>
              ) : (
                <FieldRenderer
                  fieldName={fieldName}
                  fieldConfig={{ ...fieldConfig, ui: { ...fieldConfig.ui, label } }}
                  value={value}
                  onChange={() => {}}
                  mode="read"
                  relationshipItems={items}
                  basePath={shared.basePath}
                />
              )}
            </div>
          </div>
        ))}
      </div>
    </fieldset>
  )
}

function ChangedFieldsForm({
  changedFields,
  fields,
  relationshipData,
  onResolve,
  onDismiss,
  ...shared
}: Omit<ChangedFieldsDialogProps, 'onClosed'>) {
  const [takeTheirs, setTakeTheirs] = React.useState<ReadonlySet<string>>(new Set())

  const choose = (fieldName: string, theirs: boolean) =>
    setTakeTheirs((previous) => {
      const next = new Set(previous)
      if (theirs) next.add(fieldName)
      else next.delete(fieldName)
      return next
    })

  return (
    <>
      <div className="max-h-[60vh] space-y-4 overflow-y-auto">
        {changedFields.map((changed) => (
          <ChangedFieldChoice
            key={changed.fieldName}
            changed={changed}
            fieldConfig={fields[changed.fieldName]}
            known={relationshipData[changed.fieldName] ?? []}
            takesTheirs={takeTheirs.has(changed.fieldName)}
            onChoose={(theirs) => choose(changed.fieldName, theirs)}
            {...shared}
          />
        ))}
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDismiss}>
          Keep editing
        </Button>
        <Button type="button" onClick={() => onResolve(takeTheirs)}>
          Save
        </Button>
      </DialogFooter>
    </>
  )
}

export function ChangedFieldsDialog({ onClosed, ...props }: ChangedFieldsDialogProps) {
  const { changedFields, fields, onDismiss } = props
  const shown = changedFields.filter(({ fieldName }) => Object.hasOwn(fields, fieldName))

  return (
    <Dialog open={shown.length > 0} onOpenChange={(open) => !open && onDismiss()}>
      <DialogContent
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          onClosed()
        }}
      >
        <DialogHeader>
          <DialogTitle>This record changed</DialogTitle>
          <DialogDescription>
            Someone else saved it while you had it open. Your changes to these fields are not saved
            yet. Choose what to keep.
          </DialogDescription>
        </DialogHeader>
        <ChangedFieldsForm {...props} changedFields={shown} />
      </DialogContent>
    </Dialog>
  )
}
