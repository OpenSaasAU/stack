import * as fs from 'fs'
import * as path from 'path'
import { executeBeforeGenerateHooks } from '@opensaas/stack-core/config/plugin-engine'
import {
  deriveContract,
  validateConfigFields,
  validateDatabaseConfig,
  validateNeedsDeclarations,
  validateRelations,
} from '@opensaas/stack-core'
import type { OpenSaasConfig } from '@opensaas/stack-core'
import {
  formatConfigRefusals,
  formatFieldValidationErrors,
  formatNeedsClosureErrors,
} from '../commands/generate.js'
import { loadOpenSaasConfig } from './config-load.js'
import { verifyExtensionSubpaths } from './extension-spaces.js'

export interface ConfigValidationResult {
  ok: boolean
  configPath: string
  problems: string[]
}

function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

export function validateResolvedConfig(config: OpenSaasConfig, cwd: string): string[] {
  const fieldErrors = validateConfigFields(config)
  if (fieldErrors.length > 0) return [formatFieldValidationErrors(fieldErrors)]

  const needsErrors = validateNeedsDeclarations(config)
  if (needsErrors.length > 0) return [formatNeedsClosureErrors(needsErrors)]

  const refusals = [...validateDatabaseConfig(config), ...validateRelations(config)]
  if (refusals.length > 0) return [formatConfigRefusals(refusals)]

  try {
    const contractData = deriveContract(config)
    verifyExtensionSubpaths(cwd, contractData)
  } catch (err) {
    return [messageOf(err)]
  }
  return []
}

export async function validateProjectConfig(
  cwd: string,
  configPath?: string,
): Promise<ConfigValidationResult> {
  const resolvedPath = path.resolve(cwd, configPath ?? 'opensaas.config.ts')
  if (!fs.existsSync(resolvedPath)) {
    return {
      ok: false,
      configPath: resolvedPath,
      problems: [`Config file not found: ${resolvedPath}`],
    }
  }

  try {
    const { config: loaded } = await loadOpenSaasConfig(cwd, resolvedPath)
    const config =
      loaded.plugins && loaded.plugins.length > 0
        ? await executeBeforeGenerateHooks(loaded)
        : loaded
    const problems = validateResolvedConfig(config, cwd)
    return { ok: problems.length === 0, configPath: resolvedPath, problems }
  } catch (err) {
    return {
      ok: false,
      configPath: resolvedPath,
      problems: [`Could not load the config: ${messageOf(err)}`],
    }
  }
}
