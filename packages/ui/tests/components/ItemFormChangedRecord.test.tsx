import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as React from 'react'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { password, relationship, text } from '@opensaas/stack-core/fields'
import { ItemFormClient, type ItemFormClientProps } from '../../src/components/ItemFormClient.js'
import { HIDDEN_VALUE } from '../../src/lib/hiddenValue.js'
import { projectFieldConfigs } from '../../src/lib/serializeFieldConfig.js'
import type { ServerActionInput } from '../../src/server/types.js'

const push = vi.fn()
const refresh = vi.fn()
vi.mock('next/navigation.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation.js')>()),
  useRouter: () => ({ push, refresh }),
  usePathname: () => '/admin/post/p1',
}))

type Action = (input: ServerActionInput) => Promise<unknown>

const CHANGED = 'Someone else changed this record since you opened it, so nothing was saved.'

const fields = projectFieldConfigs({
  title: text(),
  body: text(),
  author: relationship({ ref: 'User' }),
})

function renderForm(serverAction: Action, props: Partial<ItemFormClientProps> = {}) {
  return render(
    <ItemFormClient
      listKey="Post"
      urlKey="post"
      mode="edit"
      fields={fields}
      initialData={{ title: 'Opened', body: 'Same', author: 'u1' }}
      relationshipData={{ author: [{ id: 'u1', label: 'Ada' }] }}
      itemId="p1"
      basePath="/admin"
      serverAction={serverAction}
      {...props}
    />,
  )
}

async function change(label: string, to: string) {
  const input = screen.getByLabelText(label)
  await userEvent.clear(input)
  await userEvent.type(input, to)
}

const save = () => userEvent.click(screen.getByRole('button', { name: 'Save' }))
const updates = (action: ReturnType<typeof vi.fn<Action>>) =>
  action.mock.calls.map(([input]) => input).filter((input) => input.action === 'update')

function answering(...answers: unknown[]) {
  return vi.fn<Action>(async (input) =>
    input.action === 'update' ? answers.shift() : { options: [], searched: false },
  )
}

const saved = (values: Record<string, unknown>) => ({
  success: true,
  data: { id: 'p1', saved: values },
})
const refused = (changed: Record<string, unknown>) => ({ success: false, error: CHANGED, changed })

beforeEach(() => {
  push.mockClear()
  refresh.mockClear()
  window.sessionStorage.clear()
})

describe('saving a record someone else may have changed', () => {
  it('sends what the edited fields opened with', async () => {
    const action = answering(saved({ title: 'Mine' }))
    renderForm(action)

    await change('Title', 'Mine')
    await save()

    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(updates(action)).toEqual([
      expect.objectContaining({ data: { title: 'Mine' }, opened: { title: 'Opened' } }),
    ])
  })

  it('opens the next save from what the last one stored', async () => {
    const action = answering(saved({ title: 'mine' }), saved({ title: 'again' }))
    renderForm(action)

    await change('Title', 'Mine')
    await save()
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1))
    await change('Title', 'Again')
    await save()

    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(2))
    expect(updates(action)[1]).toMatchObject({ opened: { title: 'mine' } })
  })

  it('says nothing of a hidden value or a password', async () => {
    const action = answering(saved({}))
    renderForm(action, {
      fields: projectFieldConfigs({ secret: text(), key: password() }),
      initialData: { secret: HIDDEN_VALUE, key: { isSet: true } },
    })

    await userEvent.click(screen.getByRole('button', { name: /Replace/ }))
    await userEvent.type(screen.getByLabelText('Secret'), 'new')
    await save()

    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(updates(action)[0]).toMatchObject({ data: { secret: 'new' }, opened: {} })
  })

  it('shows both values and saves the one the person keeps', async () => {
    const action = answering(refused({ title: 'Theirs' }), saved({ title: 'Mine' }))
    renderForm(action)

    await change('Title', 'Mine')
    await save()

    const dialog = await screen.findByRole('dialog', { name: 'This record changed' })
    const title = within(dialog).getByRole('group', { name: 'Title' })
    expect(within(title).getByText('Mine')).toBeInTheDocument()
    expect(within(title).getByText('Theirs')).toBeInTheDocument()
    expect(within(title).getByRole('radio', { name: 'Your change' })).toBeChecked()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(updates(action)[1]).toMatchObject({
      data: { title: 'Mine' },
      opened: { title: 'Theirs' },
    })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('leaves the saved value alone when the person picks it, and saves the rest', async () => {
    const action = answering(refused({ title: 'Theirs' }), saved({ body: 'New' }))
    renderForm(action)

    await change('Title', 'Mine')
    await change('Body', 'New')
    await save()
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).queryByRole('group', { name: 'Body' })).not.toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Saved now' }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(updates(action)[1]).toMatchObject({ data: { body: 'New' }, opened: { body: 'Same' } })
    expect(screen.getByLabelText('Title')).toHaveValue('Theirs')
  })

  it('asks again when the record changes once more', async () => {
    const action = answering(refused({ title: 'Theirs' }), refused({ title: 'Theirs again' }))
    renderForm(action)

    await change('Title', 'Mine')
    await save()
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Save' }),
    )

    expect(await screen.findByText('Theirs again')).toBeInTheDocument()
  })

  it('keeps the edits and says nothing was saved when the person goes back', async () => {
    const action = answering(refused({ title: 'Theirs' }))
    renderForm(action)

    await change('Title', 'Mine')
    await save()
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Keep editing' }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(CHANGED)
    expect(screen.getByRole('alert')).toHaveFocus()
    expect(screen.getByLabelText('Title')).toHaveValue('Mine')
    expect(updates(action)).toHaveLength(1)
  })

  it('names the record a relationship now points at', async () => {
    const action = vi.fn<Action>(async (input) =>
      input.action === 'relationshipOptions'
        ? { options: [{ id: 'u2', label: 'Grace' }], searched: false }
        : refused({ author: 'u2' }),
    )
    renderForm(action, { initialData: { title: 'Opened', body: 'Same', author: 'u1' } })

    await userEvent.click(screen.getByRole('button', { name: /^Author/ }))
    await userEvent.click(await screen.findByRole('option', { name: /Clear selection/ }))
    await save()

    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByText('Grace')).toBeInTheDocument()
    expect(action).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'relationshipOptions', selectedIds: ['u2'] }),
    )
  })
})
