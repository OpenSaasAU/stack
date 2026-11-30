'use client'

import * as React from 'react'
import type { CellComponentProps } from './registry.js'

function filenameOf(value: object): string | null {
  const record: Record<string, unknown> = { ...value }
  const name = record.originalFilename ?? record.filename
  return typeof name === 'string' && name !== '' ? name : null
}

export function FileCell({ value }: CellComponentProps) {
  const name = typeof value === 'object' && value !== null ? filenameOf(value) : null
  if (name === null) {
    return (
      <span data-slot="cell-file" className="text-muted-foreground">
        -
      </span>
    )
  }
  return <span data-slot="cell-file">{name}</span>
}
