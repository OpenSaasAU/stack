import { afterAll, beforeAll, describe, it, expect, vi } from 'vitest'
import * as React from 'react'
import { render, screen, within } from '@testing-library/react'
import type { AccessContext, OpenSaasConfig } from '@opensaas/stack-core'
import { list } from '@opensaas/stack-core'
import { text } from '@opensaas/stack-core/fields'
import { createTestContext, type TestContext } from '@opensaas/stack-core/testing'
import { AdminUI } from '../../src/components/AdminUI.js'
import { AdminShell, type AdminShellProps } from '../../src/components/AdminShell.js'
import { Navigation } from '../../src/components/Navigation.js'

vi.mock('next/link.js', () => ({
  default: ({
    children,
    href,
    ...rest
  }: {
    children: React.ReactNode
    href: string
  } & React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}))

const OPEN = { query: () => true, create: () => true, update: () => true, delete: () => true }

function lists(ui?: OpenSaasConfig['ui']): OpenSaasConfig {
  return {
    db: { provider: 'postgresql' },
    ui,
    lists: {
      Post: list({ fields: { title: text() }, access: { operation: OPEN } }),
      PostTag: list({ fields: { name: text() }, access: { operation: OPEN } }),
      Person: list({
        fields: { name: text() },
        access: { operation: OPEN },
        ui: { plural: 'People' },
      }),
      SiteSettings: list({
        fields: { name: text() },
        access: { operation: OPEN },
        isSingleton: true,
      }),
    },
  }
}

const anonymous = { session: null } as unknown as AccessContext

function nav(currentPath: string, config = lists()) {
  render(
    <Navigation context={anonymous} config={config} basePath="/admin" currentPath={currentPath} />,
  )
  return screen.getByRole('navigation')
}

function activeLinks(root: HTMLElement) {
  return within(root)
    .getAllByRole('link')
    .filter((link) => link.getAttribute('aria-current') === 'page')
    .map((link) => link.textContent)
}

describe('the sidebar marks only the current list', () => {
  it('does not light up a list whose URL is a prefix of the current one', () => {
    expect(activeLinks(nav('/post-tag'))).toEqual(['Post Tags'])
  })

  it('keeps the list active on its item and create pages', () => {
    expect(activeLinks(nav('/post/p1'))).toEqual(['Posts'])
  })
})

describe('the sidebar names lists in the plural', () => {
  it('pluralises each list, honours ui.plural, and leaves singletons alone', () => {
    const sidebar = nav('')

    for (const name of ['Posts', 'Post Tags', 'People', 'Site Settings']) {
      expect(within(sidebar).getByRole('link', { name })).toBeInTheDocument()
    }
  })
})

describe('the wordmark comes from ui.brand', () => {
  it('defaults to OpenSaas Admin', () => {
    expect(within(nav('')).getByRole('link', { name: 'OpenSaas Admin' })).toBeInTheDocument()
  })

  it('shows the configured name and logo', () => {
    const sidebar = nav('', lists({ brand: { name: 'Acme Console', logo: '/acme.svg' } }))

    const home = within(sidebar).getByRole('link', { name: 'Acme Console' })
    expect(home).toHaveAttribute('href', '/admin')
    expect(within(home).getByRole('presentation')).toHaveAttribute('src', '/acme.svg')
  })
})

describe('AdminUI', () => {
  let harness: TestContext
  let context: AccessContext
  const config = lists({ brand: { name: 'Acme Console' }, theme: { preset: 'neon' } })

  beforeAll(async () => {
    harness = await createTestContext(config, null)
    context = harness.context as unknown as AccessContext
  }, 120_000)

  afterAll(async () => {
    await harness?.close()
  })

  async function tree(nonce?: string) {
    const output = await AdminUI({
      context,
      config,
      params: [],
      basePath: '/admin',
      serverAction: vi.fn(async () => ({ success: true })),
      nonce,
    })
    if (!React.isValidElement<{ children: React.ReactNode }>(output)) throw new Error('no tree')
    return React.Children.toArray(output.props.children)
  }

  it('shows the brand in the narrow-screen top bar', async () => {
    const shell = (await tree()).find(
      (child): child is React.ReactElement<AdminShellProps> =>
        React.isValidElement(child) && child.type === AdminShell,
    )
    render(<>{shell?.props.brand}</>)

    expect(screen.getByRole('link', { name: 'Acme Console' })).toBeInTheDocument()
  }, 120_000)

  it('puts the nonce on the theme style', async () => {
    const style = (await tree('n0nce')).find(
      (child): child is React.ReactElement<{ nonce?: string }> =>
        React.isValidElement(child) && child.type === 'style',
    )

    expect(style?.props.nonce).toBe('n0nce')
  }, 120_000)
})
