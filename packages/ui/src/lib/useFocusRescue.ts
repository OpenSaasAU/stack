'use client'

import { useEffect, useRef, type RefObject } from 'react'

function focusLost(lastFocused: HTMLElement | null): boolean {
  if (lastFocused === null || lastFocused.isConnected) return false
  const active = document.activeElement
  return active === null || active === document.body
}

/**
 * Moves focus to `landing()` when the element focused inside `container` is
 * removed from the page and focus falls to `<body>`, as when a row's remove
 * button, a selection bar or a filter chip unmounts under the keyboard. It also
 * runs when a portaled dialog that held focus closes after that element went.
 * Falls back to `container` itself, which should carry `tabIndex={-1}`.
 */
export function useFocusRescue(
  container: RefObject<HTMLElement | null>,
  landing: () => HTMLElement | null = () => null,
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
    const observer = new MutationObserver(() => {
      if (!focusLost(lastFocused)) return
      lastFocused = null
      const target = landingRef.current() ?? root
      target.focus()
    })

    root.addEventListener('focusin', onFocusIn)
    observer.observe(root, { childList: true, subtree: true })
    observer.observe(document.body, { childList: true })
    return () => {
      root.removeEventListener('focusin', onFocusIn)
      observer.disconnect()
    }
  }, [container])
}
