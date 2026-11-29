'use client'

import * as React from 'react'
import type { CellComponentProps } from './registry.js'

function readString(record: Record<string, unknown>, key: string): string | null {
  const entry = record[key]
  return typeof entry === 'string' && entry !== '' ? entry : null
}

export function ImageCell({ value }: CellComponentProps) {
  const record: Record<string, unknown> =
    typeof value === 'object' && value !== null ? { ...value } : {}
  const url = readString(record, 'url')
  if (url === null) {
    return (
      <span data-slot="cell-image" className="text-muted-foreground">
        -
      </span>
    )
  }
  const name = readString(record, 'originalFilename') ?? readString(record, 'filename') ?? ''
  return (
    <span data-slot="cell-image" className="inline-flex items-center gap-2">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt={name} className="h-8 w-8 rounded object-cover" />
      <span>{name}</span>
    </span>
  )
}
