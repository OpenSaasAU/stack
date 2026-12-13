import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ThemeScript } from '../../src/components/ThemeScript.js'
import { themeInitScript } from '../../src/lib/theme-mode.js'

describe('ThemeScript', () => {
  it('emits no nonce attribute when the prop is omitted', () => {
    const html = renderToStaticMarkup(<ThemeScript />)
    expect(html).not.toContain('nonce')
    expect(html).toContain(themeInitScript)
  })

  it('forwards the given value to the script nonce attribute when provided', () => {
    const html = renderToStaticMarkup(<ThemeScript nonce="abc123==" />)
    expect(html).toContain('nonce="abc123=="')
    expect(html).toContain(themeInitScript)
    expect(themeInitScript).not.toContain('abc123==')
  })
})
