import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import * as React from 'react'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { bigInt, decimal, integer, json, select, text } from '@opensaas/stack-core/fields'
import type { FieldConfig } from '@opensaas/stack-core'
import { ItemFormClient } from '../../src/components/ItemFormClient.js'
import { RelationshipCreateDrawer } from '../../src/components/RelationshipCreateDrawer.js'
import { ItemCreateForm } from '../../src/components/standalone/ItemCreateForm.js'
import { ItemEditForm } from '../../src/components/standalone/ItemEditForm.js'
import { SelectField } from '../../src/components/fields/SelectField.js'
import { TextField } from '../../src/components/fields/TextField.js'
import { projectFieldConfigs } from '../../src/lib/serializeFieldConfig.js'

const mockPush = vi.fn()
const mockRefresh = vi.fn()
vi.mock('next/navigation.js', () => ({
  useRouter: () => ({ push: mockPush, refresh: mockRefresh }),
}))

const tiers = [
  { label: 'Gold', value: 'gold' },
  { label: 'Silver', value: 'silver' },
]

const declared: Record<string, FieldConfig> = {
  title: text(),
  slug: text({ isIndexed: 'unique' }),
  body: text({ ui: { displayMode: 'textarea' } }),
  code: text({ db: { isNullable: false } }),
  meta: json(),
  tier: select({ options: tiers }),
  rank: select({ options: tiers, defaultValue: 'gold' }),
  grade: select({ options: tiers, defaultValue: 'gold', db: { isNullable: true } }),
  level: select({ options: tiers, validation: { isRequired: true }, db: { isNullable: true } }),
}

const stored = {
  title: 'Hello',
  slug: 'hello',
  body: 'Line one',
  code: 'abc',
  meta: { keep: true },
  tier: 'gold',
  rank: 'gold',
  grade: 'silver',
  level: 'gold',
}

type ActionResult =
  | { success: true; data: unknown }
  | { success: false; error: string; fieldErrors: Record<string, string> }

const serverAction = vi.fn(async (): Promise<ActionResult> => ({ success: true, data: {} }))

function renderEdit(initialData: Record<string, unknown> = stored) {
  return render(
    <ItemFormClient
      listKey="Post"
      urlKey="post"
      mode="edit"
      fields={projectFieldConfigs(declared)}
      initialData={initialData}
      itemId="p1"
      basePath="/admin"
      serverAction={serverAction}
    />,
  )
}

const save = () =>
  screen.queryByRole('button', { name: 'Save and close' }) ??
  screen.getByRole('button', { name: 'Save' })

function expectWrote(data: Record<string, unknown>) {
  expect(serverAction).toHaveBeenCalledTimes(1)
  expect(serverAction).toHaveBeenCalledWith(
    expect.objectContaining({ listKey: 'Post', action: 'update', id: 'p1', data }),
  )
}

async function openSelect(user: ReturnType<typeof userEvent.setup>, name: string | RegExp) {
  const trigger = screen.getByLabelText(name, { selector: 'button' })
  trigger.focus()
  await user.keyboard('{Enter}')
  return trigger
}

beforeAll(() => {
  Element.prototype.hasPointerCapture = () => false
  Element.prototype.scrollIntoView = () => {}
})

beforeEach(() => {
  serverAction.mockClear()
  mockPush.mockClear()
  mockRefresh.mockClear()
})

describe('emptying text', () => {
  it('stores null on a nullable column', async () => {
    const user = userEvent.setup()
    renderEdit()

    await user.clear(screen.getByLabelText('Slug'))
    await user.click(save())

    expectWrote({ slug: null })
  })

  it('stores null from a multi-line control', async () => {
    const user = userEvent.setup()
    renderEdit()

    await user.clear(screen.getByLabelText('Body'))
    await user.click(save())

    expectWrote({ body: null })
  })

  it("keeps '' on a NOT NULL column", async () => {
    const user = userEvent.setup()
    renderEdit()

    await user.clear(screen.getByLabelText('Code'))
    await user.click(save())

    expectWrote({ code: '' })
  })

  it("keeps '' on a required field so its validation still answers", async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<TextField name="t" label="T" value="x" onChange={onChange} nullable required />)

    await user.clear(screen.getByLabelText(/^T/))

    expect(onChange).toHaveBeenCalledWith('')
  })

  it('writes nothing for a stored empty string nobody touched', async () => {
    const user = userEvent.setup()
    renderEdit({ ...stored, slug: '' })

    await user.type(screen.getByLabelText('Title'), '!')
    await user.click(save())

    expectWrote({ title: 'Hello!' })
  })

  it('writes nothing for a never-set value on an unrelated save', async () => {
    const user = userEvent.setup()
    renderEdit({ ...stored, slug: null, body: null, meta: null, tier: null })

    await user.type(screen.getByLabelText('Title'), '!')
    await user.click(save())

    expectWrote({ title: 'Hello!' })
  })

  it('takes the unchanged path when a never-set value is typed and erased', async () => {
    const user = userEvent.setup()
    renderEdit({ ...stored, slug: null })

    await user.type(screen.getByLabelText('Slug'), 'x')
    await user.clear(screen.getByLabelText('Slug'))
    await user.click(save())

    expect(serverAction).not.toHaveBeenCalled()
    expect(mockPush).toHaveBeenCalledWith('/admin/post')
  })
})

