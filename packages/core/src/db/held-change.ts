import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import * as path from 'node:path'
import { z } from 'zod'
import { describeSelf, identifiesLiveProcess, processClaimSchema } from './process-identity.js'

const heldChangeSchema = processClaimSchema.extend({ message: z.string().min(1) })

function heldChangePath(cwd: string): string {
  return path.join(/*turbopackIgnore: true*/ cwd, '.opensaas', 'held-change.json')
}

/**
 * Thrown by the generated context while `opensaas dev` holds a schema change
 * back: the app has already loaded the edited config, and the contract and
 * database are still the previous ones.
 */
export class HeldSchemaChangeError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'HeldSchemaChangeError'
  }
}

/** Publishes that the calling dev loop is holding a schema change back. */
export function writeHeldChange(cwd: string, message: string): void {
  const file = heldChangePath(cwd)
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, JSON.stringify({ ...describeSelf(), message }), 'utf8')
}

/** Withdraws what {@link writeHeldChange} published. */
export function clearHeldChange(cwd: string): void {
  rmSync(heldChangePath(cwd), { force: true })
}

/**
 * Throws when a live dev loop is holding a schema change back for the project
 * at `cwd`. Reads nothing in production, and ignores a record whose loop is gone.
 *
 * @throws {HeldSchemaChangeError}
 */
export function assertNoHeldChange(cwd: string = process.cwd()): void {
  if (process.env.NODE_ENV === 'production') return
  let parsed: unknown
  try {
    parsed = JSON.parse(readFileSync(/*turbopackIgnore: true*/ heldChangePath(cwd), 'utf8'))
  } catch {
    return
  }
  const held = heldChangeSchema.safeParse(parsed)
  if (!held.success || !identifiesLiveProcess(held.data)) return
  throw new HeldSchemaChangeError(held.data.message)
}
