'use client'

import { useEffect, useRef, useState } from 'react'
import type { ServerActionInput } from '../server/types.js'

export interface RelationshipSearchOption {
  id: string
  label: string
}

export interface UseRelationshipSearchOptions {
  /** The server-rendered initial window — shown before any search query, and used as the client-side filter fallback when no server action is wired. */
  initialItems: RelationshipSearchOption[]
  /** Raw list key of the list being edited (e.g. `'Post'`), not the related list. */
  listKey?: string
  /** The relationship field's name on that list (e.g. `'author'`). */
  fieldName?: string
  serverAction?: (input: ServerActionInput) => Promise<unknown>
  /** Currently-selected id(s), unioned server-side so their label always resolves. */
  selectedIds?: string[]
  debounceMs?: number
  /**
   * Fetch the server's empty-query window itself, once, the first time this
   * turns `true` — for a caller whose `initialItems` is deliberately empty
   * because it defers that read to first open (issue #1365) rather than
   * paying for it on every render. The fetch runs immediately, not debounced,
   * so opening still populates promptly. A caller whose `initialItems` is
   * already server-rendered has no reason to set this.
   */
  loadOnOpen?: boolean
  /** Fetch that window again on every open, for options that change while the control is closed. */
  reloadOnOpen?: boolean
  /** Ask only for records not already linked to this row of `listKey` through `fieldName`. */
  linkableFor?: string
  /** A record of the related list to leave out — the edited row itself on a self-referential field. */
  excludeId?: string
  /** The search text, when the caller owns it. `setSearchQuery` then does nothing. */
  query?: string
  /** Bounds each response's window, as the `relationshipOptions` op's `take`. */
  take?: number
}

export interface UseRelationshipSearchResult {
  searchQuery: string
  setSearchQuery: (query: string) => void
  /** Candidate options for the current query — the initial window when empty, the live search response otherwise. */
  searchResults: RelationshipSearchOption[]
  isSearching: boolean
  /** Whether `searchResults` were filtered by the current, non-empty query. */
  searchApplied: boolean
  /** Resolves a label for any id ever seen (initial window or a past search response), so a value stays labelled once fetched. */
  resolveLabel: (id: string) => string | undefined
}

function extractOptions(result: unknown): RelationshipSearchOption[] {
  if (
    result &&
    typeof result === 'object' &&
    Array.isArray((result as { options?: unknown }).options)
  ) {
    return (result as { options: RelationshipSearchOption[] }).options
  }
  return []
}

function reportsSearched(result: unknown): boolean {
  return typeof result === 'object' && result !== null && 'searched' in result
    ? result.searched === true
    : false
}

function mergeFetchedLabels(
  prev: Map<string, string>,
  options: RelationshipSearchOption[],
): Map<string, string> {
  if (options.length === 0) return prev
  let changed = false
  const next = new Map(prev)
  for (const { id, label } of options) {
    if (next.get(id) !== label) {
      next.set(id, label)
      changed = true
    }
  }
  return changed ? next : prev
}

/**
 * Debounced live search over the `relationshipOptions` serverAction op,
 * seeded with the server-rendered initial window.
 *
 * Falls back to client-side filtering over `initialItems` when no
 * `serverAction`/`listKey`/`fieldName` is supplied.
 */
