import { describe, expect, it } from 'vitest'
import * as React from 'react'
import { createPortal } from 'react-dom'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useFocusRescue } from '../../src/lib/useFocusRescue.js'

function Rows({ withLanding }: { withLanding: boolean }) {
  const root = React.useRef<HTMLDivElement>(null)
  const [rows, setRows] = React.useState(['a', 'b'])
  useFocusRescue(root, () =>
    withLanding ? (root.current?.querySelector<HTMLElement>('[data-landing]') ?? null) : null,
  )
  return (
    <div ref={root} tabIndex={-1} data-testid="root">
      {rows.map((row) => (
        <button key={row} type="button" onClick={() => setRows(rows.filter((r) => r !== row))}>
          Remove {row}
        </button>
      ))}
      {withLanding && (
        <button type="button" data-landing>
          Undo
        </button>
      )}
    </div>
  )
}

function ConfirmedRows() {
  const root = React.useRef<HTMLDivElement>(null)
  const [rows, setRows] = React.useState(['a', 'b'])
  const [confirming, setConfirming] = React.useState<string | null>(null)
  useFocusRescue(root)
  return (
    <>
      <div ref={root} tabIndex={-1} data-testid="root">
        {rows.map((row) => (
          <button key={row} type="button" onClick={() => setConfirming(row)}>
            Delete {row}
          </button>
        ))}
      </div>
      {confirming !== null &&
        createPortal(
          <div role="dialog">
            <button type="button" onClick={() => setRows(rows.filter((r) => r !== confirming))}>
              Confirm
            </button>
            <button type="button" onClick={() => setConfirming(null)}>
              Close
            </button>
          </div>,
          document.body,
        )}
    </>
  )
}

function ListedRows({ rows }: { rows: string[] }) {
  const root = React.useRef<HTMLDivElement>(null)
  useFocusRescue(root)
  return (
    <div ref={root} tabIndex={-1} data-testid="root">
      {rows.map((row) => (
        <button key={row} type="button">
          Edit {row}
        </button>
      ))}
    </div>
  )
}

describe('useFocusRescue', () => {
  it('moves focus to the landing when the focused control unmounts', async () => {
    const user = userEvent.setup()
    render(<Rows withLanding />)

    await user.click(screen.getByRole('button', { name: 'Remove a' }))

    await waitFor(() => expect(screen.getByRole('button', { name: 'Undo' })).toHaveFocus())
  })

  it('falls back to the container when there is no landing', async () => {
    const user = userEvent.setup()
    render(<Rows withLanding={false} />)

    await user.click(screen.getByRole('button', { name: 'Remove a' }))

    await waitFor(() => expect(screen.getByTestId('root')).toHaveFocus())
  })

  it('rescues focus when a portaled dialog closes after its opener unmounted', async () => {
    const user = userEvent.setup()
    render(<ConfirmedRows />)

    await user.click(screen.getByRole('button', { name: 'Delete a' }))
    await user.click(screen.getByRole('button', { name: 'Confirm' }))
    await user.click(screen.getByRole('button', { name: 'Close' }))

    await waitFor(() => expect(screen.getByTestId('root')).toHaveFocus())
  })

  it('leaves focus alone when the user had already left before the control unmounted', async () => {
    const { rerender } = render(<ListedRows rows={['a', 'b']} />)
    const control = screen.getByRole('button', { name: 'Edit a' })
    control.focus()
    control.blur()
    await Promise.resolve()

    rerender(<ListedRows rows={['b']} />)
    await new Promise((resolve) => setTimeout(resolve, 20))

    expect(document.body).toHaveFocus()
  })
})
