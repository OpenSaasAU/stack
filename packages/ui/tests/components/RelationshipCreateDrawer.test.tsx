import { describe, it, expect, vi, beforeEach } from 'vitest'
import type * as React from 'react'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  RelationshipCreateDrawer,
  buildOptimisticRow,
} from '../../src/components/RelationshipCreateDrawer.js'
import type { RelationshipCreateDrawerProps } from '../../src/components/RelationshipCreateDrawer.js'

const mockPush = vi.fn()
const mockRefresh = vi.fn()
vi.mock('next/navigation.js', () => ({
  useRouter: () => ({ push: mockPush, refresh: mockRefresh }),
}))

function baseProps(): RelationshipCreateDrawerProps {
  return {
    relatedListKey: 'Post',
    title: 'Post',
    fields: {
      title: { type: 'text', validation: { isRequired: true } },
      slug: { type: 'text', validation: { isRequired: true } },
    },
    relationshipData: {},
    backReferenceField: 'author',
    parentId: 'u1',
    basePath: '/admin',
    serverAction: vi.fn(async () => ({ created: true, id: 'p1' })),
  }
}

describe('RelationshipCreateDrawer', () => {
  beforeEach(() => {
    mockPush.mockClear()
    mockRefresh.mockClear()
  })

  it('shows an "+ Add" control and no drawer until opened', () => {
    render(<RelationshipCreateDrawer {...baseProps()} />)
    expect(screen.getByRole('button', { name: /add post/i })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('opens a drawer hosting the create form, including required non-column fields', async () => {
    render(<RelationshipCreateDrawer {...baseProps()} />)
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: /add post/i }))

    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByLabelText(/title/i)).toBeInTheDocument()
    expect(within(dialog).getByLabelText(/slug/i)).toBeInTheDocument()
  })

  it('creates the row pre-linked to the parent, then closes and refreshes', async () => {
    const serverAction = vi.fn(async () => ({ created: true, id: 'p1' }))
    render(<RelationshipCreateDrawer {...baseProps()} serverAction={serverAction} />)
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: /add post/i }))
    const dialog = screen.getByRole('dialog')
    await user.type(within(dialog).getByLabelText(/title/i), 'Hello')
    await user.type(within(dialog).getByLabelText(/slug/i), 'hello')
    await user.click(within(dialog).getByRole('button', { name: 'Create' }))

    expect(serverAction).toHaveBeenCalledWith({
      listKey: 'Post',
      action: 'createRelated',
      data: { title: 'Hello', slug: 'hello' },
      field: 'author',
      parentId: 'u1',
    })
    expect(mockRefresh).toHaveBeenCalled()
    expect(mockPush).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('creates without submitting the form it was opened from', async () => {
    const outerSubmit = vi.fn((event: React.FormEvent) => event.preventDefault())
    const serverAction = vi.fn(async () => ({ created: true, id: 'p1' }))
    render(
      <form onSubmit={outerSubmit}>
        <RelationshipCreateDrawer {...baseProps()} serverAction={serverAction} />
      </form>,
    )
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: /add post/i }))
    const dialog = screen.getByRole('dialog')
    await user.type(within(dialog).getByLabelText(/title/i), 'Hello')
    await user.type(within(dialog).getByLabelText(/slug/i), 'hello')
    await user.click(within(dialog).getByRole('button', { name: 'Create' }))

    expect(serverAction).toHaveBeenCalledTimes(1)
    expect(outerSubmit).not.toHaveBeenCalled()
  })

  it('reports an optimistic row (id + submitted scalars) before refreshing (#1376)', async () => {
    const serverAction = vi.fn(async () => ({ created: true, id: 'p1' }))
    const onRowCreated = vi.fn()
    render(
      <RelationshipCreateDrawer
        {...baseProps()}
        serverAction={serverAction}
        onRowCreated={onRowCreated}
      />,
    )
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: /add post/i }))
    const dialog = screen.getByRole('dialog')
    await user.type(within(dialog).getByLabelText(/title/i), 'Hello')
    await user.type(within(dialog).getByLabelText(/slug/i), 'hello')
    await user.click(within(dialog).getByRole('button', { name: 'Create' }))

    expect(onRowCreated).toHaveBeenCalledWith({ id: 'p1', title: 'Hello', slug: 'hello' })
    expect(onRowCreated.mock.invocationCallOrder[0]).toBeLessThan(
      mockRefresh.mock.invocationCallOrder[0],
    )
  })

  it('buildOptimisticRow omits a relationship field (no { id, label } to show)', () => {
    const fields: Record<string, RelationshipCreateDrawerProps['fields'][string]> = {
      title: { type: 'text' },
      category: { type: 'relationship', many: false, ref: 'Category' },
    }
    const row = buildOptimisticRow(
      fields,
      { title: 'Hello', category: { connect: { id: 'c1' } } },
      'p1',
    )
    expect(row).toEqual({ id: 'p1', title: 'Hello' })
    expect(row).not.toHaveProperty('category')
  })

  it('keeps the drawer open and shows the reason on a create denial (Silent failure)', async () => {
    const serverAction = vi.fn(async () => ({
      created: false,
      error: 'Access denied or create failed',
    }))
    render(<RelationshipCreateDrawer {...baseProps()} serverAction={serverAction} />)
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: /add post/i }))
    const dialog = screen.getByRole('dialog')
    await user.type(within(dialog).getByLabelText(/title/i), 'Hello')
    await user.type(within(dialog).getByLabelText(/slug/i), 'hello')
    await user.click(within(dialog).getByRole('button', { name: 'Create' }))

    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByRole('alert').textContent).toMatch(/access denied/i)
    expect(mockRefresh).not.toHaveBeenCalled()
  })

  it('surfaces per-field errors returned by the create in the drawer', async () => {
    const serverAction = vi.fn(async () => ({
      created: false,
      error: 'Title must be unique. The value you entered is already in use.',
      fieldErrors: { title: 'This title is already in use' },
    }))
    render(<RelationshipCreateDrawer {...baseProps()} serverAction={serverAction} />)
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: /add post/i }))
    const dialog = screen.getByRole('dialog')
    await user.type(within(dialog).getByLabelText(/title/i), 'Dup')
    await user.type(within(dialog).getByLabelText(/slug/i), 'dup')
    await user.click(within(dialog).getByRole('button', { name: 'Create' }))

    expect(screen.getByText('This title is already in use')).toBeInTheDocument()
    expect(mockRefresh).not.toHaveBeenCalled()
  })
})