describe('an empty optional number', () => {
  const numbers: Record<string, FieldConfig> = {
    title: text(),
    order: integer(),
    price: decimal(),
    views: bigInt(),
  }

  const renderNumbers = (initialData: Record<string, unknown>) =>
    render(
      <ItemFormClient
        listKey="Post"
        urlKey="post"
        mode="edit"
        fields={projectFieldConfigs(numbers)}
        initialData={initialData}
        itemId="p1"
        basePath="/admin"
        serverAction={serverAction}
      />,
    )

  it('does not block an unrelated save when it was never set', async () => {
    const user = userEvent.setup()
    renderNumbers({ title: 'Hello', order: null, price: null, views: null })

    await user.type(screen.getByLabelText('Title'), '!')
    await user.click(save())

    expect(screen.queryByText(/is required/)).not.toBeInTheDocument()
    expectWrote({ title: 'Hello!' })
  })

  it.each([
    ['Order', 'order'],
    ['Price', 'price'],
    ['Views', 'views'],
  ])('stores null when %s is cleared', async (label, key) => {
    const user = userEvent.setup()
    renderNumbers({ title: 'Hello', order: 3, price: '1.5', views: '7' })

    await user.clear(screen.getByLabelText(label))
    await user.click(save())

    expectWrote({ [key]: null })
  })

  it('is still refused on a NOT NULL column', async () => {
    const user = userEvent.setup()
    render(
      <ItemFormClient
        listKey="Post"
        urlKey="post"
        mode="edit"
        fields={projectFieldConfigs({ order: integer({ db: { isNullable: false } }) })}
        initialData={{ order: 3 }}
        itemId="p1"
        basePath="/admin"
        serverAction={serverAction}
      />,
    )

    await user.clear(screen.getByLabelText('Order'))
    await user.click(save())

    expect(await screen.findByText('Order is required')).toBeInTheDocument()
    expect(serverAction).not.toHaveBeenCalled()
  })
})

describe('emptying JSON', () => {
  it('stores null', async () => {
    const user = userEvent.setup()
    renderEdit()

    await user.clear(screen.getByLabelText('Meta'))
    await user.click(save())

    expectWrote({ meta: null })
  })

  it('treats a whitespace-only box as empty', async () => {
    const user = userEvent.setup()
    renderEdit()

    const box = screen.getByLabelText('Meta')
    await user.clear(box)
    await user.type(box, '   ')
    await user.click(save())

    expectWrote({ meta: null })
  })

  it('sends the same value as typing the literal null', async () => {
    const user = userEvent.setup()
    renderEdit()

    const box = screen.getByLabelText('Meta')
    await user.clear(box)
    await user.click(box)
    await user.paste('null')
    await user.click(save())

    expectWrote({ meta: null })
  })

  it('abandons an unparseable draft once the box is emptied', async () => {
    const user = userEvent.setup()
    renderEdit()

    const box = screen.getByLabelText('Meta')
    await user.clear(box)
    await user.click(box)
    await user.paste('{"a":')
    expect(screen.getByText(/Invalid JSON/)).toBeInTheDocument()

    await user.clear(box)
    await user.click(save())

    expect(screen.queryByText(/Invalid JSON/)).not.toBeInTheDocument()
    expectWrote({ meta: null })
  })

  it('shows the server refusal of a required value on the field', async () => {
    const user = userEvent.setup()
    serverAction.mockResolvedValueOnce({
      success: false,
      error: 'Validation failed',
      fieldErrors: { meta: 'Meta is required' },
    })
    renderEdit()

    await user.clear(screen.getByLabelText('Meta'))
    await user.click(save())

    expect(await screen.findByText('Meta is required')).toHaveAttribute('data-slot', 'field-error')
    expect(mockPush).not.toHaveBeenCalled()
  })
})

