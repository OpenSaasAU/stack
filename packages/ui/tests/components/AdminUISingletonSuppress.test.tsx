import { afterAll, beforeAll, describe, it, expect, vi, beforeEach } from 'vitest'
import * as React from 'react'
import { render, screen } from '@testing-library/react'
import type { AccessContext, OpenSaasConfig } from '@opensaas/stack-core'
import { list } from '@opensaas/stack-core'
import { text } from '@opensaas/stack-core/fields'
import { createTestContext, type TestContext } from '@opensaas/stack-core/testing'
import { AdminUI } from '../../src/components/AdminUI.js'
import { ItemForm } from '../../src/components/ItemForm.js'
import { SingletonView } from '../../src/components/SingletonView.js'
import { Dashboard } from '../../src/components/Dashboard.js'

const mockPush = vi.fn()
const mockRefresh = vi.fn()
const mockRedirect = vi.fn()
vi.mock('next/navigation.js', () => ({
  useRouter: () => ({ push: mockPush, refresh: mockRefresh }),
  redirect: (url: string) => mockRedirect(url),
  notFound: () => {
    throw new Error('notFound')
  },
}))

vi.mock('next/link.js', () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}))

const OPEN = { query: () => true, create: () => true, update: () => true, delete: () => true }

const config: OpenSaasConfig = {
  db: { provider: 'postgresql', timestamps: true },
  lists: {
    Settings: list({
      isSingleton: true,
      fields: {
        siteName: text(),
      },
      access: { operation: OPEN },
    }),
    Post: list({
      fields: {
        title: text(),
      },
      access: { operation: OPEN },
    }),
  },
}

const noopServerAction = vi.fn(async () => ({ success: true }))

let harness: TestContext
let context: AccessContext
let postId: string

beforeAll(async () => {
  harness = await createTestContext(config, null)
  context = harness.context as unknown as AccessContext
  const post = await harness.context.db.Post.create({ data: { title: 'First Post' } })
  postId = String(post?.id)
  await harness.context.db.Settings.create({ data: { siteName: 'My Site' } })
}, 120_000)

afterAll(async () => {
  await harness?.close()
})

beforeEach(() => {
  mockRedirect.mockClear()
  mockPush.mockClear()
  mockRefresh.mockClear()
})

describe('AdminUI singleton sub-route redirects', () => {
  it('redirects a singleton [list, "create"] to the bare editor route', async () => {
    await AdminUI({
      context,
      config,
      params: ['settings', 'create'],
      basePath: '/admin',
      serverAction: noopServerAction,
    })

    expect(mockRedirect).toHaveBeenCalledTimes(1)
    expect(mockRedirect).toHaveBeenCalledWith('/admin/settings')
  })

  it('redirects a singleton [list, id] to the bare editor route', async () => {
    await AdminUI({
      context,
      config,
      params: ['settings', '1'],
      basePath: '/admin',
      serverAction: noopServerAction,
    })

    expect(mockRedirect).toHaveBeenCalledTimes(1)
    expect(mockRedirect).toHaveBeenCalledWith('/admin/settings')
  })

  it('honours a custom basePath in the redirect target', async () => {
    await AdminUI({
      context,
      config,
      params: ['settings', 'create'],
      basePath: '/dashboard',
      serverAction: noopServerAction,
    })

    expect(mockRedirect).toHaveBeenCalledWith('/dashboard/settings')
  })

  it('does NOT redirect a singleton bare [list] route (renders the editor)', async () => {
    await AdminUI({
      context,
      config,
      params: ['settings'],
      basePath: '/admin',
      serverAction: noopServerAction,
    })

    expect(mockRedirect).not.toHaveBeenCalled()
  })

  it('does NOT redirect non-singleton create/edit routes (routing unchanged)', async () => {
    await AdminUI({
      context,
      config,
      params: ['post', 'create'],
      basePath: '/admin',
      serverAction: noopServerAction,
    })
    expect(mockRedirect).not.toHaveBeenCalled()

    await AdminUI({
      context,
      config,
      params: ['post', postId],
      basePath: '/admin',
      serverAction: noopServerAction,
    })
    expect(mockRedirect).not.toHaveBeenCalled()
  })
})

describe('Dashboard create suppression for singletons', () => {
  it('does not render a "Create {singleton}" quick-action but does for a non-singleton', async () => {
    const element = await Dashboard({ context, config, basePath: '/admin' })
    render(element)

    expect(screen.getByText('Create Post')).toBeInTheDocument()
    expect(screen.queryByText('Create Settings')).not.toBeInTheDocument()

    const createLinks = screen.getAllByRole('link', { name: /Create/ })
    for (const link of createLinks) {
      expect(link).not.toHaveAttribute('href', '/admin/settings/create')
    }
  })

  it('hides the Quick Actions card entirely in a singleton-only admin', async () => {
    const singletonOnly: OpenSaasConfig = {
      db: { provider: 'postgresql' },
      lists: {
        Settings: list({ isSingleton: true, fields: { siteName: text() } }),
      },
    }

    const element = await Dashboard({ context, config: singletonOnly, basePath: '/admin' })
    render(element)

    expect(screen.queryByText('Quick Actions')).not.toBeInTheDocument()
    expect(screen.queryByText('Create Settings')).not.toBeInTheDocument()
  })
})

describe('Delete suppression in the singleton editor', () => {
  it('renders no delete control in the singleton editor (SingletonView)', async () => {
    const element = await SingletonView({
      context,
      config,
      listKey: 'Settings',
      basePath: '/admin',
      serverAction: noopServerAction,
    })
    render(element)

    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
  })

  it('still renders the delete control for a non-singleton edit form (ItemForm)', async () => {
    const element = await ItemForm({
      context,
      config,
      listKey: 'Post',
      mode: 'edit',
      itemId: postId,
      basePath: '/admin',
      serverAction: noopServerAction,
    })
    render(element)

    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument()
  })
})
