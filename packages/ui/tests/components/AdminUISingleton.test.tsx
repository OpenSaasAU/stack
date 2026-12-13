import { describe, it, expect, vi } from 'vitest'
import * as React from 'react'
import { render, screen } from '@testing-library/react'
import type { OpenSaasConfig } from '@opensaas/stack-core'
import { list } from '@opensaas/stack-core'
import { relationship, text } from '@opensaas/stack-core/fields'
import { createTestContext, createTestDatabase } from '@opensaas/stack-core/testing'
import { AdminShell } from '../../src/components/AdminShell.js'
import { AdminUI } from '../../src/components/AdminUI.js'
import { SingletonView } from '../../src/components/SingletonView.js'
import { ListView } from '../../src/components/ListView.js'

const mockPush = vi.fn()
const mockRefresh = vi.fn()
vi.mock('next/navigation.js', () => ({
  useRouter: () => ({ push: mockPush, refresh: mockRefresh }),
  usePathname: () => '/admin/post',
}))

vi.mock('next/link.js', () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}))

const BOOT = 120_000

const config: OpenSaasConfig = {
  db: { provider: 'postgresql' },
  lists: {
    Settings: list({
      isSingleton: true,
      fields: { siteName: text() },
      access: { operation: { query: () => true, create: () => true, update: () => true } },
    }),
    Post: list({
      fields: { title: text() },
      access: { operation: { query: () => true } },
    }),
  },
}

const noopServerAction = vi.fn(async () => ({ success: true }))

function routedContent(tree: React.ReactNode): React.ReactElement {
  const fragment = tree as React.ReactElement<{ children: React.ReactNode }>
  const children = React.Children.toArray(fragment.props.children)
  const shell = children.find(
    (child): child is React.ReactElement<{ children: React.ReactNode }> =>
      React.isValidElement(child) && child.type === AdminShell,
  )
  if (!shell) throw new Error('AdminShell not found')
  const boundary = shell.props.children as React.ReactElement<{ children: React.ReactNode }>
  if (React.isValidElement(boundary) && boundary.type === React.Suspense) {
    return boundary.props.children as React.ReactElement
  }
  return boundary
}

