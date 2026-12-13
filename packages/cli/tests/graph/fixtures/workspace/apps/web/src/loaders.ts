import fs = require('fs')
import type { Shape } from '@demo/kit'

export { clamp } from './utils/math.js'
export * from './lib/slug.js'
export type { Shape }
export type { Shape as KitShape } from '@demo/kit'

export async function later(): Promise<unknown> {
  const os = require('node:os')
  return [fs, os, await import('./lib/actions.js')]
}
