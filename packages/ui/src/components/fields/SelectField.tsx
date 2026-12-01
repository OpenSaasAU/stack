'use client'

import { useRef } from 'react'
import { Button } from '../../primitives/button.js'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../primitives/select.js'
import { cn } from '../../lib/utils.js'
import {
  FieldRoot,
  FieldLabel,
  FieldHelp,
  FieldError,
  FieldReadValue,
  describeField,
  fieldErrorId,
  fieldHelpId,
} from './field-shell.js'

export interface SelectFieldProps {
  name: string
  /** The control's DOM id. `FieldRenderer` supplies one unique to the form. Defaults to `name`. */
  id?: string
  value: string | null
  onChange: (value: string | null) => void
  label: string
  options: Array<{ label: string; value: string }>
  error?: string
  disabled?: boolean
  required?: boolean
  /** The column accepts `NULL`, so an optional field offers a Clear button. */
  nullable?: boolean
  mode?: 'read' | 'edit'
  helpText?: string
  /** `segmented-control` and `radio` render every option at once instead of a dropdown. */
  displayMode?: 'select' | 'segmented-control' | 'radio'
}

export function SelectField({
  name,
  id = name,
  value,
  onChange,
  label,
  options,
  error,
  disabled,
  required,
  nullable,
  mode = 'edit',
  helpText,
  displayMode = 'select',
}: SelectFieldProps) {
  const triggerRef = useRef<HTMLButtonElement>(null)

  if (mode === 'read') {
    const selectedOption = options.find((opt) => opt.value === value)
    return (
      <FieldRoot mode="read">
        <FieldLabel muted>{label}</FieldLabel>
        <FieldReadValue>{selectedOption?.label || '-'}</FieldReadValue>
      </FieldRoot>
    )
  }

  if (displayMode === 'segmented-control' || displayMode === 'radio') {
    const segmented = displayMode === 'segmented-control'
    return (
      <FieldRoot>
        <FieldLabel id={`${id}-label`} required={required}>
          {label}
        </FieldLabel>
        <div
          role="radiogroup"
          id={id}
          aria-labelledby={`${id}-label`}
          aria-required={required}
          className={cn(segmented ? 'inline-flex rounded-md border' : 'flex flex-col gap-2')}
          {...describeField(id, { error, helpText })}
        >
          {options.map((option) => (
            <label
              key={option.value}
              className={cn(
                'flex cursor-pointer items-center gap-2 text-sm',
                segmented &&
                  'px-3 py-1.5 has-[:checked]:bg-primary has-[:checked]:text-primary-foreground',
                disabled && 'cursor-not-allowed opacity-50',
              )}
            >
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={value === option.value}
                disabled={disabled}
                className={cn(segmented && 'sr-only')}
                onChange={() => onChange(option.value)}
              />
              {option.label}
            </label>
          ))}
        </div>
        {nullable && !required && value && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Clear ${label}`}
            disabled={disabled}
            onClick={() => onChange(null)}
          >
            Clear
          </Button>
        )}
        {helpText && <FieldHelp id={fieldHelpId(id)}>{helpText}</FieldHelp>}
        {error && <FieldError id={fieldErrorId(id)}>{error}</FieldError>}
      </FieldRoot>
    )
  }

  return (
    <FieldRoot>
      <FieldLabel htmlFor={id} required={required}>
        {label}
      </FieldLabel>
      <div className="flex items-center gap-2">
        {/* Radix treats `undefined` as uncontrolled and would show the value last picked from empty. */}
        <Select
          value={value ?? ''}
          onValueChange={(val) => onChange(val || null)}
          disabled={disabled}
          required={required}
        >
          <SelectTrigger
            ref={triggerRef}
            id={id}
            className={cn(error && 'border-destructive')}
            {...describeField(id, { error, helpText })}
          >
            <SelectValue placeholder="Select an option..." />
          </SelectTrigger>
          <SelectContent>
            {options.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {/* Not a list item: Radix's typeahead on the closed trigger would reach it, so one keypress could clear the value. */}
        {nullable && !required && value && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Clear ${label}`}
            disabled={disabled}
            onClick={() => {
              triggerRef.current?.focus()
              onChange(null)
            }}
          >
            Clear
          </Button>
        )}
      </div>
      {helpText && <FieldHelp id={fieldHelpId(id)}>{helpText}</FieldHelp>}
      {error && <FieldError id={fieldErrorId(id)}>{error}</FieldError>}
    </FieldRoot>
  )
}
