import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = join(import.meta.dirname, '../..')
const stylesheet = readFileSync(join(root, 'dist/styles/globals.css'), 'utf8')

const sources = readdirSync(join(root, 'src'), { recursive: true, encoding: 'utf8' })
  .filter((file) => /\.tsx?$/.test(file))
  .map((file) => readFileSync(join(root, 'src', file), 'utf8'))

const responsiveClasses = [
  ...new Set(
    sources.flatMap((source) => source.match(/(?<![\w-])(?:max-)?md:[\w./:[\]()%*,-]+/g) ?? []),
  ),
]

const asSelector = (className: string) =>
  `.${className.replace(/[^\w-]/g, (character) => `\\${character}`)}`

const selectorPattern = (className: string) =>
  new RegExp(`${asSelector(className).replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')}(?![\\w-])`)

const motionClasses = [
  ...new Set(
    sources.flatMap(
      (source) =>
        source.match(
          /(?<![\w-])(?:[\w-]+-\[[^\]]+\]:)?(?:animate-(?:in|out)|(?:fade|zoom)-(?:in|out)-\d+|slide-in-from-(?:top|bottom|left|right)-\d+)(?![\w/[-])/g,
        ) ?? [],
    ),
  ),
]

describe('the prebuilt stylesheet', () => {
  it('finds the popover and menu motion classes to check', () => {
    expect(motionClasses).toEqual(
      expect.arrayContaining(['data-[state=open]:animate-in', 'data-[state=open]:zoom-in-95']),
    )
  })

  it.each(motionClasses)('animates with %s', (className) => {
    expect(stylesheet).toMatch(selectorPattern(className))
  })

  it('finds the responsive classes to check', () => {
    expect(responsiveClasses).toEqual(
      expect.arrayContaining(['md:contents', 'max-md:**:scroll-mt-24']),
    )
  })

  it.each(responsiveClasses)('carries %s', (className) => {
    expect(stylesheet).toMatch(selectorPattern(className))
  })

  it.each([
    'contents',
    'flex-row',
    'gap-8',
    'h-screen',
    'max-h-96',
    'min-h-screen',
    'mt-8',
    'pointer-events-none',
    'pt-2',
    'shadow',
  ])('keeps %s for apps that use it with no Tailwind of their own', (className) => {
    expect(stylesheet).toMatch(selectorPattern(className))
  })

  it.each(['bg-white', 'border-gray-200'])(
    'takes nothing from Markdown, such as %s',
    (className) => {
      expect(stylesheet).not.toMatch(selectorPattern(className))
    },
  )

  it.each(['max-w-2xl', 'm-8', 'h-20'])('takes nothing from the tests, such as %s', (className) => {
    expect(stylesheet).not.toMatch(selectorPattern(className))
  })
})
