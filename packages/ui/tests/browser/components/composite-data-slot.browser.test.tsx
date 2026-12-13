import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, cleanup } from '@testing-library/react'

import { DeleteButton } from '../../../src/components/standalone/DeleteButton.js'
import { Badge } from '../../../src/primitives/badge.js'

vi.mock('next/navigation.js', () => ({ unstable_rethrow: () => {} }))

afterEach(() => cleanup())

const requireSlot = (name: string): HTMLElement => {
  const node = document.body.querySelector(`[data-slot="${name}"]`)
  if (!(node instanceof HTMLElement)) {
    throw new Error(`Expected a rendered element for data-slot="${name}"`)
  }
  return node
}

describe('status/composite plain-CSS override via [data-slot] (no Tailwind pipeline)', () => {
  it('restyles a status Badge and a DeleteButton trigger from a plain stylesheet', () => {
    const style = document.createElement('style')
    style.setAttribute('data-test', 'status-plain-css')
    style.textContent = `
      [data-slot="badge"] { background-color: rgb(10, 11, 12); }
      [data-slot="button"] { background-color: rgb(13, 14, 15); }
    `
    document.head.appendChild(style)

    try {
      render(
        <div>
          <Badge variant="success">Published</Badge>
          <DeleteButton
            onDelete={async () => ({ success: true })}
            classNames={{ button: 'delete-button' }}
          />
        </div>,
      )

      expect(getComputedStyle(requireSlot('badge')).backgroundColor).toBe('rgb(10, 11, 12)')
      const deleteButton = requireSlot('button')
      expect(getComputedStyle(deleteButton).backgroundColor).toBe('rgb(13, 14, 15)')
      expect(deleteButton).toHaveClass('delete-button')
    } finally {
      style.remove()
    }
  })
})
