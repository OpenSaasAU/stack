import { isRelationshipField } from '../fields/index.js'
import type { ListConfig, TypeInfo } from '../config/types.js'
import type { ListIdValue } from '../contract/id-boundary.js'
import { jsonSafeClone } from '../lib/json-safe-clone.js'
import type { SecuredQuery } from '../secured/read.js'

type FormValues = Record<string, unknown>

function idOf(related: unknown): string | null {
  if (typeof related !== 'object' || related === null || !('id' in related)) return null
  return typeof related.id === 'string' || typeof related.id === 'number'
    ? String(related.id)
    : null
}

function isToOne(listConfig: ListConfig<TypeInfo>, fieldName: string): boolean {
  const field = listConfig.fields[fieldName]
  return isRelationshipField(field) && !field.many
}

function isToMany(listConfig: ListConfig<TypeInfo>, fieldName: string): boolean {
  const field = listConfig.fields[fieldName]
  return isRelationshipField(field) && field.many === true
}

/**
 * The values of `fieldNames` in one row as an edit form holds them: read as the
 * session, a to-one as its related id, the rest as the browser is sent them. A
 * value the session may not read is absent.
 */
export async function readFormValues(args: {
  read: SecuredQuery
  listConfig: ListConfig<TypeInfo>
  id: ListIdValue
  fieldNames: readonly string[]
}): Promise<FormValues | null> {
  const { read, listConfig, id } = args
  const names = args.fieldNames.filter(
    (name) => Object.hasOwn(listConfig.fields, name) && !isToMany(listConfig, name),
  )
  const row = await names
    .filter((name) => isToOne(listConfig, name))
    .reduce(
      (query, name) => query.include(name, (related) => related.select('id')),
      read.where({ id: { equals: id } }),
    )
    .first()
  if (row === null) return null

  const values: FormValues = {}
  for (const name of names) {
    if (!Object.hasOwn(row, name)) continue
    const transform = listConfig.fields[name].ui?.valueForClientSerialization
    if (isToOne(listConfig, name)) values[name] = idOf(row[name])
    else values[name] = transform ? transform({ value: row[name] }) : row[name]
  }
  return jsonSafeClone(values)
}

function fingerprint(value: unknown): string {
  return JSON.stringify(value ?? null, (_key, entry: unknown) =>
    typeof entry === 'bigint' ? `${entry}n` : entry,
  )
}

function sameValue(left: unknown, right: unknown): boolean {
  return fingerprint(left) === fingerprint(right)
}

function writtenValue(listConfig: ListConfig<TypeInfo>, name: string, value: unknown): unknown {
  if (!isToOne(listConfig, name)) return value
  return typeof value === 'object' && value !== null && 'connect' in value
    ? idOf(value.connect)
    : value
}

/**
 * The fields of `data` stored differently from what the form opened with, with
 * their stored values, or `null` when the session cannot see the row. A field
 * already holding what `data` would write is not one, and neither is a field
 * whose `resolveOutput` answers differently on every read.
 */
export async function changedSinceOpened(args: {
  read: SecuredQuery
  listConfig: ListConfig<TypeInfo>
  id: ListIdValue
  data: Readonly<FormValues>
  opened: Readonly<FormValues>
}): Promise<FormValues | null> {
  const { listConfig, data, opened } = args
  const current = await readFormValues({ ...args, fieldNames: Object.keys(data) })
  if (current === null) return null

  const differing = Object.entries(current).filter(
    ([name, value]) =>
      Object.hasOwn(opened, name) &&
      !sameValue(value, opened[name]) &&
      !sameValue(value, writtenValue(listConfig, name, data[name])),
  )
  if (differing.length === 0) return {}

  const again = await readFormValues({ ...args, fieldNames: differing.map(([name]) => name) })
  return Object.fromEntries(differing.filter(([name, value]) => sameValue(value, again?.[name])))
}
