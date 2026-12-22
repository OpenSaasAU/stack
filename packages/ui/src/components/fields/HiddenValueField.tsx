'use client'

import * as React from 'react'
import { Button } from '../../primitives/button.js'
import { HIDDEN_VALUE, HIDDEN_VALUE_TEXT, isHiddenValue } from '../../lib/hiddenValue.js'
import {
  FieldError,
  FieldHelp,
  FieldLabel,
  FieldReadValue,
  FieldRoot,
  describeField,
  fieldErrorId,
  fieldHelpId,
  fieldLabelId,
  fieldValueId,
} from './field-shell.js'

const FOCUSABLE = 'input:not([type="hidden"]), textarea, select, button, [contenteditable="true"]'

interface HiddenValueFieldProps {
  label: string
  value: unknown
  onChange: (value: unknown) => void
  mode: 'read' | 'edit'
  action: 'Replace' | 'Add'
  disabled?: boolean
  error?: string
  helpText?: string
  children: (value: unknown) => React.ReactNode
}

export function HiddenValueField({
  label,
  value,
  onChange,
  mode,
  action,
  disabled,
  error,
  helpText,
  children,
}: HiddenValueFieldProps) {
  const id = React.useId()
  const [replacing, setReplacing] = React.useState(false)
  const [cancelled, setCancelled] = React.useState(false)
  const controlRef = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    if (replacing) controlRef.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus()
  }, [replacing])

  if (mode === 'read') {
    return (
      <FieldRoot mode="read">
        <FieldLabel muted>{label}</FieldLabel>
        <FieldReadValue className="italic text-muted-foreground">
          {HIDDEN_VALUE_TEXT}
        </FieldReadValue>
        {helpText && <FieldHelp>{helpText}</FieldHelp>}
      </FieldRoot>
    )
  }

  if (!replacing) {
    return (
      <FieldRoot>
        <FieldLabel id={fieldLabelId(id)} htmlFor={id}>
          {label}
        </FieldLabel>
        <div className="flex flex-wrap items-center gap-3">
          <p id={fieldHelpId(id)} className="text-sm italic text-muted-foreground">
            {HIDDEN_VALUE_TEXT}
          </p>
          <Button
            id={id}
            type="button"
            variant="outline"
            size="sm"
            autoFocus={cancelled}
            disabled={disabled}
            onClick={() => setReplacing(true)}
            aria-labelledby={`${fieldValueId(id)} ${fieldLabelId(id)}`}
            {...describeField(id, { error, helpText: HIDDEN_VALUE_TEXT })}
          >
            <span id={fieldValueId(id)}>{action}</span>
          </Button>
        </div>
        {error && <FieldError id={fieldErrorId(id)}>{error}</FieldError>}
      </FieldRoot>
    )
  }

  const untouched = isHiddenValue(value)

  return (
    <div className="space-y-2">
      <div ref={controlRef}>{children(untouched ? undefined : value)}</div>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={disabled}
          aria-label={`Keep the current ${label}`}
          onClick={() => {
            onChange(HIDDEN_VALUE)
            setCancelled(true)
            setReplacing(false)
          }}
        >
          Cancel
        </Button>
        {untouched && <FieldHelp>The current value is kept until you change this.</FieldHelp>}
      </div>
    </div>
  )
}
