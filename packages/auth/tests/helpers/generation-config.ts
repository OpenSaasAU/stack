import { config } from '@opensaas/stack-core'
import type { OpenSaasConfig } from '@opensaas/stack-core'
import type { Plugin } from '@opensaas/stack-core/extend'

export async function generationConfig(userConfig: OpenSaasConfig): Promise<OpenSaasConfig> {
  const resolved = await config(userConfig)
  let current = resolved
  const plugins: Plugin[] = resolved.plugins ?? []
  for (const plugin of plugins) {
    if (plugin.beforeGenerate) {
      current = await plugin.beforeGenerate(current)
    }
  }
  return current
}
