import { createJiti } from 'jiti'
import { resolveTsconfigAlias } from '../generator/tsconfig-alias.js'
import { isRecord } from './access-report.js'

/** One kind of person an app's access rules are asked about. */
export interface AccessPerson {
  name: string
  description: string
  /** What the app's rules receive as `session`: null for someone signed out. */
  session: Record<string, unknown> | null
}

const PERSON_KEYS: ReadonlySet<string> = new Set(['name', 'description', 'session'])

function parsePerson(value: unknown, at: string): AccessPerson {
  if (!isRecord(value)) throw new Error(`${at} must be an object`)
  const { name, description, session } = value
  if (typeof name !== 'string' || name === '') {
    throw new Error(`${at}: name must be a non-empty string`)
  }
  const named = `${at} (${name})`
  const unknown = Object.keys(value).find((key) => !PERSON_KEYS.has(key))
  if (unknown !== undefined) throw new Error(`${named}: ${unknown} is not a known field`)
  if (typeof description !== 'string' || description === '') {
    throw new Error(`${named}: description must be a non-empty string`)
  }
  if (session !== null && !isRecord(session)) {
    throw new Error(`${named}: session must be an object, or null for someone signed out`)
  }
  return { name, description, session }
}

/** The people a module's default export lists, checked. Throws naming `file` and the person. */
export async function loadAccessPeople(
  cwd: string,
  file: string,
  resolvedPath: string,
): Promise<AccessPerson[]> {
  const jiti = createJiti(cwd, { alias: resolveTsconfigAlias(cwd).alias })
  const exported: unknown = await jiti.import(resolvedPath, { default: true })
  if (!Array.isArray(exported)) {
    throw new Error(`${file} must export a list of people as its default export`)
  }
  if (exported.length === 0) throw new Error(`${file} must name at least one person`)
  const taken = new Set<string>()
  return exported.map((value: unknown, index) => {
    const at = `${file} person ${index}`
    const person = parsePerson(value, at)
    if (taken.has(person.name)) throw new Error(`${at} (${person.name}): the name is already taken`)
    taken.add(person.name)
    return person
  })
}
