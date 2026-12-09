import { afterAll, beforeAll, describe, it, expect, vi } from 'vitest'
import * as React from 'react'
import { render, screen, within } from '@testing-library/react'
import type { AnyStackContext, OpenSaasConfig } from '@opensaas/stack-core'
import { list, unavailableUnsafeSurface } from '@opensaas/stack-core'
import { text } from '@opensaas/stack-core/fields'
import { createTestContext, type TestContext } from '@opensaas/stack-core/testing'
import { Navigation } from '../../src/components/Navigation.js'
import { Dashboard } from '../../src/components/Dashboard.js'

vi.mock('next/link.js', () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}))

const config: OpenSaasConfig = {
  db: { provider: 'postgresql' },
  lists: {
    SiteConfig: list({
      isSingleton: true,
      fields: {
        siteName: text(),
      },
    }),
    Post: list({
      fields: {
        title: text(),
      },
    }),
  },
}

function makeContext(): AnyStackContext {
  return {
    db: {},
    session: null,
    unsafe: unavailableUnsafeSurface(),
    storage: {
      uploadFile: vi.fn(),
      uploadImage: vi.fn(),
      deleteFile: vi.fn(),
      deleteImage: vi.fn(),
    },
    plugins: {},
    _isSudo: false,
    isTransactionBound: false,
    transactionId: undefined,
  }
}

describe('Navigation singleton grouping', () => {
  it('renders singletons under a "Settings" group and non-singletons under "Lists"', () => {
    const context = makeContext()

    render(<Navigation context={context} config={config} basePath="/admin" />)

    expect(screen.getByText('Lists')).toBeInTheDocument()
    expect(screen.getByText('Settings')).toBeInTheDocument()

    const postLink = screen.getByRole('link', { name: /Post/ })
    expect(postLink).toHaveAttribute('href', '/admin/post')

    const siteConfigLink = screen.getByRole('link', { name: /Site Config/ })
    expect(siteConfigLink).toHaveAttribute('href', '/admin/site-config')
  })

  it('does not render a "Settings" group when there are no singletons', () => {
    const noSingletons: OpenSaasConfig = {
      db: { provider: 'postgresql' },
      lists: {
        Post: list({ fields: { title: text() } }),
      },
    }
    const context = makeContext()

    render(<Navigation context={context} config={noSingletons} basePath="/admin" />)

    expect(screen.getByText('Lists')).toBeInTheDocument()
    expect(screen.queryByText('Settings')).not.toBeInTheDocument()
  })

  it('does not render a "Lists" group when there are only singletons', () => {
    const onlySingletons: OpenSaasConfig = {
      db: { provider: 'postgresql' },
      lists: {
        SiteConfig: list({ isSingleton: true, fields: { siteName: text() } }),
      },
    }
    const context = makeContext()

    render(<Navigation context={context} config={onlySingletons} basePath="/admin" />)

    expect(screen.getByText('Settings')).toBeInTheDocument()
    expect(screen.queryByText('Lists')).not.toBeInTheDocument()
  })
})

describe('Dashboard singleton affordance', () => {
  const countedConfig: OpenSaasConfig = {
    db: { provider: 'postgresql', timestamps: true },
    lists: {
      SiteConfig: list({
        isSingleton: true,
        fields: { siteName: text() },
        access: { operation: { query: () => true, create: () => true } },
      }),
      Post: list({
        fields: { title: text() },
        access: { operation: { query: () => true, create: () => true } },
      }),
    },
  }

  let harness: TestContext

  beforeAll(async () => {
    harness = await createTestContext(countedConfig, null)
    await harness.context.db.Post.create({ data: { title: 'first' } })
    await harness.context.db.Post.create({ data: { title: 'second' } })
  }, 120_000)

  afterAll(async () => {
    await harness?.close()
  })

  it('shows "Configure" for a singleton (no count) and a count for a non-singleton', async () => {
    const context = harness.context

    const element = await Dashboard({ context, config: countedConfig, basePath: '/admin' })
    render(element)

    expect(screen.getByText('2 items')).toBeInTheDocument()

    const configureLink = screen.getByRole('link', { name: /Configure/ })
    expect(configureLink).toHaveAttribute('href', '/admin/site-config')
    expect(within(configureLink).getByText('Site Config')).toBeInTheDocument()

    expect(screen.queryByText('1 item')).not.toBeInTheDocument()
  }, 120_000)
})
