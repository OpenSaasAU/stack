import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import * as React from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { OpenSaasConfig } from '@opensaas/stack-core'
import { list } from '@opensaas/stack-core'
import { relationship, text } from '@opensaas/stack-core/fields'
import { createTestContext, type TestContext } from '@opensaas/stack-core/testing'
import { SignInAgain } from '../../src/components/SignInAgain.js'
import { ItemFormClient } from '../../src/components/ItemFormClient.js'
import { RelationshipCreateDrawer } from '../../src/components/RelationshipCreateDrawer.js'
import { AdminUI } from '../../src/components/AdminUI.js'
import { projectFieldConfigs } from '../../src/lib/serializeFieldConfig.js'
import type { ServerActionInput } from '../../src/server/types.js'

vi.mock('next/navigation.js', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/admin',
  redirect: vi.fn(),
  notFound: vi.fn(),
  unstable_rethrow: vi.fn(),
}))

const DENIED = 'Access denied or operation failed'
const fields = projectFieldConfigs({ title: text() })

type Action = (input: ServerActionInput) => Promise<unknown>

const refusedSignedOut: Action = async () => ({ success: false, error: DENIED, noSession: true })

function editForm(serverAction: Action) {
  return (
    <ItemFormClient
      listKey="Post"
      urlKey="post"
      mode="edit"
      fields={fields}
      initialData={{ title: 'Hello' }}
      itemId="p1"
      basePath="/admin"
      serverAction={serverAction}
    />
  )
}

async function editAndSave() {
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Title'), ' again')
  await user.click(screen.getByRole('button', { name: 'Save' }))
  return user
}

describe('saving after the session ended', () => {
  beforeEach(() => window.sessionStorage.clear())

  it('says so, links to sign-in in a new tab and keeps what was typed', async () => {
    render(<SignInAgain href="/sign-in">{editForm(refusedSignedOut)}</SignInAgain>)
    await editAndSave()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "You've been signed out. Sign in again (opens in a new tab) to save.",
    )
    const link = screen.getByRole('link', { name: /Sign in again/ })
    expect(link).toHaveAttribute('href', '/sign-in')
    expect(link).toHaveAttribute('target', '_blank')
    expect(screen.getByLabelText('Title')).toHaveValue('Hello again')
  })

  it('saves once the user has signed in again', async () => {
    const serverAction = vi
      .fn<Action>()
      .mockImplementationOnce(refusedSignedOut)
      .mockResolvedValue({ success: true, data: { id: 'p1' } })
    render(<SignInAgain href="/sign-in">{editForm(serverAction)}</SignInAgain>)
    const user = await editAndSave()
    await screen.findByRole('link', { name: /Sign in again/ })
    await user.click(await screen.findByRole('button', { name: 'Save' }))

    await vi.waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    expect(serverAction).toHaveBeenLastCalledWith(
      expect.objectContaining({ data: { title: 'Hello again' } }),
    )
  })

  it('keeps the plain refusal when the page was never signed in', async () => {
    render(editForm(refusedSignedOut))
    await editAndSave()

    expect(await screen.findByRole('alert')).toHaveTextContent(DENIED)
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('keeps the plain refusal when the session is still there', async () => {
    render(
      <SignInAgain href="/sign-in">
        {editForm(async () => ({ success: false, error: DENIED }))}
      </SignInAgain>,
    )
    await editAndSave()

    expect(await screen.findByRole('alert')).toHaveTextContent(DENIED)
  })

  it('says so when a related record is created in the drawer', async () => {
    render(
      <SignInAgain href="/sign-in">
        <RelationshipCreateDrawer
          relatedListKey="Comment"
          title="Comment"
          fields={fields}
          backReferenceField="post"
          parentId="p1"
          basePath="/admin"
          serverAction={async () => ({ created: false, error: DENIED, noSession: true })}
        />
      </SignInAgain>,
    )
    const user = userEvent.setup()
    await user.click(screen.getByRole('button'))
    await user.type(await screen.findByLabelText('Title'), 'x')
    await user.click(screen.getByRole('button', { name: /create/i }))

    expect(await screen.findByRole('link', { name: /Sign in again/ })).toHaveAttribute(
      'href',
      '/sign-in',
    )
  })
})

describe('AdminUI', () => {
  const config: OpenSaasConfig = {
    db: { provider: 'postgresql' },
    lists: {
      Post: list({
        fields: {
          title: text(),
          comments: relationship({ ref: 'Comment.post', many: true }),
        },
        access: { operation: { query: () => true, create: () => true } },
      }),
      Comment: list({
        fields: { body: text(), post: relationship({ ref: 'Post.comments' }) },
        access: { operation: { query: () => true, create: () => true } },
      }),
    },
  }
  let harness: TestContext

  beforeAll(async () => {
    harness = await createTestContext(config, { userId: 'u1' })
  }, 120_000)
  afterAll(async () => {
    await harness?.close()
  })

  async function linkAfterRefusedCreate(props: { signInHref?: string }) {
    const page = await AdminUI({
      context: harness.context,
      config,
      params: ['post'],
      serverAction: refusedSignedOut,
      ...props,
    })
    const providers: React.ReactElement<{ href?: string }>[] = []
    const visit = (node: React.ReactNode): void => {
      React.Children.forEach(node, (child) => {
        if (!React.isValidElement<{ href?: string; children?: React.ReactNode }>(child)) return
        if (child.type === SignInAgain) providers.push(child)
        visit(child.props.children)
      })
    }
    visit(page)
    return providers[0]?.props.href
  }

  it('sends the user to the admin itself unless told where sign-in is', async () => {
    expect(await linkAfterRefusedCreate({})).toBe('/admin')
    expect(await linkAfterRefusedCreate({ signInHref: '/login' })).toBe('/login')
  })
})