describe('clearing a select', () => {
  const clear = (name: string) => screen.getByRole('button', { name: `Clear ${name}` })

  it('stores null and shows the placeholder', async () => {
    const user = userEvent.setup()
    renderEdit()

    expect(clear('Tier')).toHaveAttribute('type', 'button')
    await user.click(clear('Tier'))

    expect(screen.getByLabelText('Tier', { selector: 'button' })).toHaveTextContent(
      'Select an option...',
    )
    await user.click(save())
    expectWrote({ tier: null })
  })

  it('clears from the keyboard and leaves focus on the control', async () => {
    const user = userEvent.setup()
    renderEdit()

    clear('Tier').focus()
    await user.keyboard('{Enter}')

    expect(screen.getByLabelText('Tier', { selector: 'button' })).toHaveFocus()
    await user.click(save())
    expectWrote({ tier: null })
  })

  it('does not clear on a letter typed at the closed control', async () => {
    const user = userEvent.setup()
    renderEdit()

    const trigger = screen.getByLabelText('Tier', { selector: 'button' })
    trigger.focus()
    await user.keyboard('c')

    expect(trigger).toHaveTextContent('Gold')
    await user.click(save())
    expect(serverAction).not.toHaveBeenCalled()
  })

  it('shows the placeholder when a value picked from empty is cleared again', async () => {
    const user = userEvent.setup()
    renderEdit({ ...stored, tier: null })

    const trigger = await openSelect(user, 'Tier')
    await user.click(await screen.findByRole('option', { name: 'Gold' }))
    expect(trigger).toHaveTextContent('Gold')

    await user.click(clear('Tier'))

    expect(trigger).toHaveTextContent('Select an option...')
  })

  it('stores null rather than the default on a nullable column', async () => {
    const user = userEvent.setup()
    renderEdit()

    await user.click(clear('Grade'))
    await user.click(save())

    expectWrote({ grade: null })
  })

  it.each(['Rank', 'Level'])('offers no clear on %s', (name) => {
    renderEdit()

    expect(screen.queryByRole('button', { name: `Clear ${name}` })).not.toBeInTheDocument()
  })

  it('offers no clear with nothing selected', () => {
    render(
      <SelectField
        name="tier"
        label="Tier"
        value={null}
        onChange={vi.fn()}
        options={tiers}
        nullable
      />,
    )

    expect(screen.queryByRole('button', { name: 'Clear Tier' })).not.toBeInTheDocument()
  })
})

describe('emptying a field with a default on create', () => {
  const touchAndEmpty = async (user: ReturnType<typeof userEvent.setup>, label: RegExp) => {
    const box = screen.getByLabelText(label)
    await user.click(box)
    await user.paste('{}')
    await user.clear(box)
  }

  const renderCreate = (fields: Record<string, FieldConfig>) =>
    render(
      <ItemFormClient
        listKey="Post"
        urlKey="post"
        mode="create"
        fields={projectFieldConfigs(fields)}
        basePath="/admin"
        serverAction={serverAction}
      />,
    )

  it('sends nothing for a NOT NULL column, leaving it to the default', async () => {
    const user = userEvent.setup()
    renderCreate({
      title: text(),
      meta: json({ db: { isNullable: false }, defaultValue: { a: 1 } }),
    })

    await touchAndEmpty(user, /^Meta/)
    await user.type(screen.getByLabelText('Title'), 'x')
    await user.click(screen.getByRole('button', { name: /create/i }))

    expect(serverAction).toHaveBeenCalledWith({
      listKey: 'Post',
      action: 'create',
      data: { title: 'x' },
    })
  })

  it('leaves an emptied NOT NULL number to its default', async () => {
    const user = userEvent.setup()
    renderCreate({
      title: text(),
      order: integer({ db: { isNullable: false }, defaultValue: 5 }),
    })

    await user.clear(screen.getByLabelText(/^Order/))
    await user.type(screen.getByLabelText('Title'), 'x')
    await user.click(screen.getByRole('button', { name: /create/i }))

    expect(serverAction).toHaveBeenCalledWith({
      listKey: 'Post',
      action: 'create',
      data: { title: 'x' },
    })
  })

  it('sends null for a nullable column, which can hold it', async () => {
    const user = userEvent.setup()
    renderCreate({ meta: json({ defaultValue: { a: 1 } }) })

    await touchAndEmpty(user, /^Meta/)
    await user.click(screen.getByRole('button', { name: /create/i }))

    expect(serverAction).toHaveBeenCalledWith({
      listKey: 'Post',
      action: 'create',
      data: { meta: null },
    })
  })

  it('still sends null on an update, for the server to refuse', async () => {
    const user = userEvent.setup()
    render(
      <ItemFormClient
        listKey="Post"
        urlKey="post"
        mode="edit"
        fields={projectFieldConfigs({
          meta: json({ db: { isNullable: false }, defaultValue: { a: 1 } }),
        })}
        initialData={{ meta: { b: 2 } }}
        itemId="p1"
        basePath="/admin"
        serverAction={serverAction}
      />,
    )

    await user.clear(screen.getByLabelText(/^Meta/))
    await user.click(save())

    expectWrote({ meta: null })
  })
})

