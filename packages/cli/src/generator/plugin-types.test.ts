import { describe, expect, it } from 'vitest'
import type { OpenSaasConfig } from '@opensaas/stack-core'
import { generatePluginTypes } from './plugin-types.js'

function configWith(plugins: { name: string; dataType?: string }[]): OpenSaasConfig {
  return {
    lists: {},
    db: { provider: 'postgresql' },
    plugins: plugins.map((p) => ({ ...p, version: '0.0.0' })),
    _pluginData: Object.fromEntries(plugins.map((p) => [p.name, {}])),
  } as unknown as OpenSaasConfig
}

describe('generatePluginTypes', () => {
  it('emits a declared dataType', () => {
    const out = generatePluginTypes(
      configWith([{ name: 'mine', dataType: "import('@my-org/plugin').MyData" }]),
    )
    expect(out).toContain("mine?: import('@my-org/plugin').MyData")
  })

  it('falls back to Record<string, unknown> when undeclared', () => {
    const out = generatePluginTypes(configWith([{ name: 'plain' }]))
    expect(out).toContain('plain?: Record<string, unknown>')
  })
})
