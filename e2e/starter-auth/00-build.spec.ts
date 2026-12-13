import { test, expect } from '@playwright/test'
import * as path from 'path'
import * as fs from 'fs'

const exampleDir = path.join(process.cwd(), 'examples/starter-auth')

test.describe('Build Validation', () => {
  test('should have valid production build artifacts', async () => {
    const nextBuildDir = path.join(exampleDir, '.next')
    expect(fs.existsSync(nextBuildDir)).toBe(true)

    const serverFile = path.join(nextBuildDir, 'standalone/server.js')
    const buildManifest = path.join(nextBuildDir, 'build-manifest.json')

    const hasStandaloneBuild = fs.existsSync(serverFile)
    const hasBuildManifest = fs.existsSync(buildManifest)

    expect(hasStandaloneBuild || hasBuildManifest).toBe(true)

    console.log('Production build artifacts validated!')
  })

  test('should have generated the contract and the bundle', async () => {
    for (const generated of [
      'prisma/contract.ts',
      'prisma/contract.json',
      'prisma/contract.d.ts',
      'prisma.config.ts',
      '.opensaas/types.ts',
      '.opensaas/context.ts',
    ]) {
      expect(fs.existsSync(path.join(exampleDir, generated)), generated).toBe(true)
    }

    console.log('Contract and bundle validated!')
  })

  test('should have all required dependencies installed', async () => {
    const nodeModulesPath = path.join(exampleDir, 'node_modules')
    expect(fs.existsSync(nodeModulesPath)).toBe(true)

    const criticalDeps = [
      '@opensaas/stack-core',
      '@opensaas/stack-auth',
      '@opensaas/stack-ui',
      'next',
      'react',
      'better-auth',
      '@prisma/orm-postgres',
      'prisma',
    ]

    for (const dep of criticalDeps) {
      const depPath = path.join(nodeModulesPath, dep)
      expect(fs.existsSync(depPath)).toBe(true)
    }
  })

  test('should have valid environment configuration', async () => {
    const envExamplePath = path.join(exampleDir, '.env.example')

    expect(fs.existsSync(envExamplePath)).toBe(true)

    const envExample = fs.readFileSync(envExamplePath, 'utf-8')

    expect(envExample).toContain('DATABASE_URL')
    expect(envExample).toContain('BETTER_AUTH_SECRET')
    expect(envExample).toContain('BETTER_AUTH_URL')
  })

  test('should have valid Next.js configuration', async () => {
    const nextConfigPath = path.join(exampleDir, 'next.config.mjs')

    expect(fs.existsSync(nextConfigPath)).toBe(true)

    const configContent = fs.readFileSync(nextConfigPath, 'utf-8')
    expect(configContent).toContain('export default')
  })

  test('should have valid opensaas.config.ts', async () => {
    const configPath = path.join(exampleDir, 'opensaas.config.ts')

    expect(fs.existsSync(configPath)).toBe(true)

    const configContent = fs.readFileSync(configPath, 'utf-8')
    expect(configContent).toContain('export default config')
    expect(configContent).toContain('authPlugin')
    expect(configContent).toContain('lists')
  })
})
