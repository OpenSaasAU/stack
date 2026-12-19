'use client'

import * as React from 'react'
import type { CellComponentProps } from './registry.js'

export function TextCell({ value }: CellComponentProps) {
  if (value === null || value === undefined || value === '') {
    return (
      <span data-slot="cell-text" className="text-muted-foreground">
        -
      </span>
    )
  }
  if (Array.isArray(value) || (typeof value === 'object' && value.constructor === Object)) {
    return (
      <span data-slot="cell-text" className="text-muted-foreground italic">
        Unsupported value
      </span>
    )
  }
  const text = String(value)
  return (
    <span
      data-slot="cell-text"
      title={text}
      className="line-clamp-2 max-w-[40ch] [overflow-wrap:anywhere]"
    >
      {text}
    </span>
  )
}