export function useRelationshipSearch({
  initialItems,
  listKey,
  fieldName,
  serverAction,
  selectedIds = [],
  debounceMs = 300,
  loadOnOpen = false,
  reloadOnOpen = false,
  linkableFor,
  excludeId,
  query,
  take,
}: UseRelationshipSearchOptions): UseRelationshipSearchResult {
  const [ownQuery, setOwnQuery] = useState('')
  const searchQuery = query ?? ownQuery
  const [liveResults, setLiveResults] = useState<{
    fieldName: string | undefined
    query: string
    options: RelationshipSearchOption[]
    searched: boolean
  } | null>(null)
  const [openResults, setOpenResults] = useState<{
    fieldName: string | undefined
    options: RelationshipSearchOption[]
  } | null>(null)
  const [pendingRequests, setPendingRequests] = useState(0)
  const [fetchedLabels, setFetchedLabels] = useState<Map<string, string>>(new Map())

  const canSearchServer = Boolean(serverAction && listKey && fieldName)
  const trimmedQuery = searchQuery.trim()
  const awaitingResults =
    canSearchServer &&
    trimmedQuery !== '' &&
    (liveResults?.query !== trimmedQuery || liveResults.fieldName !== fieldName)
  const isSearching = pendingRequests > 0 || awaitingResults
  const currentOpenResults =
    openResults !== null && openResults.fieldName === fieldName ? openResults.options : null
  const searchApplied =
    trimmedQuery !== '' &&
    (!canSearchServer || (!awaitingResults && liveResults?.searched === true))

  const latestRef = useRef({
    serverAction,
    listKey,
    fieldName,
    selectedIds,
    take,
    linkableFor,
    excludeId,
  })
  useEffect(() => {
    latestRef.current = {
      serverAction,
      listKey,
      fieldName,
      selectedIds,
      take,
      linkableFor,
      excludeId,
    }
  })

  const searchResults = !canSearchServer
    ? trimmedQuery
      ? initialItems.filter((item) => item.label.toLowerCase().includes(trimmedQuery.toLowerCase()))
      : initialItems
    : trimmedQuery
      ? awaitingResults
        ? []
        : (liveResults?.options ?? [])
      : (currentOpenResults ?? initialItems)

  useEffect(() => {
    if (!canSearchServer || !trimmedQuery) {
      return
    }

    let cancelled = false
    const timer = setTimeout(() => {
      setPendingRequests((n) => n + 1)
      const {
        serverAction: action,
        listKey: currentListKey,
        fieldName: currentFieldName,
        selectedIds: currentSelectedIds,
        take: currentTake,
        linkableFor: currentLinkableFor,
        excludeId: currentExcludeId,
      } = latestRef.current
      void action!({
        listKey: currentListKey!,
        action: 'relationshipOptions',
        field: currentFieldName!,
        search: trimmedQuery,
        selectedIds: currentSelectedIds,
        ...(currentTake === undefined ? {} : { take: currentTake }),
        ...(currentLinkableFor === undefined ? {} : { linkableFor: currentLinkableFor }),
        ...(currentExcludeId === undefined ? {} : { excludeId: currentExcludeId }),
      })
        .then((result) => {
          if (cancelled) return
          const options = extractOptions(result)
          setLiveResults({
            fieldName: currentFieldName,
            query: trimmedQuery,
            options,
            searched: reportsSearched(result),
          })
          setFetchedLabels((prev) => mergeFetchedLabels(prev, options))
        })
        .catch((error: unknown) => {
          if (cancelled) return
          console.error('Failed to search relationship options:', error)
          setLiveResults({
            fieldName: currentFieldName,
            query: trimmedQuery,
            options: [],
            searched: true,
          })
        })
        .finally(() => setPendingRequests((n) => n - 1))
    }, debounceMs)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [trimmedQuery, canSearchServer, debounceMs, fieldName])

  const loadedOpenForRef = useRef<{ fieldName: string | undefined } | null>(null)
  useEffect(() => {
    if (!loadOnOpen && reloadOnOpen) loadedOpenForRef.current = null
    if (!loadOnOpen || !canSearchServer) return
    if (loadedOpenForRef.current?.fieldName === fieldName) return
    loadedOpenForRef.current = { fieldName }

    let cancelled = false
    let settled = false
    setPendingRequests((n) => n + 1)
    const {
      serverAction: action,
      listKey: currentListKey,
      fieldName: currentFieldName,
      selectedIds: currentSelectedIds,
      take: currentTake,
      linkableFor: currentLinkableFor,
      excludeId: currentExcludeId,
    } = latestRef.current
    void action!({
      listKey: currentListKey!,
      action: 'relationshipOptions',
      field: currentFieldName!,
      selectedIds: currentSelectedIds,
      ...(currentTake === undefined ? {} : { take: currentTake }),
      ...(currentLinkableFor === undefined ? {} : { linkableFor: currentLinkableFor }),
      ...(currentExcludeId === undefined ? {} : { excludeId: currentExcludeId }),
    })
      .then((result) => {
        settled = true
        if (cancelled) return
        const options = extractOptions(result)
        setOpenResults({ fieldName: currentFieldName, options })
        setFetchedLabels((prev) => mergeFetchedLabels(prev, options))
      })
      .catch((error: unknown) => {
        settled = true
        if (loadedOpenForRef.current?.fieldName === currentFieldName) {
          loadedOpenForRef.current = null
        }
        if (cancelled) return
        console.error('Failed to load relationship options:', error)
        setOpenResults({ fieldName: currentFieldName, options: [] })
      })
      .finally(() => setPendingRequests((n) => n - 1))

    return () => {
      cancelled = true
      if (!settled && loadedOpenForRef.current?.fieldName === currentFieldName) {
        loadedOpenForRef.current = null
      }
    }
  }, [loadOnOpen, reloadOnOpen, canSearchServer, fieldName])

  const resolveLabel = (id: string) =>
    fetchedLabels.get(id) ?? initialItems.find((item) => item.id === id)?.label

  return {
    searchQuery,
    setSearchQuery: setOwnQuery,
    searchResults,
    isSearching,
    searchApplied,
    resolveLabel,
  }
}
