'use client'

import * as React from 'react'

export interface BulkReport {
  text: string
  /** `warning` when something the admin asked for did not happen. */
  tone?: 'warning'
}

export interface BulkStatus {
  /** The report to show on this mount, or `null` when there is none. */
  status: BulkReport | null
  /** Show the report and hand it to the next mount of this list (the refresh that follows the action). */
  setStatus: (status: BulkReport, options?: { handoff?: boolean }) => void
  /** Dismiss the report. */
  clearStatus: () => void
  /** Let the next change of the reset key pass without dismissing the report. */
  keepThroughNextReset: () => void
}

const KEY_PREFIX = 'opensaas:bulk-status:'
const pending = new Set<string>()

function storageKeyFor(listKey: string): string {
  return `${KEY_PREFIX}${listKey}`
}

function takeHandoff(storageKey: string): BulkReport | null {
  try {
    const raw = window.sessionStorage.getItem(storageKey)
    window.sessionStorage.removeItem(storageKey)
    const live = pending.delete(storageKey)
    if (!raw || !live) return null
    const parsed: unknown = JSON.parse(raw)
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'text' in parsed &&
      'at' in parsed &&
      typeof parsed.text === 'string' &&
      typeof parsed.at === 'number'
    ) {
      const warns = 'tone' in parsed && parsed.tone === 'warning'
      return { text: parsed.text, ...(warns ? { tone: 'warning' } : {}) }
    }
    return null
  } catch {
    return null
  }
}

function storeHandoff(storageKey: string, report: BulkReport): void {
  pending.add(storageKey)
  try {
    window.sessionStorage.setItem(storageKey, JSON.stringify({ ...report, at: Date.now() }))
  } catch {}
}

export function handOffStatus(listKey: string, text: string): void {
  storeHandoff(storageKeyFor(listKey), { text })
}

export function clearAllBulkStatuses(): void {
  pending.clear()
  try {
    const keys: string[] = []
    for (let i = 0; i < window.sessionStorage.length; i++) {
      const key = window.sessionStorage.key(i)
      if (key !== null && key.startsWith(KEY_PREFIX)) keys.push(key)
    }
    for (const key of keys) window.sessionStorage.removeItem(key)
  } catch {}
}

export function useBulkStatus(listKey: string, resetKey?: string): BulkStatus {
  const storageKey = storageKeyFor(listKey)
  const [status, setLocal] = React.useState<BulkReport | null>(null)

  const taken = React.useRef<{ key: string; report: BulkReport | null } | null>(null)
  React.useEffect(() => {
    if (taken.current?.key !== storageKey) {
      taken.current = { key: storageKey, report: takeHandoff(storageKey) }
    }

    setLocal(taken.current.report)
  }, [storageKey])

  const skipNextReset = React.useRef(false)

  const lastResetKey = React.useRef(resetKey)
  React.useEffect(() => {
    if (lastResetKey.current === resetKey) return
    lastResetKey.current = resetKey
    if (skipNextReset.current) {
      skipNextReset.current = false
      return
    }

    setLocal(null)
    pending.delete(storageKey)
    try {
      window.sessionStorage.removeItem(storageKey)
    } catch {}
  }, [resetKey, storageKey])

  React.useEffect(
    () => () => {
      setTimeout(() => {
        pending.delete(storageKey)
        try {
          window.sessionStorage.removeItem(storageKey)
        } catch {}
      }, 0)
    },
    [storageKey],
  )

  const setStatus = React.useCallback(
    (report: BulkReport, options?: { handoff?: boolean }) => {
      setLocal(report)
      if (options?.handoff === true) storeHandoff(storageKey, report)
    },
    [storageKey],
  )

  const clearStatus = React.useCallback(() => {
    setLocal(null)
    pending.delete(storageKey)
    try {
      window.sessionStorage.removeItem(storageKey)
    } catch {}
  }, [storageKey])

  const keepThroughNextReset = React.useCallback(() => {
    skipNextReset.current = true
  }, [])

  return { status, setStatus, clearStatus, keepThroughNextReset }
}