describe('AdminUI singleton routing', () => {
  it(
    'routes a singleton bare [list] to SingletonView, a non-singleton to ListView',
    async () => {
      const harness = await createTestContext(config, null)
      try {
        const context = harness.context

        const singletonTree = await AdminUI({
          context,
          config,
          params: ['settings'],
          basePath: '/admin',
          serverAction: noopServerAction,
        })
        expect(routedContent(singletonTree).type).toBe(SingletonView)

        const listTree = await AdminUI({
          context,
          config,
          params: ['post'],
          basePath: '/admin',
          serverAction: noopServerAction,
        })
        expect(routedContent(listTree).type).toBe(ListView)
      } finally {
        await harness.close()
      }
    },
    BOOT,
  )

  it(
    'renders a single-record editor for a singleton list (SingletonView)',
    async () => {
      const harness = await createTestContext(config, null)
      try {
        await harness.context.sudo().db.Settings.create({ data: { siteName: 'My Site' } })
        const context = harness.context

        const element = await SingletonView({
          context,
          config,
          listKey: 'Settings',
          basePath: '/admin',
          serverAction: noopServerAction,
        })
        render(element)

        expect(screen.getByText('Edit Settings')).toBeInTheDocument()
        expect(screen.getByDisplayValue('My Site')).toBeInTheDocument()

        expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()
        expect(screen.queryByText('Create Settings')).not.toBeInTheDocument()
      } finally {
        await harness.close()
      }
    },
    BOOT,
  )

  it(
    'renders a create-on-save form for an autoCreate:false singleton with no row',
    async () => {
      const autoCreateFalseConfig: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {
          Settings: list({
            isSingleton: { autoCreate: false },
            access: {
              operation: {
                query: () => true,
                create: () => true,
                update: () => true,
                delete: () => true,
              },
            },
            fields: { siteName: text() },
          }),
        },
      }

      const harness = await createTestContext(autoCreateFalseConfig, null)
      try {
        const context = harness.context

        const element = await SingletonView({
          context,
          config: autoCreateFalseConfig,
          listKey: 'Settings',
          basePath: '/admin',
          serverAction: noopServerAction,
        })
        render(element)

        expect(screen.getByText('Create Settings')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Create' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
        expect(screen.getByText('Site Name')).toBeInTheDocument()
      } finally {
        await harness.close()
      }
    },
    BOOT,
  )

  it(
    'shows a set to-one relationship on the singleton form',
    async () => {
      const relConfig: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {
          Tag: list({
            fields: { name: text() },
            access: { operation: { query: () => true, create: () => true } },
          }),
          Settings: list({
            isSingleton: true,
            fields: { siteName: text(), featured: relationship({ ref: 'Tag' }) },
            access: { operation: { query: () => true, create: () => true, update: () => true } },
          }),
        },
      }
      const harness = await createTestContext(relConfig, null)
      try {
        const context = harness.context
        const tag = await harness.context.db.Tag.create({ data: { name: 'Hot' } })
        if (tag === null) throw new Error('tag not created')
        await harness.context.db.Settings.get?.()
        await harness.context.db.Settings.update({
          where: { id: '1' },
          data: { featured: { connect: { id: tag.id } } },
        })

        const element = await SingletonView({
          context,
          config: relConfig,
          listKey: 'Settings',
          basePath: '/admin',
          serverAction: noopServerAction,
        })
        render(element)
        expect(screen.getByText('Hot')).toBeInTheDocument()
      } finally {
        await harness.close()
      }
    },
    BOOT,
  )

  it(
    'logs no error for a singleton with a required field and no row yet',
    async () => {
      const reqConfig: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {
          Settings: list({
            isSingleton: true,
            fields: { siteName: text({ validation: { isRequired: true } }) },
            access: { operation: { query: () => true, create: () => true } },
          }),
        },
      }
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
      const harness = await createTestContext(reqConfig, null)
      try {
        const context = harness.context
        const element = await SingletonView({
          context,
          config: reqConfig,
          listKey: 'Settings',
          basePath: '/admin',
          serverAction: noopServerAction,
        })
        render(element)
        expect(screen.getByText('Create Settings')).toBeInTheDocument()
        expect(errorSpy).not.toHaveBeenCalled()
      } finally {
        errorSpy.mockRestore()
        await harness.close()
      }
    },
    BOOT,
  )

  it(
    'renders a friendly message (not an editable form) for a read-denied singleton',
    async () => {
      const readDeniedConfig: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {
          Settings: list({
            isSingleton: true,
            access: {
              operation: {
                query: () => false,
                create: () => true,
                update: () => true,
                delete: () => false,
              },
            },
            fields: { siteName: text() },
          }),
        },
      }

      const harness = await createTestContext(readDeniedConfig, null)
      try {
        const context = harness.context

        const element = await SingletonView({
          context,
          config: readDeniedConfig,
          listKey: 'Settings',
          basePath: '/admin',
          serverAction: noopServerAction,
        })
        render(element)

        expect(screen.getByText("You don't have access to Settings.")).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Create' })).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
        expect(screen.queryByText('Create Settings')).not.toBeInTheDocument()
        expect(screen.queryByText('Edit Settings')).not.toBeInTheDocument()
      } finally {
        await harness.close()
      }
    },
    BOOT,
  )

  it(
    'renders a "no record yet" message when create is denied (no editable form)',
    async () => {
      const createDeniedConfig: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {
          Settings: list({
            isSingleton: { autoCreate: false },
            access: {
              operation: {
                query: () => true,
                create: () => false,
                update: () => true,
                delete: () => false,
              },
            },
            fields: { siteName: text() },
          }),
        },
      }

      const harness = await createTestContext(createDeniedConfig, null)
      try {
        const context = harness.context

        const element = await SingletonView({
          context,
          config: createDeniedConfig,
          listKey: 'Settings',
          basePath: '/admin',
          serverAction: noopServerAction,
        })
        render(element)

        expect(screen.getByText('There is no Settings record yet.')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Create' })).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
      } finally {
        await harness.close()
      }
    },
    BOOT,
  )

  it(
    'renders the list table for a non-singleton list (ListView)',
    async () => {
      const postConfig: OpenSaasConfig = {
        db: { provider: 'postgresql', timestamps: true },
        lists: {
          Post: list({
            fields: { title: text({ validation: { isRequired: true } }) },
            access: { operation: { query: () => true, create: () => true } },
          }),
        },
      }
      const database = await createTestDatabase(postConfig)
      try {
        const seeding = database.context(null).sudo().db.Post
        await seeding.create({ data: { title: 'First Post' } })
        await seeding.create({ data: { title: 'Second Post' } })

        const element = await ListView({
          context: database.context(null),
          config: postConfig,
          listKey: 'Post',
          basePath: '/admin',
        })
        render(element)
      } finally {
        await database.close()
      }

      expect(screen.getByText('First Post')).toBeInTheDocument()
      expect(screen.getByText('Second Post')).toBeInTheDocument()
      expect(screen.getByText('Create Post')).toBeInTheDocument()

      expect(screen.queryByText('Edit Post')).not.toBeInTheDocument()
    },
    BOOT,
  )
})