describe('the create and standalone forms', () => {
  const clearBoth = async (
    user: ReturnType<typeof userEvent.setup>,
    getByLabelText: (label: string) => HTMLElement,
  ) => {
    const slug = getByLabelText('Slug')
    await user.type(slug, 'x')
    await user.clear(slug)
    const meta = getByLabelText('Meta')
    await user.click(meta)
    await user.paste('{}')
    await user.clear(meta)
  }

  const createFields: Record<string, FieldConfig> = { slug: declared.slug, meta: declared.meta }

  it('ItemFormClient create sends null for a touched-and-emptied value', async () => {
    const user = userEvent.setup()
    render(
      <ItemFormClient
        listKey="Post"
        urlKey="post"
        mode="create"
        fields={projectFieldConfigs(createFields)}
        basePath="/admin"
        serverAction={serverAction}
      />,
    )

    await clearBoth(user, screen.getByLabelText)
    await user.click(screen.getByRole('button', { name: /create/i }))

    expect(serverAction).toHaveBeenCalledWith({
      listKey: 'Post',
      action: 'create',
      data: { slug: null, meta: null },
    })
  })

  it('ItemCreateForm clears from raw field configs', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn(async () => ({ success: true }))
    render(<ItemCreateForm fields={createFields} onSubmit={onSubmit} />)

    await clearBoth(user, screen.getByLabelText)
    await user.click(screen.getByRole('button', { name: 'Create' }))

    expect(onSubmit).toHaveBeenCalledWith({ slug: null, meta: null })
  })

  it('ItemCreateForm clears from configs a server component already serialised', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn(async () => ({ success: true }))
    render(<ItemCreateForm fields={projectFieldConfigs(createFields)} onSubmit={onSubmit} />)

    await clearBoth(user, screen.getByLabelText)
    await user.click(screen.getByRole('button', { name: 'Create' }))

    expect(onSubmit).toHaveBeenCalledWith({ slug: null, meta: null })
  })

  it('ItemEditForm sends null', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn(async () => ({ success: true }))
    render(
      <ItemEditForm
        fields={createFields}
        initialData={{ slug: 'hello', meta: { keep: true } }}
        onSubmit={onSubmit}
      />,
    )

    await user.clear(screen.getByLabelText('Slug'))
    await user.clear(screen.getByLabelText('Meta'))
    await user.click(save())

    expect(onSubmit).toHaveBeenCalledWith({ slug: null, meta: null })
  })

  it('the relationship create drawer sends null', async () => {
    const user = userEvent.setup()
    const drawerAction = vi.fn(async () => ({ created: true, id: 'n1' }))
    render(
      <RelationshipCreateDrawer
        relatedListKey="Post"
        title="Post"
        fields={projectFieldConfigs(createFields)}
        backReferenceField="author"
        parentId="u1"
        basePath="/admin"
        serverAction={drawerAction}
      />,
    )

    await user.click(screen.getByRole('button', { name: /add post/i }))
    const dialog = within(screen.getByRole('dialog'))
    await clearBoth(user, dialog.getByLabelText)
    await user.click(dialog.getByRole('button', { name: 'Create' }))

    expect(drawerAction).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'createRelated', data: { slug: null, meta: null } }),
    )
  })
})
