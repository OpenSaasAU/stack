'use client'

import * as React from 'react'
import { getFieldComponent } from './registry.js'
import { resolveFieldLabel } from '../../lib/utils.js'
import { getUrlKey } from '@opensaas/stack-core/client-safe'
import type { SerializableFieldConfig } from '../../lib/serializeFieldConfig.js'
import type { ServerActionInput } from '../../server/types.js'
import { isHiddenValue } from '../../lib/hiddenValue.js'
import { HiddenValueField } from './HiddenValueField.js'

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
  /** Id of the row being edited, left out of a self-referential relationship's options. */
  itemId?: string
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
  itemId,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
}: FieldRendererProps & { Component: React.ComponentType<any> }) {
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
    itemId,
  )

  if (fieldConfig.ui) {
    const {
      component: _component,
      fieldType: _fieldType,
      description,
      ...uiOptions
    } = fieldConfig.ui
    Object.assign(specificProps, uiOptions)
    if (description !== undefined && specificProps.helpText === undefined) {
      specificProps.helpText = description
    }
  }

  if (fieldConfig.readOnly && fieldConfig.readOnlyReason) {
    specificProps.helpText = fieldConfig.readOnlyReason
  }

  const allProps = { ...baseProps, ...specificProps }
  const [loadedHidden] = React.useState(() => isHiddenValue(value))

  if (loadedHidden || isHiddenValue(value)) {
    return (
      <div data-field-name={fieldName}>
        <HiddenValueField
          label={label}
          value={value}
          onChange={onChange}
          mode={mode ?? 'edit'}
          action={fieldConfig.many ? 'Add' : 'Replace'}
          disabled={disabled}
          error={error}
          helpText={fieldConfig.readOnly ? fieldConfig.readOnlyReason : undefined}
        >
          {(shown) => <Component {...allProps} value={shown} />}
        </HiddenValueField>
      </div>
    )
  }

  return (
    <div data-field-name={fieldName}>
      <Component {...allProps} />
    </div>
  )
}

function buildFallbackUIProps(
  fieldConfig: SerializableFieldConfig,
  relationshipItems: Array<{ id: string; label: string }> | undefined,
  relationshipLoading: boolean | undefined,
  basePath: string | undefined,
  listKey: string | undefined,
  serverAction: ((input: ServerActionInput) => Promise<unknown>) | undefined,
  itemId: string | undefined,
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
    props.listKey = listKey
    props.serverAction = serverAction
    if (itemId !== undefined && relatedListName === listKey) props.excludeId = itemId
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

  if (fieldConfig.configError) {
    return (
      <div data-field-name={fieldName} role="alert" className="space-y-1 text-sm text-destructive">
        <p className="font-medium">{String(label)}</p>
        <p>Invalid relationship configuration — {fieldConfig.configError}</p>
      </div>
    )
  }

  const effectiveMode = fieldConfig.virtual || fieldConfig.readOnly ? 'read' : mode

  return <FieldRendererInner {...props} mode={effectiveMode} Component={Component} />
}
