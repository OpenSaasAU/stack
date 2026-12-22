import fs from 'fs-extra'
import path from 'path'

/**
 * The relative paths, inside a scaffolded project, that make up the AI bundle.
 * Removing exactly these (and nothing else) is what "opting out" means.
 */
export const aiBundlePaths: readonly string[] = ['.mcp.json', 'AGENTS.md', 'CLAUDE.md']

/** Registers the project's own MCP server in its `.mcp.json`, for a project scaffolded without it. */
export const addMcpServerCommand =
  'claude mcp add --scope project opensaas-stack -- node node_modules/@opensaas/stack-cli/bin/opensaas.js mcp start'

/**
 * Remove the AI development-tooling bundle from a scaffolded project unless it
 * is enabled. The decision is driven only by `enableMCP`; the sole side effect
 * is deleting the bundle paths under `targetDir`. It is a no-op (and removes
 * nothing) when AI tooling is enabled, so callers can invoke it unconditionally.
 *
 * @returns the relative paths that were removed (empty when AI tooling is kept).
 */
export async function removeAiTooling(
  targetDir: string,
  enableMCP: boolean,
): Promise<readonly string[]> {
  if (enableMCP) return []

  const removed: string[] = []
  for (const relativePath of aiBundlePaths) {
    const fullPath = path.join(targetDir, relativePath)
    if (await fs.pathExists(fullPath)) {
      await fs.remove(fullPath)
      removed.push(relativePath)
    }
  }
  return removed
}
