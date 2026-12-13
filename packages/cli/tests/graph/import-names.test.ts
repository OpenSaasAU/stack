import { describe, expect, test } from 'vitest'
import { parseModule } from '../../src/graph/parse.js'

function namesFor(source: string, specifier = './target.js'): string[][] {
  return parseModule(source, 'entry.ts')
    .imports.filter((found) => found.specifier === specifier)
    .map((found) => found.names)
}

describe('dynamic import names', () => {
  test('a destructured await records the exported names, not the local ones', () => {
    expect(
      namesFor(`export async function run() {
  const { a, b: c } = await import('./target.js')
  return [a, c]
}`),
    ).toEqual([['a', 'b']])
  })

  test('default, string-keyed, defaulted and nested bindings record the outer exported name', () => {
    expect(
      namesFor(`export async function run() {
  const { default: main, 'odd-name': odd, withDefault = 1, nested: { inner } } = (await import('./target.js'))
  return [main, odd, withDefault, inner]
}`),
    ).toEqual([['default', 'nested', 'odd-name', 'withDefault']])
  })

  test('a rest element or a computed key keeps *', () => {
    expect(
      namesFor(`export async function run(key: string) {
  const { a, ...rest } = await import('./target.js')
  const { [key]: picked } = await import('./target.js')
  return [a, rest, picked]
}`),
    ).toEqual([['*'], ['*']])
  })

  test('a .then callback that destructures its parameter records those names', () => {
    expect(
      namesFor(`export const loaded = import('./target.js').then(({ a, b: c }) => [a, c])`),
    ).toEqual([['a', 'b']])
    expect(
      namesFor(`export const loaded = import('./target.js').then(function ({ a }) { return a })`),
    ).toEqual([['a']])
  })

  test('a .then callback with a module parameter records the members it reads', () => {
    expect(
      namesFor(`export const loaded = import('./target.js').then((mod) => mod.a + mod.b.c)`),
    ).toEqual([['a', 'b']])
    expect(
      namesFor(`export const loaded = import('./target.js').then((mod) => use(mod))
declare function use(value: unknown): unknown`),
    ).toEqual([['*']])
  })

  test('a .then with no callback parameter, or no callback, keeps *', () => {
    expect(namesFor(`export const loaded = import('./target.js').then(() => 1)`)).toEqual([['*']])
    expect(
      namesFor(`export const loaded = import('./target.js').then(handle)
declare function handle(value: unknown): unknown`),
    ).toEqual([['*']])
  })

  test('a member read off the awaited module records that member', () => {
    expect(
      namesFor(`export async function run() {
  return (await import('./target.js')).a
}`),
    ).toEqual([['a']])
  })

  test('a const bound to the module records its members when every use is a member access', () => {
    expect(
      namesFor(`export async function run() {
  const mod = await import('./target.js')
  mod.b = 2
  return mod.a(mod?.c)
}`),
    ).toEqual([['a', 'b', 'c']])
  })

  test('a const bound to the module keeps * when it is used any other way', () => {
    const shapes = [
      'return mod',
      'return { ...mod }',
      "return mod['a']",
      'return use(mod)',
      'return { mod }',
      'const other = mod; return other',
    ]
    for (const shape of shapes) {
      expect(
        namesFor(`export async function run() {
  const mod = await import('./target.js')
  ${shape}
}
declare function use(value: unknown): unknown`),
      ).toEqual([['*']])
    }
  })

  test('an exported binding keeps *, an exported destructuring keeps its names', () => {
    expect(
      namesFor(`export const mod = await import('./target.js')
mod.a()`),
    ).toEqual([['*']])
    expect(
      namesFor(`export let mod = await import('./target.js')
mod.a()`),
    ).toEqual([['*']])
    expect(namesFor(`export const { a } = await import('./target.js')`)).toEqual([['a']])
  })

  test('a var binding, an assignment target and an unawaited import keep *', () => {
    expect(
      namesFor(`export async function run() {
  var mod = await import('./target.js')
  return mod.a
}`),
    ).toEqual([['*']])
    expect(
      namesFor(`let a: unknown
export async function run() {
  ;({ a } = await import('./target.js'))
}`),
    ).toEqual([['*']])
    expect(namesFor(`export const pending = import('./target.js')`)).toEqual([['*']])
  })

  test('two same-named module bindings in separate scopes are read separately', () => {
    expect(
      namesFor(
        `export async function one() {
  const mod = await import('./target.js')
  return mod.a
}
export async function two() {
  const mod = await import('./other.js')
  return use(mod)
}
declare function use(value: unknown): unknown`,
      ),
    ).toEqual([['a']])
    expect(
      namesFor(
        `export async function one() {
  const mod = await import('./target.js')
  return mod.a
}
export async function two() {
  const mod = await import('./other.js')
  return use(mod)
}
declare function use(value: unknown): unknown`,
        './other.js',
      ),
    ).toEqual([['*']])
  })

  test('a binding declared in a switch case is read across the whole switch', () => {
    expect(
      namesFor(`export async function run(step: number) {
  switch (step) {
    case 1:
      const mod = await import('./target.js')
      return mod.a
    case 2:
      return use(mod)
  }
}
declare function use(value: unknown): unknown`),
    ).toEqual([['*']])
  })

  test('a .then function expression that reads arguments keeps *', () => {
    expect(
      namesFor(
        `export const loaded = import('./target.js').then(function (mod) { return [mod.a, arguments[0]] })`,
      ),
    ).toEqual([['*']])
  })

  test('a shadowing declaration of the same name inside the scope keeps *', () => {
    expect(
      namesFor(`export async function run() {
  const mod = await import('./target.js')
  return [mod.a, [1].map((mod) => mod)]
}`),
    ).toEqual([['*']])
  })

  test('require keeps *', () => {
    expect(namesFor(`const { a } = require('./target.js')\nexport { a }`)).toEqual([['*']])
  })
})

describe('namespace import names', () => {
  test('records the members read when every use is a member access', () => {
    expect(
      namesFor(`import * as ns from './target.js'
export const value = ns.a + ns.b.c + ns.a
export type Shape = ns.Shape`),
    ).toEqual([['Shape', 'a', 'b']])
  })

  test('a default import beside the namespace keeps default', () => {
    expect(
      namesFor(`import main, * as ns from './target.js'
export const value = [main, ns.a]`),
    ).toEqual([['default', 'a']])
  })

  test('any other use keeps *', () => {
    const shapes = [
      'export const value = use(ns)',
      'export const value = { ...ns }',
      "export const value = ns['a']",
      'export { ns }',
      'export const value = { ns }',
      'export type Whole = typeof ns',
      'export const value = [ns.a, use(ns)]',
    ]
    for (const shape of shapes) {
      expect(
        namesFor(`import * as ns from './target.js'
${shape}
declare function use(value: unknown): unknown`),
      ).toEqual([['*']])
    }
  })

  test('an unused namespace import keeps *', () => {
    expect(namesFor(`import * as ns from './target.js'`)).toEqual([['*']])
  })

  test('a property or key that only shares the name is not a use', () => {
    expect(
      namesFor(`import * as ns from './target.js'
const holder = { ns: 1 }
export const value = [holder.ns, ns.a]`),
    ).toEqual([['a']])
  })

  test('export * as ns re-exports keep *', () => {
    expect(namesFor(`export * as ns from './target.js'`)).toEqual([['*']])
  })
})
