import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { RelationshipTableCell } from '../../src/components/RelationshipTableCell.js'
import type { RelationshipTableCellProps } from '../../src/components/RelationshipTableCell.js'
import { HIDDEN_VALUE } from '../../src/lib/hiddenValue.js'
import type { ServerActionInput } from '../../src/server/types.js'

const mockRefresh = vi.fn()
vi.mock('next/navigation.js', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: mockRefresh }),
}))

function props(overrides: Partial<RelationshipTableCellProps> = {}): RelationshipTableCellProps {
  return {
    rowId: 'p1',
    column: 'title',
    value: 'Old Title',
    field: { type: 'text' },
    basePath: '/admin',
    numeric: false,
    editable: true,
    relatedListKey: 'Post',
    serverAction: vi.fn(async () => ({ updated: true })),
    ...overrides,
  }
}

describe('RelationshipTableCell (inline cell edit, #737)', () => {
  beforeEach(() => {
    mockRefresh.mockClear()
  })

  it('renders a read-only Cell with no edit affordance when not editable', () => {
    render(<RelationshipTableCell {...props({ editable: false })} />)
    expect(screen.getByText('Old Title')).toBeInTheDocument()
    expect(document.querySelector('[data-slot="relationship-table-cell-edit-trigger"]')).toBeNull()
  })

  it('renders a read-only Cell when editable but no field component is registered', () => {
    render(<RelationshipTableCell {...props({ field: { type: 'mystery' }, value: 'x' })} />)
    expect(screen.getByText('x')).toBeInTheDocument()
    expect(document.querySelector('[data-slot="relationship-table-cell-edit-trigger"]')).toBeNull()
  })

  it('commits a single-field update through the secured context on Enter and refreshes', async () => {
    const serverAction = vi.fn(async () => ({ updated: true }))
    render(<RelationshipTableCell {...props({ serverAction })} />)
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: 'Old Title' }))
    const input = screen.getByRole('textbox')
    await user.clear(input)
    await user.type(input, 'New Title{Enter}')

    expect(serverAction).toHaveBeenCalledWith({
      listKey: 'Post',
      action: 'updateRelated',
      id: 'p1',
      field: 'title',
      value: 'New Title',
      opened: 'Old Title',
    })
    expect(screen.getByText('New Title')).toBeInTheDocument()
    expect(mockRefresh).toHaveBeenCalled()
  })

  it('reverts with a visible reason on a Silent failure (access denied / row gone)', async () => {
    const serverAction = vi.fn(async () => ({
      updated: false,
      error: 'Access denied or operation failed',
    }))
    render(<RelationshipTableCell {...props({ serverAction })} />)
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: 'Old Title' }))
    const input = screen.getByRole('textbox')
    await user.clear(input)
    await user.type(input, 'Nope{Enter}')

    expect(screen.getByRole('button', { name: 'Old Title' })).toBeInTheDocument()
    expect(screen.queryByText('Nope')).not.toBeInTheDocument()
    expect(screen.getByRole('alert').textContent).toMatch(/access denied/i)
    expect(mockRefresh).not.toHaveBeenCalled()
  })

  it('surfaces an inline field validation error and reverts', async () => {
    const serverAction = vi.fn(async () => ({
      updated: false,
      error: 'Validation failed',
      fieldErrors: { title: 'Title cannot contain the word "spam"' },
    }))
    render(<RelationshipTableCell {...props({ serverAction })} />)
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: 'Old Title' }))
    const input = screen.getByRole('textbox')
    await user.clear(input)
    await user.type(input, 'spam{Enter}')

    expect(screen.getByRole('alert').textContent).toMatch(/cannot contain the word "spam"/i)
    expect(screen.getByRole('button', { name: 'Old Title' })).toBeInTheDocument()
    expect(mockRefresh).not.toHaveBeenCalled()
  })

  it('cancels on Escape without calling the server action', async () => {
    const serverAction = vi.fn(async () => ({ updated: true }))
    render(<RelationshipTableCell {...props({ serverAction })} />)
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: 'Old Title' }))
    const input = screen.getByRole('textbox')
    await user.clear(input)
    await user.type(input, 'Discarded{Escape}')

    expect(serverAction).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Old Title' })).toBeInTheDocument()
    expect(screen.queryByText('Discarded')).not.toBeInTheDocument()
  })

  it('does not call the server action when committing an unchanged value', async () => {
    const serverAction = vi.fn(async () => ({ updated: true }))
    render(<RelationshipTableCell {...props({ serverAction })} />)
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: 'Old Title' }))
    const input = screen.getByRole('textbox')
    await user.type(input, '{Enter}')

    expect(serverAction).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Old Title' })).toBeInTheDocument()
  })

  it('renders a select value as a Badge and stays a Badge after committing (registry re-render)', async () => {
    const field = {
      type: 'select',
      options: [
        { label: 'Draft', value: 'draft', ui: { variant: 'secondary' as const } },
        { label: 'Published', value: 'published', ui: { variant: 'success' as const } },
      ],
    }
    render(<RelationshipTableCell {...props({ column: 'status', value: 'draft', field })} />)
    const trigger = screen.getByRole('button', { name: 'Draft' })
    expect(trigger.querySelector('[data-slot="cell-select"]')).not.toBeNull()
  })

  describe('invalid or partial input is never committed (#2213)', () => {
    it.each([
      ['decimal', '1.25', '9.'],
      ['bigInt', '5', '9x'],
      ['json', '{"a":1}', '{"a":'],
    ])('%s: Enter on %s with %s does not write and stays editing', async (type, start, typed) => {
      const serverAction = vi.fn(async () => ({ updated: true }))
      render(
        <RelationshipTableCell
          {...props({ column: 'f', field: { type }, value: start, serverAction })}
        />,
      )
      const user = userEvent.setup()
      await user.click(screen.getByRole('button'))
      const input = screen.getByRole('textbox')
      await user.clear(input)
      await user.type(input, typed.replace(/[{[]/g, '$&$&') + '{Enter}')

      expect(serverAction).not.toHaveBeenCalled()
      expect(
        document.querySelector('[data-slot="relationship-table-cell-editor"]'),
      ).toBeInTheDocument()
      expect(screen.getByRole('textbox')).toHaveFocus()
    })

    it('reverts visibly on blur with invalid input', async () => {
      const serverAction = vi.fn(async () => ({ updated: true }))
      render(
        <>
          <RelationshipTableCell
            {...props({ column: 'f', field: { type: 'decimal' }, value: '1.25', serverAction })}
          />
          <button>other</button>
        </>,
      )
      const user = userEvent.setup()
      await user.click(screen.getByRole('button', { name: '1.25' }))
      const input = screen.getByRole('textbox')
      await user.clear(input)
      await user.type(input, 'abc')
      await user.click(screen.getByRole('button', { name: 'other' }))

      expect(serverAction).not.toHaveBeenCalled()
      expect(screen.getByRole('alert')).toBeInTheDocument()
      expect(screen.getByText('1.25')).toBeInTheDocument()
    })

    it('commits a select pick made with Enter', async () => {
      const serverAction = vi.fn(async () => ({ updated: true }))
      render(
        <RelationshipTableCell
          {...props({
            column: 'status',
            value: 'draft',
            field: {
              type: 'select',
              options: [
                { label: 'Draft', value: 'draft' },
                { label: 'Published', value: 'published' },
              ],
            },
            serverAction,
          })}
        />,
      )
      const user = userEvent.setup()
      await user.click(screen.getByRole('button'))
      await user.click(screen.getByRole('combobox'))
      await user.keyboard('{ArrowDown}{Enter}')
      expect(serverAction).toHaveBeenCalledWith(expect.objectContaining({ value: 'published' }))
    })
  })

  describe('when someone else changed the cell since it was opened', () => {
    const conflict = (theirs: string) => ({
      updated: false,
      error: 'Someone else changed this record since you opened it, so nothing was saved.',
      changed: { title: theirs },
    })

    function answering(...answers: unknown[]) {
      return vi.fn(async (_input: ServerActionInput): Promise<unknown> => answers.shift())
    }

    async function edit(from: string, to: string) {
      await userEvent.click(screen.getByRole('button', { name: from }))
      const input = screen.getByRole('textbox')
      await userEvent.clear(input)
      await userEvent.type(input, `${to}{Enter}`)
    }

    it('shows both values and keeps what is stored until one is picked', async () => {
      const serverAction = answering(conflict('Theirs'))
      render(<RelationshipTableCell {...props({ serverAction })} />)

      await edit('Old Title', 'Mine')

      const dialog = await screen.findByRole('dialog', { name: 'This record changed' })
      expect(within(dialog).getByText('Mine')).toBeInTheDocument()
      expect(within(dialog).getByText('Theirs')).toBeInTheDocument()
      expect(serverAction).toHaveBeenCalledTimes(1)
    })

    it('saves mine over the value it just showed', async () => {
      const serverAction = answering(conflict('Theirs'), {
        updated: true,
        saved: { title: 'Mine' },
      })
      render(<RelationshipTableCell {...props({ serverAction })} />)

      await edit('Old Title', 'Mine')
      await userEvent.click(await screen.findByRole('button', { name: 'Save' }))

      expect(await screen.findByRole('button', { name: 'Mine' })).toBeInTheDocument()
      expect(serverAction).toHaveBeenLastCalledWith(
        expect.objectContaining({ value: 'Mine', opened: 'Theirs' }),
      )
    })

    it('asks again when it changed once more', async () => {
      const serverAction = answering(conflict('Theirs'), conflict('Newer'))
      render(<RelationshipTableCell {...props({ serverAction })} />)

      await edit('Old Title', 'Mine')
      await userEvent.click(await screen.findByRole('button', { name: 'Save' }))

      expect(await screen.findByText('Newer')).toBeInTheDocument()
    })

    it('shows theirs without writing when theirs is picked', async () => {
      const serverAction = answering(conflict('Theirs'))
      render(<RelationshipTableCell {...props({ serverAction })} />)

      await edit('Old Title', 'Mine')
      await userEvent.click(await screen.findByRole('radio', { name: 'Saved now' }))
      await userEvent.click(screen.getByRole('button', { name: 'Save' }))

      const trigger = await screen.findByRole('button', { name: 'Theirs' })
      await waitFor(() => expect(trigger).toHaveFocus())
      expect(serverAction).toHaveBeenCalledTimes(1)
    })

    it('goes back to the edit with what was typed', async () => {
      const serverAction = answering(conflict('Theirs'), conflict('Theirs'))
      render(<RelationshipTableCell {...props({ serverAction })} />)

      await edit('Old Title', 'Mine')
      await userEvent.click(await screen.findByRole('button', { name: 'Keep editing' }))

      const input = await screen.findByRole('textbox')
      await waitFor(() => expect(input).toHaveFocus())
      expect(input).toHaveValue('Mine')

      await userEvent.type(input, '{Enter}')
      expect(await screen.findByRole('dialog')).toBeInTheDocument()
      expect(serverAction).toHaveBeenLastCalledWith(
        expect.objectContaining({ value: 'Mine', opened: 'Old Title' }),
      )
    })

    it('never opens the row behind the dialog', async () => {
      const openRow = vi.fn()
      render(
        <div onClick={openRow}>
          <RelationshipTableCell {...props({ serverAction: answering(conflict('Theirs')) })} />
        </div>,
      )

      await edit('Old Title', 'Mine')
      await userEvent.click(await screen.findByRole('radio', { name: 'Saved now' }))
      await userEvent.click(screen.getByRole('button', { name: 'Save' }))

      expect(openRow).not.toHaveBeenCalled()
    })

    it('opens the next edit from what the last one stored', async () => {
      const serverAction = answering(
        { updated: true, saved: { title: 'trimmed' } },
        { updated: true, saved: { title: 'again' } },
      )
      render(<RelationshipTableCell {...props({ serverAction })} />)

      await edit('Old Title', ' trimmed ')
      await screen.findByRole('button', { name: 'trimmed' })
      await edit('trimmed', 'again')

      expect(serverAction).toHaveBeenLastCalledWith(expect.objectContaining({ opened: 'trimmed' }))
    })

    it('compares with what the cell opened with when the table refreshes under the edit', async () => {
      const serverAction = answering(conflict('Theirs'))
      const { rerender } = render(<RelationshipTableCell {...props({ serverAction })} />)
      await userEvent.click(screen.getByRole('button', { name: 'Old Title' }))
      rerender(<RelationshipTableCell {...props({ serverAction, value: 'Theirs' })} />)

      await userEvent.type(screen.getByRole('textbox'), '!{Enter}')

      expect(serverAction).toHaveBeenLastCalledWith(
        expect.objectContaining({ value: 'Old Title!', opened: 'Old Title' }),
      )
    })

    it('writes nothing for an untouched edit the table refreshed under', async () => {
      const serverAction = answering()
      const { rerender } = render(<RelationshipTableCell {...props({ serverAction })} />)
      await userEvent.click(screen.getByRole('button', { name: 'Old Title' }))
      rerender(<RelationshipTableCell {...props({ serverAction, value: 'Theirs' })} />)

      await userEvent.type(screen.getByRole('textbox'), '{Enter}')

      expect(serverAction).not.toHaveBeenCalled()
      expect(screen.getByRole('button', { name: 'Theirs' })).toBeInTheDocument()
    })

    it('sends nothing to compare for a value the session may not see', async () => {
      const serverAction = answering({ updated: true, saved: {} })
      render(<RelationshipTableCell {...props({ serverAction, value: HIDDEN_VALUE })} />)

      await userEvent.click(screen.getByRole('button'))
      await userEvent.type(screen.getByRole('textbox'), 'Mine{Enter}')

      expect(serverAction.mock.calls[0][0]).not.toHaveProperty('opened')
    })
  })
})
