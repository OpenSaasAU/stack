import { describe, it, expect, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ListViewClient, type ListViewClientProps } from '../../src/components/ListViewClient.js'
import { RelationshipTableCell } from '../../src/components/RelationshipTableCell.js'

vi.mock('next/navigation.js', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/admin/post',
}))

const props: ListViewClientProps = {
  items: [
    { id: '1', title: 'First', status: 'draft' },
    { id: '2', title: 'Second', status: 'draft' },
  ],
  fieldTypes: { title: 'text', status: 'select' },
  relationshipRefs: {},
  columns: ['title', 'status'],
  availableColumns: ['title', 'status'],
  defaultColumns: ['title', 'status'],
  sortableFields: { title: true, status: true },
  listKey: 'Post',
  urlKey: 'post',
  basePath: '/admin',
  page: 1,
  pageSize: 50,
  total: 2,
  labelColumn: 'title',
  canDelete: true,
  filterSuggestions: [
    { field: 'title', operators: ['eq'], freeText: true, valueSource: { kind: 'none' } },
    {
      field: 'status',
      operators: ['eq'],
      freeText: false,
      valueSource: {
        kind: 'enum',
        options: [
          { value: 'draft', label: 'Draft' },
          { value: 'published', label: 'Published' },
        ],
      },
    },
  ],
}

const filterInput = () => screen.getByRole('combobox', { name: 'Filter post' })

describe('keyboard focus in the list view never drops to <body> (#2860)', () => {
  it('stays on the connector after switching and to or', async () => {
    const user = userEvent.setup()
    render(<ListViewClient {...props} search="status:draft title:first" />)

    await user.click(screen.getByRole('button', { name: /^Change and to or between / }))

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^Change or to and between / })).toHaveFocus(),
    )
  })

  it('lands on the filter after removing a filter to see more rows', async () => {
    const user = userEvent.setup()
    const { rerender } = render(
      <ListViewClient
        {...props}
        items={[]}
        total={0}
        search="status:draft title:first"
        filterRemoval={{
          search: 'status:draft title:first',
          query: 'status:draft',
          sentence: 'Title is first',
          rows: 3,
        }}
      />,
    )

    await user.click(screen.getByRole('button', { name: /^Remove “Title is first” to see/ }))
    rerender(<ListViewClient {...props} search="status:draft" />)

    await waitFor(() => expect(filterInput()).toHaveFocus())
  })

  it('lands on the filter after picking a value from a column funnel', async () => {
    const user = userEvent.setup()
    render(<ListViewClient {...props} />)

    await user.click(screen.getByRole('button', { name: 'Filter by Status' }))
    await user.click(screen.getByRole('option', { name: 'Published' }))

    await waitFor(() => expect(filterInput()).toHaveFocus())
  })

  it('lands on the filter without opening it, so the next funnel stages its field', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<ListViewClient {...props} />)

    await user.click(screen.getAllByRole('button', { name: 'Filter to Status is Draft' })[0]!)
    rerender(<ListViewClient {...props} items={[]} total={0} search="status:draft" />)
    await waitFor(() => expect(filterInput()).toHaveFocus())
    expect(filterInput()).toHaveAttribute('aria-expanded', 'false')

    await user.click(screen.getByRole('button', { name: 'Filter by Title' }))
    await waitFor(() =>
      expect(document.querySelector('[data-slot="filter-builder-draft"]')).toHaveTextContent(
        'Title',
      ),
    )
  })

  it('lands on select-all after clearing the selection', async () => {
    const user = userEvent.setup()
    render(<ListViewClient {...props} />)

    await user.click(screen.getByRole('checkbox', { name: 'Select First' }))
    await user.click(
      within(screen.getByRole('toolbar', { name: 'Selection actions' })).getByRole('button', {
        name: /^Clear/,
      }),
    )

    await waitFor(() =>
      expect(screen.getByRole('checkbox', { name: 'Select all rows on this page' })).toHaveFocus(),
    )
  })

  it('lands on the selection status dismiss button after a bulk action', async () => {
    const user = userEvent.setup()
    const serverAction = vi.fn(async () => ({ success: true, message: 'Published 1' }))
    render(
      <ListViewClient
        {...props}
        serverAction={serverAction}
        bulkActions={[{ key: 'publish', label: 'Publish' }]}
      />,
    )

    await user.click(screen.getByRole('checkbox', { name: 'Select First' }))
    await user.click(
      within(screen.getByRole('toolbar', { name: 'Selection actions' })).getByRole('button', {
        name: 'Publish',
      }),
    )

    await waitFor(() => expect(serverAction).toHaveBeenCalled())
    await waitFor(() =>
      expect(document.activeElement).toBe(
        document.querySelector('[data-slot="selection-status-dismiss"]'),
      ),
    )
    expect(document.activeElement).not.toBe(document.body)
  })
})

describe('an inline cell edit returns focus to its cell (#2860)', () => {
  const cell = (serverAction = vi.fn(async () => ({ updated: true }))) => (
    <RelationshipTableCell
      rowId="p1"
      column="title"
      value="Old Title"
      field={{ type: 'text' }}
      basePath="/admin"
      numeric={false}
      editable
      relatedListKey="Post"
      serverAction={serverAction}
    />
  )

  it('after committing with Enter', async () => {
    const user = userEvent.setup()
    render(cell())

    await user.click(screen.getByRole('button', { name: 'Old Title' }))
    await user.type(screen.getByRole('textbox'), ' new{Enter}')

    await waitFor(() => expect(screen.getByRole('button', { name: 'Old Title new' })).toHaveFocus())
  })

  it('after cancelling with Escape', async () => {
    const user = userEvent.setup()
    render(cell())

    await user.click(screen.getByRole('button', { name: 'Old Title' }))
    await user.keyboard('{Escape}')

    await waitFor(() => expect(screen.getByRole('button', { name: 'Old Title' })).toHaveFocus())
  })

  it('leaves focus where the user moved it when the edit commits on blur', async () => {
    const user = userEvent.setup()
    render(
      <>
        {cell()}
        <button type="button">elsewhere</button>
      </>,
    )

    await user.click(screen.getByRole('button', { name: 'Old Title' }))
    await user.type(screen.getByRole('textbox'), ' new')
    await user.click(screen.getByRole('button', { name: 'elsewhere' }))

    await waitFor(() => expect(screen.getByRole('button', { name: 'elsewhere' })).toHaveFocus())
  })
})
