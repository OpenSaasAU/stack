import { readFileSync, statSync } from 'node:fs'
import { builtinModules } from 'node:module'
import path from 'node:path'
import ts from 'typescript'

export const SOURCE_EXTENSIONS = ['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs']
export const DECLARATION_FILE = /\.d\.[cm]?ts$/

const PACKAGE_SPECIFIER = /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*(?:\/.*)?$/
const BUILTINS = new Set(builtinModules.flatMap((name) => [name, name.split('/')[0] ?? name]))
const EXPORT_CONDITIONS = ['source', 'import', 'module', 'node', 'default', 'require']

export type ResolutionKind = 'local' | 'alias' | 'workspace' | 'builtin' | 'package' | 'unresolved'

export type Resolution =
  | { resolution: 'local' | 'alias' | 'workspace'; to: string; package: string | null }
  | { resolution: 'builtin' | 'package'; to: null; package: string }
  | { resolution: 'unresolved'; to: null; package: string | null }

export interface PackageManifest {
  name?: unknown
  exports?: unknown
  main?: unknown
  module?: unknown
}

export interface WorkspacePackage {
  name: string
  dir: string
  manifest: PackageManifest
}

interface PathsConfig {
  base: string
  paths: Array<{ pattern: string; targets: string[] }>
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function packageNameOf(specifier: string): string {
  const parts = specifier.split('/')
  return specifier.startsWith('@') ? parts.slice(0, 2).join('/') : (parts[0] ?? specifier)
}

function exportTarget(entry: unknown): string | null {
  if (typeof entry === 'string') return entry
  if (Array.isArray(entry)) {
    for (const item of entry) {
      const target = exportTarget(item)
      if (target) return target
    }
    return null
  }
  if (isRecord(entry)) {
    for (const condition of EXPORT_CONDITIONS) {
      const target = exportTarget(entry[condition])
      if (target) return target
    }
  }
  return null
}

function exportsMap(exportsField: unknown): Record<string, unknown> | null {
  if (exportsField === undefined) return null
  if (!isRecord(exportsField) || !Object.keys(exportsField).some((k) => k.startsWith('.'))) {
    return { '.': exportsField }
  }
  return exportsField
}

function exportedTarget(map: Record<string, unknown>, subpath: string): string | null {
  if (subpath in map) return exportTarget(map[subpath])
  const wildcards = Object.keys(map)
    .filter((key) => key.includes('*'))
    .sort((a, b) => b.length - a.length || (a < b ? -1 : 1))
  for (const key of wildcards) {
    const [prefix = '', suffix = ''] = key.split('*')
    if (
      subpath.startsWith(prefix) &&
      subpath.endsWith(suffix) &&
      subpath.length >= key.length - 1
    ) {
      const middle = subpath.slice(prefix.length, subpath.length - suffix.length)
      const target = exportTarget(map[key])
      if (target) return target.split('*').join(middle)
    }
  }
  return null
}

function extendsList(config: Record<string, unknown>): string[] {
  const value = config.extends
  if (typeof value === 'string') return [value]
  if (Array.isArray(value)) return value.filter((v): v is string => typeof v === 'string')
  return []
}

function readTsconfig(file: string): Record<string, unknown> | null {
  const read = ts.readConfigFile(file, (p) => readFileSync(p, 'utf8'))
  const config: unknown = read.config
  return read.error || !isRecord(config) ? null : config
}

function matchPaths(config: PathsConfig, specifier: string): string[] {
  const exact = config.paths.find((p) => !p.pattern.includes('*') && p.pattern === specifier)
  if (exact) return exact.targets
  let best: { prefixLength: number; targets: string[]; middle: string } | null = null
  for (const { pattern, targets } of config.paths) {
    const star = pattern.indexOf('*')
    if (star < 0) continue
    const prefix = pattern.slice(0, star)
    const suffix = pattern.slice(star + 1)
    if (
      specifier.length >= prefix.length + suffix.length &&
      specifier.startsWith(prefix) &&
      specifier.endsWith(suffix) &&
      (!best || prefix.length > best.prefixLength)
    ) {
      best = {
        prefixLength: prefix.length,
        targets,
        middle: specifier.slice(prefix.length, specifier.length - suffix.length),
      }
    }
  }
  if (!best) return []
  const middle = best.middle
  return best.targets.map((t) => t.split('*').join(middle))
}

export class Resolver {
  private readonly root: string
  private readonly packages: WorkspacePackage[]
  private readonly fileCache = new Map<string, boolean>()
  private readonly tsconfigByDir = new Map<string, PathsConfig | null>()
  private readonly packageByDir = new Map<string, string | null>()
  private readonly packageNameByDir: Map<string, string>

  constructor(root: string, packages: WorkspacePackage[]) {
    this.root = root
    this.packages = [...packages].sort((a, b) => b.name.length - a.name.length)
    this.packageNameByDir = new Map(packages.map((p) => [p.dir, p.name]))
  }

  relative(file: string): string {
    return path.relative(this.root, file).split(path.sep).join('/')
  }

  packageOf(file: string): string | null {
    return this.packageOfDir(path.dirname(file))
  }

