'use client'

import { cn } from '@opensaas/stack-ui/lib/utils'

export interface SlugFieldProps {
  name: string
  id?: string
  value: string
  onChange: (value: string) => void
  label: string
  error?: string
  disabled?: boolean
  required?: boolean
  mode?: 'read' | 'edit'
}

export function SlugField({
  name,
  id = name,
  value,
  onChange,
  label,
  error,
  disabled,
  required,
  mode = 'edit',
}: SlugFieldProps) {
  const generateSlug = (text: string) => {
    return text
      .toLowerCase()
      .replace(/[^\w\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/--+/g, '-')
      .trim()
  }

  if (mode === 'read') {
    return (
      <div className="space-y-1">
        <label className="text-sm font-medium text-foreground">{label}</label>
        <div className="flex items-center gap-2">
          <code className="text-sm bg-muted px-2 py-1 rounded">/{value || 'no-slug'}</code>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <label htmlFor={id} className="text-sm font-medium text-foreground flex items-center gap-1">
        {label}
        {required && <span className="text-destructive">*</span>}
      </label>
      <div className="flex items-center gap-2">
        <span className="text-sm text-muted-foreground">/</span>
        <input
          id={id}
          type="text"
          value={value || ''}
          onChange={(e) => {
            onChange(generateSlug(e.target.value))
          }}
          placeholder="leave blank to generate from the title"
          disabled={disabled}
          className={cn(
            'flex-1 px-3 py-2 rounded-md border border-input font-mono text-sm',
            'bg-background text-foreground',
            'focus:outline-none focus:ring-2 focus:ring-ring focus:border-transparent',
            'disabled:opacity-50 disabled:cursor-not-allowed',
            error && 'border-destructive focus:ring-destructive',
          )}
        />
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <p className="text-xs text-muted-foreground">
        Left blank, the slug is generated from the title on save. Only lowercase letters, numbers
        and hyphens.
      </p>
    </div>
  )
}
