'use client'

import { useEffect, useRef, type RefObject } from 'react'

function focusLost(lastFocused: HTMLElement | null): boolean {
  if (lastFocused === null || lastFocused.isConnected) return false
  const active = document.activeElement
  return active === null || active === document.body
}

/**
 * Moves focus to `landing(lost)` when the element focused inside `container` is
 * removed from the page and focus falls to `<body>`, as when a row's remove
 * button, a selection bar or a filter chip unmounts under the keyboard. It also
 * runs when a portaled dialog that held focus closes after that element went.
 * Focus the user moved to `<body>` themselves is left there.
 * Falls back to `container` itself, which should carry `tabIndex={-1}`.
 */
export function useFocusRescue(
  container: RefObject<HTMLElement | null>,
  landing: (lost: HTMLElement) => HTMLElement | null = () => null,
): void {
  const landingRef = useRef(landing)
  useEffect(() => {
    landingRef.current = landing
  })

  useEffect(() => {
    const root = container.current
    if (!root) return
    let lastFocused: HTMLElement | null = null

    const onFocusIn = (event: FocusEvent) => {
      if (event.target instanceof HTMLElement) lastFocused = event.target
    }
    const onFocusOut = (event: FocusEvent) => {
      const left = event.target
      if (event.relatedTarget !== null || !(left instanceof HTMLElement)) return
      queueMicrotask(() => {
        if (lastFocused === left && left.isConnected) lastFocused = null
      })
    }
    const observer = new MutationObserver(() => {
      const lost = lastFocused
      if (lost === null || !focusLost(lost)) return
      lastFocused = null
      const target = landingRef.current(lost) ?? root
      target.focus()
    })

    root.addEventListener('focusin', onFocusIn)
    root.addEventListener('focusout', onFocusOut)
    observer.observe(root, { childList: true, subtree: true })
    observer.observe(document.body, { childList: true })
    return () => {
      root.removeEventListener('focusin', onFocusIn)
      root.removeEventListener('focusout', onFocusOut)
      observer.disconnect()
    }
  }, [container])
}