  resolve(specifier: string, importer: string): Resolution {
    if (specifier.startsWith('.') || specifier.startsWith('/')) {
      const file = this.resolveFile(path.resolve(path.dirname(importer), specifier))
      return file
        ? this.local('local', file)
        : { resolution: 'unresolved', to: null, package: null }
    }
    if (!specifier.startsWith('node:')) {
      const config = this.pathsFor(path.dirname(importer))
      if (config) {
        for (const target of matchPaths(config, specifier)) {
          const file = this.resolveFile(path.resolve(config.base, target))
          if (file) return this.local('alias', file)
        }
      }
    }
    const owner = this.packages.find(
      (p) => specifier === p.name || specifier.startsWith(p.name + '/'),
    )
    if (owner) {
      const file = this.resolveWorkspaceSubpath(owner, '.' + specifier.slice(owner.name.length))
      return file
        ? this.local('workspace', file)
        : { resolution: 'unresolved', to: null, package: owner.name }
    }
    if (specifier.startsWith('node:') || BUILTINS.has(specifier)) {
      return { resolution: 'builtin', to: null, package: specifier.replace(/^node:/, '') }
    }
    if (PACKAGE_SPECIFIER.test(specifier)) {
      return { resolution: 'package', to: null, package: packageNameOf(specifier) }
    }
    return { resolution: 'unresolved', to: null, package: null }
  }

  private isFile(candidate: string): boolean {
    const cached = this.fileCache.get(candidate)
    if (cached !== undefined) return cached
    let result = false
    try {
      result = statSync(candidate).isFile()
    } catch {
      result = false
    }
    this.fileCache.set(candidate, result)
    return result
  }

  private resolveFile(base: string): string | null {
    const candidates: string[] = []
    const stem = base.replace(/\.(?:[cm]?js|jsx)$/, '')
    for (const ext of SOURCE_EXTENSIONS) candidates.push(stem + ext)
    candidates.push(base)
    for (const ext of SOURCE_EXTENSIONS) candidates.push(path.join(base, 'index' + ext))
    return candidates.find((c) => this.isFile(c) && !DECLARATION_FILE.test(c)) ?? null
  }

  private resolvePackageTarget(dir: string, target: string): string | null {
    const mapped = target.replace(/^\.\/dist\//, './src/')
    return this.resolveFile(path.join(dir, mapped)) ?? this.resolveFile(path.join(dir, target))
  }

  private resolveWorkspaceSubpath(pkg: WorkspacePackage, subpath: string): string | null {
    const map = exportsMap(pkg.manifest.exports)
    if (map) {
      const target = exportedTarget(map, subpath)
      return target ? this.resolvePackageTarget(pkg.dir, target) : null
    }
    if (subpath === '.') {
      for (const field of [pkg.manifest.module, pkg.manifest.main]) {
        if (typeof field === 'string') {
          const found = this.resolvePackageTarget(pkg.dir, field)
          if (found) return found
        }
      }
      return (
        this.resolveFile(path.join(pkg.dir, 'src/index')) ??
        this.resolveFile(path.join(pkg.dir, 'index'))
      )
    }
    return (
      this.resolveFile(path.join(pkg.dir, 'src', subpath)) ??
      this.resolveFile(path.join(pkg.dir, subpath))
    )
  }

  private loadPathsConfig(file: string, seen = new Set<string>()): PathsConfig | null {
    if (seen.has(file) || !this.isFile(file)) return null
    seen.add(file)
    const config = readTsconfig(file)
    if (!config) return null
    let inherited: PathsConfig | null = null
    let inheritedBaseUrl: string | null = null
    for (const parent of extendsList(config)) {
      if (!parent.startsWith('.')) continue
      let parentFile = path.resolve(path.dirname(file), parent)
      if (!parentFile.endsWith('.json')) parentFile += '.json'
      const loaded = this.loadPathsConfig(parentFile, seen)
      if (loaded) inherited = loaded
      const parentConfig = this.isFile(parentFile) ? readTsconfig(parentFile) : null
      const parentOptions =
        parentConfig && isRecord(parentConfig.compilerOptions) ? parentConfig.compilerOptions : null
      if (parentOptions && typeof parentOptions.baseUrl === 'string') {
        inheritedBaseUrl = path.resolve(path.dirname(parentFile), parentOptions.baseUrl)
      }
    }
    const options = isRecord(config.compilerOptions) ? config.compilerOptions : {}
    const baseUrl =
      typeof options.baseUrl === 'string'
        ? path.resolve(path.dirname(file), options.baseUrl)
        : inheritedBaseUrl
    if (!isRecord(options.paths)) {
      if (inherited && baseUrl) return { ...inherited, base: baseUrl }
      return inherited
    }
    const paths: PathsConfig['paths'] = []
    for (const [pattern, targets] of Object.entries(options.paths)) {
      if (!Array.isArray(targets)) continue
      paths.push({ pattern, targets: targets.filter((t): t is string => typeof t === 'string') })
    }
    return { base: baseUrl ?? path.dirname(file), paths }
  }

  private pathsFor(dir: string): PathsConfig | null {
    const cached = this.tsconfigByDir.get(dir)
    if (cached !== undefined) return cached
    const own = path.join(dir, 'tsconfig.json')
    let result: PathsConfig | null
    if (this.isFile(own)) result = this.loadPathsConfig(own)
    else if (dir === this.root || !dir.startsWith(this.root)) result = null
    else result = this.pathsFor(path.dirname(dir))
    this.tsconfigByDir.set(dir, result)
    return result
  }

  private packageOfDir(dir: string): string | null {
    const cached = this.packageByDir.get(dir)
    if (cached !== undefined) return cached
    let result: string | null = this.packageNameByDir.get(dir) ?? null
    if (result === null && dir !== this.root && dir.startsWith(this.root)) {
      result = this.packageOfDir(path.dirname(dir))
    }
    this.packageByDir.set(dir, result)
    return result
  }

  private local(kind: 'local' | 'alias' | 'workspace', file: string): Resolution {
    return { resolution: kind, to: this.relative(file), package: this.packageOf(file) }
  }
}
