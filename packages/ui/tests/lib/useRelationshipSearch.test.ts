import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useRelationshipSearch } from '../../src/lib/useRelationshipSearch.js'
import type { ServerActionInput } from '../../src/server/types.js'

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('useRelationshipSearch — loadOnOpen (#1365)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('stays "searching" until BOTH the open-fetch and an overlapping debounced search settle', async () => {
    const openFetch = deferred<unknown>()
    const searchFetch = deferred<unknown>()
    const serverAction = vi.fn((input: ServerActionInput) =>
      'search' in input && input.search ? searchFetch.promise : openFetch.promise,
    )

    const { result, rerender } = renderHook(
      (props: { loadOnOpen: boolean }) =>
        useRelationshipSearch({
          initialItems: [],
          listKey: 'Post',
          fieldName: 'author',
          serverAction,
          loadOnOpen: props.loadOnOpen,
        }),
      { initialProps: { loadOnOpen: false } },
    )

    rerender({ loadOnOpen: true })
    expect(result.current.isSearching).toBe(true)

    act(() => result.current.setSearchQuery('be'))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300)
    })
    expect(serverAction).toHaveBeenCalledTimes(2)
    expect(result.current.isSearching).toBe(true)

    await act(async () => {
      openFetch.resolve({ options: [{ id: 'p1', label: 'Owned' }] })
    })
    expect(result.current.isSearching).toBe(true)

    await act(async () => {
      searchFetch.resolve({ options: [{ id: 'p2', label: 'Beta' }] })
    })
    expect(result.current.isSearching).toBe(false)
    expect(result.current.searchResults).toEqual([{ id: 'p2', label: 'Beta' }])
  })

  it('retries the open-fetch on the next open after a failure, rather than staying empty forever', async () => {
    const serverAction = vi
      .fn()
      .mockRejectedValueOnce(new Error('network error'))
      .mockResolvedValueOnce({ options: [{ id: 'p1', label: 'Owned' }] })
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})

    const { result, rerender } = renderHook(
      (props: { loadOnOpen: boolean }) =>
        useRelationshipSearch({
          initialItems: [],
          listKey: 'Post',
          fieldName: 'author',
          serverAction,
          loadOnOpen: props.loadOnOpen,
        }),
      { initialProps: { loadOnOpen: false } },
    )

    rerender({ loadOnOpen: true })
    await act(async () => {})
    expect(serverAction).toHaveBeenCalledTimes(1)
    expect(result.current.searchResults).toEqual([])

    rerender({ loadOnOpen: false })
    rerender({ loadOnOpen: true })
    await act(async () => {})

    expect(serverAction).toHaveBeenCalledTimes(2)
    expect(result.current.searchResults).toEqual([{ id: 'p1', label: 'Owned' }])

    consoleError.mockRestore()
  })
})

describe('useRelationshipSearch — a caller-owned query over a changing field', () => {
  it('loads each field its own window, passes take, and reports whether the search applied', async () => {
    const serverAction = vi.fn(async (input: ServerActionInput) => {
      if (input.action !== 'relationshipOptions') return {}
      const search = input.search ?? ''
      return {
        options: [{ id: `${input.field}-1`, label: `${input.field} ${search}`.trim() }],
        searched: input.field === 'author' && search !== '',
      }
    })

    const { result, rerender } = renderHook(
      (props: { fieldName: string; query: string }) =>
        useRelationshipSearch({
          initialItems: [],
          listKey: 'Post',
          fieldName: props.fieldName,
          serverAction,
          loadOnOpen: true,
          query: props.query,
          take: 10,
          debounceMs: 0,
        }),
      { initialProps: { fieldName: 'author', query: '' } },
    )
    await act(async () => {})
    expect(result.current.searchResults).toEqual([{ id: 'author-1', label: 'author' }])
    expect(serverAction).toHaveBeenLastCalledWith(expect.objectContaining({ take: 10 }))

    rerender({ fieldName: 'editor', query: '' })
    expect(result.current.searchResults).toEqual([])
    await act(async () => {})
    expect(result.current.searchResults).toEqual([{ id: 'editor-1', label: 'editor' }])

    rerender({ fieldName: 'editor', query: 'ada' })
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(result.current.searchResults).toEqual([{ id: 'editor-1', label: 'editor ada' }])
    expect(result.current.searchApplied).toBe(false)

    rerender({ fieldName: 'author', query: 'ada' })
    expect(result.current.searchResults).toEqual([])
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(result.current.searchResults).toEqual([{ id: 'author-1', label: 'author ada' }])
    expect(result.current.searchApplied).toBe(true)
  })
})

describe('useRelationshipSearch between typing and the reply', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('is searching from the first keystroke, so Enter cannot pick from the last results', () => {
    const { result } = renderHook(() =>
      useRelationshipSearch({
        initialItems: [{ id: 'p1', label: 'Owned' }],
        listKey: 'Post',
        fieldName: 'author',
        serverAction: vi.fn(async () => ({ options: [] })),
      }),
    )
    expect(result.current.isSearching).toBe(false)

    act(() => result.current.setSearchQuery('be'))

    expect(result.current.isSearching).toBe(true)
  })
})
