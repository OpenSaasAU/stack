'use client'

import * as React from 'react'
import { getFieldComponent } from './registry.js'
import { resolveFieldLabel } from '../../lib/utils.js'
import { getUrlKey } from '@opensaas/stack-core/client-safe'
import type { SerializableFieldConfig } from '../../lib/serializeFieldConfig.js'
import type { ServerActionInput } from '../../server/types.js'

export interface FieldRendererProps {
  fieldName: string
  fieldConfig: SerializableFieldConfig
  value: unknown
  onChange: (value: unknown) => void
  error?: string
  disabled?: boolean
  mode?: 'read' | 'edit'
  relationshipItems?: Array<{ id: string; label: string }>
  relationshipLoading?: boolean
  basePath?: string
  /** Raw list key of the list being edited — required (with `serverAction`) for relationship fields to live-search. */
  listKey?: string
  /** Generic server action used to resolve `relationshipOptions` for relationship fields. */
  serverAction?: (input: ServerActionInput) => Promise<unknown>
}

function FieldRendererInner({
  Component,
  fieldName,
  fieldConfig,
  value,
  onChange,
  error,
  disabled,
  mode,
  relationshipItems,
  relationshipLoading,
  basePath,
  listKey,
  serverAction,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
}: FieldRendererProps & { Component: React.ComponentType<any> }) {
  // A create drawer can sit over a form holding a field of the same name.
  const id = `${React.useId()}-${fieldName}`
  const label = resolveFieldLabel(fieldName, fieldConfig)
  const isRequired =
    (fieldConfig as Record<string, unknown>).validation &&
    typeof (fieldConfig as Record<string, unknown>).validation === 'object' &&
    (fieldConfig as Record<string, unknown>).validation !== null &&
    'isRequired' in ((fieldConfig as Record<string, unknown>).validation as Record<string, unknown>)
      ? ((fieldConfig as Record<string, unknown>).validation as Record<string, unknown>).isRequired
      : false

  const baseProps = {
    name: fieldName,
    id,
    value,
    onChange,
    label,
    error,
    disabled,
    required: isRequired,
    mode,
  }

  const specificProps: Record<string, unknown> = buildFallbackUIProps(
    fieldConfig,
    relationshipItems,
    relationshipLoading,
    basePath,
    listKey,
    serverAction,
  )

  if (fieldConfig.ui) {
    const {
      component: _component,
      fieldType: _fieldType,
      description,
      ...uiOptions
    } = fieldConfig.ui
    Object.assign(specificProps, uiOptions)
    // Config exposes help/description text as `ui.description` (Keystone-aligned);
    // the component prop is `helpText`.
    if (description !== undefined && specificProps.helpText === undefined) {
      specificProps.helpText = description
    }
  }

  // Why the control is read-only takes precedence over any configured help
  // text: without it the field is simply inert, and the user is left to guess.
  if (fieldConfig.readOnly && fieldConfig.readOnlyReason) {
    specificProps.helpText = fieldConfig.readOnlyReason
  }

  const allProps = { ...baseProps, ...specificProps }
  return (
    <div data-field-name={fieldName}>
      <Component {...allProps} />
    </div>
  )
}

/**
 * Derive field-specific UI props from the serialised field config using
 * data-presence checks rather than `fieldConfig.type` comparisons.
 */
function buildFallbackUIProps(
  fieldConfig: SerializableFieldConfig,
  relationshipItems: Array<{ id: string; label: string }> | undefined,
  relationshipLoading: boolean | undefined,
  basePath: string | undefined,
  listKey: string | undefined,
  serverAction: ((input: ServerActionInput) => Promise<unknown>) | undefined,
): Record<string, unknown> {
  const props: Record<string, unknown> = {}

  if (fieldConfig.options) {
    props.options = fieldConfig.options
  }

  if (fieldConfig.nullable) {
    props.nullable = true
  }

  const validation = fieldConfig.validation
  if (validation?.maxFileSize !== undefined) props.maxFileSize = validation.maxFileSize
  if (validation?.acceptedMimeTypes) props.acceptedMimeTypes = validation.acceptedMimeTypes
  if (validation?.acceptedExtensions) props.acceptedExtensions = validation.acceptedExtensions

  if (fieldConfig.ref) {
    const [relatedListName] = fieldConfig.ref.split('.')
    props.relatedListKey = getUrlKey(relatedListName ?? '')
    props.many = fieldConfig.many || false
    props.items = relationshipItems
    props.isLoading = relationshipLoading
    props.basePath = basePath
    // Live search needs the raw listKey of the list being edited (the
    // `relationshipOptions` op resolves the related list itself from the
    // field config) plus the generic server action to call it through.
    props.listKey = listKey
    props.serverAction = serverAction
  }

  return props
}

export function FieldRenderer(props: FieldRendererProps) {
  const { fieldName, fieldConfig, mode = 'edit' } = props

  const label = resolveFieldLabel(fieldName, fieldConfig)

  if (mode === 'edit' && fieldName === 'id') {
    return null
  }

  const Component =
    fieldConfig.ui?.component ||
    (fieldConfig.ui?.fieldType
      ? getFieldComponent(fieldConfig.ui.fieldType)
      : getFieldComponent(fieldConfig.type))

  if (!Component) {
    console.warn(`No component registered for field type: ${fieldConfig.type}`)
    return (
      <div className="space-y-2">
        <label className="text-sm font-medium text-muted-foreground">{String(label)}</label>
        <p className="text-sm text-muted-foreground">Unsupported field type: {fieldConfig.type}</p>
      </div>
    )
  }

  // Virtual fields are computed and unwritable — force read-only regardless of
  // requested mode (issue #821; see `VirtualField`'s defence-in-depth doc).
  // `readOnly` is the same treatment for a field the form must not collect a
  // value for, carrying its own reason to show the user.
  const effectiveMode = fieldConfig.virtual || fieldConfig.readOnly ? 'read' : mode

  return <FieldRendererInner {...props} mode={effectiveMode} Component={Component} />
}
