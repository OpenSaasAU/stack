'use client'

import * as React from 'react'
import { EyeOff } from 'lucide-react'
import { HIDDEN_VALUE_TEXT } from '../../lib/hiddenValue.js'

export function HiddenCell() {
  return (
    <span
      data-slot="cell-hidden"
      title={HIDDEN_VALUE_TEXT}
      className="inline-flex items-center gap-1 italic text-muted-foreground"
    >
      <EyeOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span aria-hidden="true">Hidden</span>
      <span className="sr-only">{HIDDEN_VALUE_TEXT}</span>
    </span>
  )
}
