import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as React from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import { page } from 'vitest/browser'
import prebuiltStylesheet from '../../../dist/styles/globals.css?raw'
import { ListViewClient } from '../../../src/components/ListViewClient.js'
import { AVATAR_TONES } from '../../../src/lib/avatar.js'
import { QUICK_ACTION_LINK } from '../../../src/lib/quickAction.js'
import { compileTheme, presetThemes } from '../../../src/lib/theme.js'
import { badgeVariants } from '../../../src/primitives/badge.js'
import type { ThemePreset } from '@opensaas/stack-core/internal'

vi.mock('next/navigation.js', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/admin/post',
}))

vi.mock('next/link.js', () => {
  const Link = ({
    prefetch: _prefetch,
    ...props
  }: React.ComponentProps<'a'> & { prefetch?: boolean }) => <a {...props} />
  return Object.assign(Link, { default: Link })
})

vi.mock('next/image.js', () => ({ default: () => null }))

const AA_TEXT = 4.5
const MIN_TARGET = 24

const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })

function painted(...layers: string[]): number[] {
  if (!canvas) throw new Error('No canvas')
  canvas.fillStyle = '#fff'
  canvas.fillRect(0, 0, 1, 1)
  for (const layer of layers) {
    canvas.fillStyle = layer
    canvas.fillRect(0, 0, 1, 1)
  }
  return [...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3)
}

function luminance(rgb: number[]): number {
  const [r, g, b] = rgb
    .map((channel) => channel / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrastOf(element: Element, surface: string): number {
  const { color, backgroundColor } = getComputedStyle(element)
  const behind = painted(surface, backgroundColor)
  const [light, dark] = [
    luminance(painted(surface, backgroundColor, color)),
    luminance(behind),
  ].sort((a, b) => b - a)
  return (light + 0.05) / (dark + 0.05)
}

const presetNames = Object.keys(presetThemes) as ThemePreset[]

describe('the admin under the prebuilt stylesheet', () => {
  const styles: HTMLStyleElement[] = []
  const addStyle = (css: string) => {
    const style = document.createElement('style')
    style.textContent = css
    document.head.append(style)
    styles.push(style)
  }

  beforeEach(() => addStyle(prebuiltStylesheet))
  afterEach(() => {
    cleanup()
    for (const style of styles.splice(0)) style.remove()
    document.documentElement.removeAttribute('data-theme')
  })

  describe.each(presetNames)('the %s preset', (preset) => {
    it.each(['light', 'dark'])('keeps text on a tint readable in %s mode', (mode) => {
      addStyle(compileTheme({ preset }))
      document.documentElement.setAttribute('data-theme', mode)
      const tints: Record<string, string> = {
        'quick action': QUICK_ACTION_LINK,
        ...Object.fromEntries(AVATAR_TONES.map((tone) => [`avatar ${tone}`, tone])),
        ...Object.fromEntries(
          (['default', 'secondary', 'success', 'warning', 'destructive'] as const).map(
            (variant) => [`badge ${variant}`, badgeVariants({ variant })],
          ),
        ),
      }
      render(
        <div data-testid="surface" className="bg-card">
          {Object.entries(tints).map(([name, className]) => (
            <span
              key={name}
              data-testid={name}
              className={className}
              style={{ transition: 'none' }}
            >
              Ab
            </span>
          ))}
        </div>,
      )
      const surface = getComputedStyle(screen.getByTestId('surface')).backgroundColor

      const unreadable = Object.keys(tints)
        .map((name) => ({ name, contrast: contrastOf(screen.getByTestId(name), surface) }))
        .filter(({ contrast }) => contrast < AA_TEXT)
      expect(unreadable).toEqual([])
    })
  })

  describe('a list table on a 1280px screen beside the sidebar', () => {
    const SIDEBAR_AND_PADDING = 320
    const columns = ['title', 'slug', 'content', 'notes', 'status', 'publishedAt', 'viewCount']

    beforeEach(async () => {
      await page.viewport(1280, 800)
      render(
        <div style={{ width: 1280 - SIDEBAR_AND_PADDING }}>
          <ListViewClient
            items={[
              {
                id: '1',
                title: 'How we rebuilt the booking calendar',
                slug: 'how-we-rebuilt-the-booking-calendar',
                content: 'It started with a bug report about a double booking. '.repeat(6),
                notes: 'Check the dates before publishing this one. '.repeat(4),
                status: 'published',
                publishedAt: '1 January 2026 at 10:00',
                viewCount: 1200,
              },
            ]}
            fieldTypes={Object.fromEntries(columns.map((name) => [name, 'text']))}
            columns={[...columns, ...columns.slice(1).map((name) => `${name}Copy`)]}
            relationshipRefs={{}}
            sortableFields={Object.fromEntries(columns.map((name) => [name, true]))}
            listKey="Post"
            urlKey="post"
            basePath="/admin"
            page={1}
            pageSize={10}
            total={1}
            labelColumn="title"
            canDelete
            serverAction={vi.fn()}
          />
        </div>,
      )
    })

    it('shows a title of a few words whole', () => {
      const title = screen
        .getByRole('link', { name: 'How we rebuilt the booking calendar' })
        .querySelector('[data-slot="cell-text"]')
      if (!title) throw new Error('No title')

      expect(title.scrollHeight).toBeLessThanOrEqual(title.clientHeight)
    })

    it('keeps Actions fully inside the table', () => {
      const tableBox = document.querySelector('[data-slot="table-container"]')
      if (!tableBox) throw new Error('No table')
      const { right } = tableBox.getBoundingClientRect()

      expect(tableBox.scrollWidth).toBeGreaterThan(tableBox.clientWidth)
      for (const element of [
        screen.getByRole('columnheader', { name: 'Actions' }),
        screen.getByRole('button', { name: /^Actions for/ }),
      ]) {
        expect(element.getBoundingClientRect().right).toBeLessThanOrEqual(right + 0.5)
      }
    })

    it('gives the row checkboxes a target of at least 24px', () => {
      for (const checkbox of screen.getAllByRole('checkbox')) {
        const { width, height } = checkbox.getBoundingClientRect()
        expect(Math.min(width, height)).toBeGreaterThanOrEqual(MIN_TARGET)
      }
    })
  })
})
