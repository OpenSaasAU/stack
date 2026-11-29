import type {
  ColumnTypeDescriptor,
  ContractColumnDescriptor,
  ContractFieldDescriptor,
  ContractRelationDescriptor,
  ExtensionDescriptor,
  FieldConfig,
  ListConfig,
  ListIndex,
  OpenSaasConfig,
  RelationshipField,
  TypeInfo,
} from '../config/types.js'
import { isRelationshipField } from '../fields/index.js'
import { walkContractMembers } from '../members/claims.js'
import {
  listMembersFromDescriptors,
  unhandledMember,
  type ListMember,
  type ListMemberTable,
  type ListMembers,
} from '../members/list-members.js'
import { idColumn, pgType, resolveIdStrategy } from './strategy.js'
import type {
  ContractColumn,
  ContractCompositeForeignKey,
  ContractData,
  ContractEnum,
  ContractIndex,
  ContractModel,
} from './types.js'

const DEFAULT_NAMESPACE = 'public'

export { idColumn, resolveIdStrategy, resolveListTimestamps } from './strategy.js'

type NativeType = {
  type: string
  /** How many arguments the constructor takes, as an inclusive range. */
  arity: [number, number]
  /** The single argument is a fractional-seconds precision, 0–6. */
  precision?: true
}

/**
 * The Postgres constructors `db.nativeType` may name, keyed by their
 * lower-cased spelling, and the pack type each folds to. Every entry is one
 * the builder feed lowers to its own column descriptor.
 */
const NATIVE_TYPES: Record<string, NativeType> = {
  text: { type: 'text', arity: [0, 0] },
  varchar: { type: 'varchar', arity: [1, 1] },
  char: { type: 'char', arity: [1, 1] },
  uuid: { type: 'uuid', arity: [0, 0] },
  integer: { type: 'int', arity: [0, 0] },
  int: { type: 'int', arity: [0, 0] },
  smallint: { type: 'smallint', arity: [0, 0] },
  bigint: { type: 'bigint', arity: [0, 0] },
  decimal: { type: 'decimal', arity: [0, 2] },
  numeric: { type: 'decimal', arity: [0, 2] },
  doubleprecision: { type: 'float', arity: [0, 0] },
  real: { type: 'real', arity: [0, 0] },
  boolean: { type: 'boolean', arity: [0, 0] },
  date: { type: 'date', arity: [0, 0] },
  timestamp: { type: 'timestamp', arity: [0, 1], precision: true },
  timestamptz: { type: 'timestamptz', arity: [0, 1], precision: true },
  time: { type: 'time', arity: [0, 1], precision: true },
  json: { type: 'json', arity: [0, 0] },
  jsonb: { type: 'jsonb', arity: [0, 0] },
  bytea: { type: 'bytes', arity: [0, 0] },
}

function nativeTypeError(listKey: string, fieldKey: string, nativeType: string, detail: string) {
  return new Error(
    `List "${listKey}": fields.${fieldKey} sets db.nativeType "${nativeType}", ${detail}`,
  )
}

/**
 * Fold a `db.nativeType` override (`VarChar(255)`, `Date`, `Decimal(10, 2)`,
 * `Timestamptz(3)`) into the column's type descriptor. Only the constructors
 * in {@link NATIVE_TYPES} are recognised, each with its own argument count;
 * anything else is a generate-time error naming the field.
 */
function foldNativeType(
  listKey: string,
  fieldKey: string,
  type: ColumnTypeDescriptor,
  nativeType: string | undefined,
): ColumnTypeDescriptor {
  if (nativeType === undefined) return type
  const match = /^\s*([A-Za-z]+)\s*(?:\(\s*([^)]*)\))?\s*$/.exec(nativeType)
  const native = match ? NATIVE_TYPES[match[1].toLowerCase()] : undefined
  if (!match || native === undefined) {
    throw nativeTypeError(
      listKey,
      fieldKey,
      nativeType,
      `which is not a Postgres type the contract can carry. Supported: ${Object.keys(NATIVE_TYPES).join(', ')} (with their arguments).`,
    )
  }
  const args = (match[2] ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .map((part) => {
      const n = Number(part)
      if (!Number.isInteger(n)) {
        throw nativeTypeError(
          listKey,
          fieldKey,
          nativeType,
          `whose argument "${part}" is not an integer.`,
        )
      }
      return n
    })
  const [min, max] = native.arity
  if (args.length < min || args.length > max) {
    const expected =
      min === max ? `${min} argument${min === 1 ? '' : 's'}` : `between ${min} and ${max} arguments`
    throw nativeTypeError(
      listKey,
      fieldKey,
      nativeType,
      `but ${match[1]} takes ${expected}${min > 0 && args.length === 0 ? ` — write ${match[1]}(n)` : ''}.`,
    )
  }
  if (native.precision && args.length === 1 && (args[0] < 0 || args[0] > 6)) {
    throw nativeTypeError(
      listKey,
      fieldKey,
      nativeType,
      `but a fractional-seconds precision must be between 0 and 6.`,
    )
  }
  return pgType(native.type, args)
}

function toContractColumn(
  listKey: string,
  fieldKey: string,
  descriptor: ContractColumnDescriptor,
): ContractColumn {
  const { nativeType, ...rest } = descriptor
  return { ...rest, type: foldNativeType(listKey, fieldKey, descriptor.type, nativeType) }
}

const TIMESTAMP_DEFAULT_TYPES = new Set(['timestamp', 'timestamptz'])

function resolveTimestampDefault(config: OpenSaasConfig): ColumnTypeDescriptor | undefined {
  const nativeType = config.db.defaults?.timestamp?.nativeType
  if (nativeType === undefined) return undefined
  let type: ColumnTypeDescriptor
  try {
    type = foldNativeType('', '', pgType('dateTime'), nativeType)
  } catch (error) {
    const detail =
      error instanceof Error ? error.message.replace(/^.*?sets db\.nativeType "[^"]*", /, '') : ''
    throw new Error(`db.defaults.timestamp.nativeType "${nativeType}" is invalid: ${detail}`)
  }
  if (!TIMESTAMP_DEFAULT_TYPES.has(type.type)) {
    throw new Error(
      `db.defaults.timestamp.nativeType "${nativeType}" is not a timestamp type. Use Timestamp or Timestamptz, with an optional precision (Timestamp(3)).`,
    )
  }
  return type
}

type FieldLevelIndex = {
  fieldKey: string
  isIndexed: true | 'unique'
  /**
   * The constraint is the relationship's default rather than a spelled-out
   * `isIndexed` — the to-one foreign key's index, or the unique constraint the
   * owning side of a one-to-one carries (ADR-0064).
   */
  implicit: boolean
  /** The other end of the one-to-one whose unique constraint this is. */
  oneToOneWith?: string
}

type ModelDraft = {
  model: ContractModel
  /** Column name → the field-level `isIndexed` that already indexes it. */
  fieldLevelIndexes: Map<string, FieldLevelIndex>
}

function readIsIndexed(field: FieldConfig): true | 'unique' | undefined {
  const value: unknown = 'isIndexed' in field ? field.isIndexed : undefined
  return value === true || value === 'unique' ? value : undefined
}

function requireList(config: OpenSaasConfig, listKey: string, from: string): void {
  if (!config.lists[listKey]) {
    throw new Error(`${from} references list "${listKey}", which is not in the config`)
  }
}

function assertRelationEnds(
  listKey: string,
  fieldKey: string,
  field: RelationshipField,
  descriptor: ContractRelationDescriptor,
  config: OpenSaasConfig,
): void {
  const from = `List "${listKey}": fields.${fieldKey}`
  requireList(config, descriptor.target, from)
  const targetList = config.lists[descriptor.target]
  const inverseKey = `${descriptor.target}.${descriptor.inverse.field}`

  if (descriptor.many && descriptor.inverse.synthetic) {
    throw new Error(
      `${from} is many: true with the list-only ref "${field.ref}" — an implicit many-to-many, which the ` +
        `contract cannot carry (ADR-0048). Author the junction as its own list.`,
    )
  }
  if (!descriptor.inverse.synthetic) {
    const inverseField = targetList.fields[descriptor.inverse.field]
    if (!isRelationshipField(inverseField)) {
      throw new Error(
        `${from} refs "${field.ref}", but "${inverseKey}" is not a relationship field`,
      )
    }
    if (inverseField.ref !== `${listKey}.${fieldKey}`) {
      throw new Error(
        `${from} refs "${field.ref}", but "${inverseKey}" refs "${inverseField.ref}" rather than ` +
          `"${listKey}.${fieldKey}" — the two ends of a relationship must name each other`,
      )
    }
    if (descriptor.many && inverseField.many) {
      throw new Error(
        `${from} and list "${descriptor.target}": fields.${descriptor.inverse.field} are both many: true — ` +
          `an implicit many-to-many, which the contract cannot carry (ADR-0048).`,
      )
    }
  }
}

type MemberTable = ReadonlyMap<string, ListMembers>

function memberOf(members: MemberTable, listKey: string, name: string): ListMember | undefined {
  return members.get(listKey)?.members.get(name)
}

function isOneToOne(members: MemberTable, descriptor: ContractRelationDescriptor): boolean {
  const inverse = memberOf(members, descriptor.target, descriptor.inverse.field)
  return inverse?.kind === 'field' && inverse.storage.kind === 'relation' && !inverse.storage.many
}

function inverseForeignKey(
  listKey: string,
  fieldKey: string,
  members: MemberTable,
  descriptor: ContractRelationDescriptor,
): string {
  const inverse = memberOf(members, descriptor.target, descriptor.inverse.field)
  if (
    inverse?.kind === 'field' &&
    inverse.storage.kind === 'relation' &&
    inverse.storage.foreignKey !== undefined
  ) {
    return inverse.storage.foreignKey.name
  }
  throw new Error(
    `List "${listKey}": fields.${fieldKey} does not own its foreign key, and neither does ` +
      `"${descriptor.target}.${descriptor.inverse.field}"`,
  )
}

function recordRelation(
  listKey: string,
  fieldKey: string,
  field: RelationshipField,
  descriptor: ContractRelationDescriptor,
  config: OpenSaasConfig,
  members: MemberTable,
  draft: ModelDraft,
): void {
  const targetList = config.lists[descriptor.target]
  const inverseKey = `${descriptor.target}.${descriptor.inverse.field}`
  const { foreignKey } = descriptor
  if (foreignKey) {
    const targetStrategy = resolveIdStrategy(targetList, config)
    draft.model.columns.push({
      name: foreignKey.name,
      type: idColumn(targetStrategy).type,
      nullable: foreignKey.nullable,
      ...(foreignKey.map !== undefined && foreignKey.map !== foreignKey.name
        ? { map: foreignKey.map }
        : {}),
      ...(foreignKey.unique ? { unique: true } : {}),
      ...(foreignKey.index && !foreignKey.unique ? { index: true } : {}),
    })
    draft.model.foreignKeys.push({
      column: foreignKey.name,
      references: { model: descriptor.target, column: 'id' },
      ...(field.db?.onDelete !== undefined ? { onDelete: field.db.onDelete } : {}),
      ...(field.db?.onUpdate !== undefined ? { onUpdate: field.db.onUpdate } : {}),
    })
    const oneToOne = isOneToOne(members, descriptor)
    if (foreignKey.unique || foreignKey.index) {
      const explicit = field.isIndexed === 'unique' || (field.isIndexed === true && !oneToOne)
      draft.fieldLevelIndexes.set(foreignKey.name, {
        fieldKey,
        isIndexed: foreignKey.unique ? 'unique' : true,
        implicit: !explicit,
        ...(oneToOne ? { oneToOneWith: inverseKey } : {}),
      })
    }
    draft.model.relations.push({
      name: fieldKey,
      target: descriptor.target,
      kind: 'belongsTo',
      column: foreignKey.name,
      oneToOne,
      synthetic: false,
    })
    return
  }

  draft.model.relations.push({
    name: fieldKey,
    target: descriptor.target,
    kind: descriptor.many ? 'hasMany' : 'hasOne',
    column: inverseForeignKey(listKey, fieldKey, members, descriptor),
    oneToOne: !descriptor.many,
    synthetic: false,
  })
}

function resolveIndexColumn(
  members: MemberTable,
  listKey: string,
  entry: string,
  fieldRef: ListIndex['fields'][number],
): string {
  const fieldKey = typeof fieldRef === 'string' ? fieldRef : fieldRef.field
  const member = memberOf(members, listKey, fieldKey)
  const unknown = (): Error =>
    new Error(`${entry} on list "${listKey}" references unknown field "${fieldKey}"`)
  if (member === undefined) throw unknown()
  switch (member.kind) {
    case 'systemField':
      return member.name
    case 'foreignKey':
    case 'partColumn':
    case 'syntheticBackRelation':
      throw unknown()
    case 'field':
      break
    default:
      return unhandledMember(member)
  }
  const { storage } = member
  switch (storage.kind) {
    case 'relation':
      if (storage.many) {
        throw new Error(
          `${entry} on list "${listKey}" references to-many relationship field "${fieldKey}", which has no single database column`,
        )
      }
      if (storage.foreignKey === undefined) {
        throw new Error(
          `${entry} on list "${listKey}" references relationship field "${fieldKey}", which does not own a foreign key column on this model (the other side of the relationship owns it)`,
        )
      }
      return storage.foreignKey.name
    case 'columns':
      throw new Error(
        `${entry} on list "${listKey}" references field "${fieldKey}", which maps to more than one database column and cannot be used in a model-level index`,
      )
    case 'computed':
      throw new Error(
        `${entry} on list "${listKey}" references virtual field "${fieldKey}", which has no database column`,
      )
    case 'column':
      return fieldKey
  }
}

/**
 * A single-field entry on a column a field-level constraint already covers:
 * a spelled-out `isIndexed` is a genuine duplicate and is refused; a
 * relationship's default index, or the one-to-one's implicit unique, yields
 * to the entry — which then names the constraint — except that a plain
 * index cannot stand in for the unique that makes a one-to-one.
 */
function adoptFieldLevelIndex(
  listKey: string,
  draft: ModelDraft,
  entry: string,
  column: string,
  collision: FieldLevelIndex,
  unique: boolean,
): void {
  if (!collision.implicit) {
    const value = collision.isIndexed === 'unique' ? `'unique'` : 'true'
    throw new Error(
      `${entry} on list "${listKey}" duplicates the constraint already produced by field "${collision.fieldKey}"'s isIndexed: ${value} — both would emit an index on "${column}"; remove one of them`,
    )
  }
  if (collision.isIndexed === 'unique' && !unique) {
    throw new Error(
      `${entry} on list "${listKey}" names field "${collision.fieldKey}", the owning side of the one-to-one with ` +
        `"${collision.oneToOneWith}", whose column "${column}" already carries the unique constraint that makes ` +
        `it one-to-one (ADR-0064); a further index on it is redundant. Set unique: true on the entry to name ` +
        `that constraint, or remove the entry`,
    )
  }
  const owned = draft.model.columns.find((candidate) => candidate.name === column)
  if (owned) {
    delete owned.unique
    delete owned.index
  }
  draft.fieldLevelIndexes.delete(column)
}

function assertNameFits(where: string, listKey: string, name: string): void {
  if (Buffer.byteLength(name, 'utf8') > POSTGRES_IDENTIFIER_BYTES) {
    throw new Error(
      `${where} on list "${listKey}" has the name "${name}", over Postgres's ${POSTGRES_IDENTIFIER_BYTES}-byte identifier limit — shorten the name`,
    )
  }
}

function comparableType(type: ColumnTypeDescriptor, enumName: string | undefined): string {
  return JSON.stringify({
    ...type,
    type: type.type === 'dateTime' ? 'timestamptz' : type.type,
    ...(enumName !== undefined ? { enum: enumName } : {}),
  })
}

function columnType(draft: ModelDraft, column: string): string | undefined {
  if (column === 'id') return comparableType(draft.model.id.type, undefined)
  const found = draft.model.columns.find((candidate) => candidate.name === column)
  return found ? comparableType(found.type, found.enum?.name) : undefined
}

function deriveIndexes(
  members: MemberTable,
  listKey: string,
  listConfig: ListConfig<TypeInfo>,
  draft: ModelDraft,
): ContractIndex[] {
  const indexes = listConfig.db?.indexes ?? []
  return indexes.map((index, i) => {
    const entry = `Model-level index db.indexes[${i}]`
    if (index.fields.length === 0) {
      throw new Error(
        `${entry} on list "${listKey}" has an empty "fields" array — an index/constraint must name at least one field`,
      )
    }
    const columns = index.fields.map((fieldRef) =>
      resolveIndexColumn(members, listKey, entry, fieldRef),
    )
    const unique = index.unique === true
    if (index.name !== undefined) assertNameFits(entry, listKey, index.name)
    if (index.where !== undefined) {
      if (typeof index.where !== 'string' || index.where.trim() === '') {
        throw new Error(
          `${entry} on list "${listKey}" has an empty "where" — a partial index needs a SQL predicate`,
        )
      }
      if (index.name === undefined) {
        throw new Error(
          `${entry} on list "${listKey}" has a "where" but no "name" — a partial index must be named so the database object can be adopted and its violations mapped`,
        )
      }
    } else if (columns.length === 1) {
      const collision = draft.fieldLevelIndexes.get(columns[0])
      if (collision) adoptFieldLevelIndex(listKey, draft, entry, columns[0], collision, unique)
    }
    return {
      columns,
      unique,
      ...(index.name !== undefined ? { name: index.name } : {}),
      ...(index.where !== undefined ? { where: index.where } : {}),
    }
  })
}

function sameColumnSet(a: string[], b: string[]): boolean {
  return a.length === b.length && [...a].sort().join('\0') === [...b].sort().join('\0')
}

function declaresUnique(draft: ModelDraft, columns: string[]): boolean {
  if (columns.length === 1 && columns[0] === 'id') return true
  if (
    draft.model.indexes.some(
      (index) => index.unique && index.where === undefined && sameColumnSet(index.columns, columns),
    )
  ) {
    return true
  }
  if (columns.length !== 1) return false
  const column = draft.model.columns.find((candidate) => candidate.name === columns[0])
  return column?.unique === true
}

function deriveCompositeForeignKeys(
  listKey: string,
  config: OpenSaasConfig,
  drafts: Map<string, ModelDraft>,
  members: MemberTable,
): ContractCompositeForeignKey[] {
  const draft = drafts.get(listKey)
  const listConfig = config.lists[listKey]
  if (!draft || !listConfig) return []
  const derived: ContractCompositeForeignKey[] = []
  for (const [i, foreignKey] of (listConfig.db?.foreignKeys ?? []).entries()) {
    const entry = `Foreign key db.foreignKeys[${i}]`
    const { fields, references } = foreignKey
    if (fields.length === 0) {
      throw new Error(
        `${entry} on list "${listKey}" has an empty "fields" array — a foreign key must name at least one field`,
      )
    }
    if (fields.length !== references.fields.length) {
      throw new Error(
        `${entry} on list "${listKey}" names ${fields.length} field(s) but references ${references.fields.length} field(s) on "${references.list}" — the two lists must have the same arity`,
      )
    }
    if (new Set(fields.map((f) => (typeof f === 'string' ? f : f.field))).size !== fields.length) {
      throw new Error(`${entry} on list "${listKey}" names the same field more than once`)
    }
    const targetConfig = config.lists[references.list]
    const targetDraft = drafts.get(references.list)
    if (!targetConfig || !targetDraft) {
      throw new Error(
        `${entry} on list "${listKey}" references list "${references.list}", which is not in the config`,
      )
    }
    const columns = fields.map((fieldRef) => resolveIndexColumn(members, listKey, entry, fieldRef))
    const targetColumns = references.fields.map((fieldKey) =>
      resolveIndexColumn(members, references.list, entry, fieldKey),
    )
    if (
      columns.length === 1 &&
      draft.model.foreignKeys.some((existing) => existing.column === columns[0])
    ) {
      throw new Error(
        `${entry} on list "${listKey}" constrains "${columns[0]}", which a relationship field already references with its own foreign key — remove the entry`,
      )
    }
    if (foreignKey.name !== undefined) assertNameFits(entry, listKey, foreignKey.name)
    if (
      derived.some(
        (existing) => sameColumnSet(existing.columns, columns) && existing.name === foreignKey.name,
      )
    ) {
      throw new Error(
        `${entry} on list "${listKey}" constrains (${fields.join(', ')}), which an earlier db.foreignKeys entry already constrains under the same ${foreignKey.name === undefined ? 'derived' : 'explicit'} name — give each entry its own "name", or remove one of them`,
      )
    }
    columns.forEach((column, position) => {
      const own = columnType(draft, column)
      const theirs = columnType(targetDraft, targetColumns[position])
      if (own !== undefined && theirs !== undefined && own !== theirs) {
        throw new Error(
          `${entry} on list "${listKey}" pairs "${column}" with "${references.fields[position]}" on "${references.list}", whose column types differ — Postgres refuses a foreign key across them; make the two fields the same type`,
        )
      }
    })
    if (!declaresUnique(targetDraft, targetColumns)) {
      throw new Error(
        `${entry} on list "${listKey}" references (${references.fields.join(', ')}) on "${references.list}", which is not a declared unique there. ` +
          `Add db.indexes: [{ fields: [${references.fields.map((f) => `'${f}'`).join(', ')}], unique: true }] to "${references.list}", or reference its id`,
      )
    }
    derived.push({
      columns,
      references: { model: references.list, columns: targetColumns },
      ...(foreignKey.onDelete !== undefined ? { onDelete: foreignKey.onDelete } : {}),
      ...(foreignKey.onUpdate !== undefined ? { onUpdate: foreignKey.onUpdate } : {}),
      ...(foreignKey.name !== undefined ? { name: foreignKey.name } : {}),
    })
  }
  return derived
}

function assertNoCrossListNameClashes(models: ContractModel[]): void {
  const owners = new Map<string, string>()
  const claim = (namespace: string | undefined, name: string, owner: string): void => {
    const key = `${namespace ?? ''}\0${name}`
    const existing = owners.get(key)
    if (existing !== undefined && existing !== owner) {
      throw new Error(
        `${owner} has the name "${name}", which ${existing} already has — index and table names share one namespace in a Postgres schema; rename one of them`,
      )
    }
    owners.set(key, owner)
  }
  for (const model of models) {
    claim(model.namespace, model.table ?? model.name, `list "${model.name}"'s table`)
  }
  for (const model of models) {
    model.indexes.forEach((index, i) => {
      if (index.name !== undefined) {
        claim(model.namespace, index.name, `list "${model.name}" db.indexes[${i}]`)
      }
    })
  }
}

function collectEnums(models: ContractModel[]): ContractEnum[] {
  const byName = new Map<string, ContractEnum>()
  for (const model of models) {
    for (const column of model.columns) {
      if (!column.enum) continue
      const existing = byName.get(column.enum.name)
      if (!existing) {
        byName.set(column.enum.name, { name: column.enum.name, values: [...column.enum.values] })
        continue
      }
      if (
        existing.values.length !== column.enum.values.length ||
        existing.values.some((value, i) => value !== column.enum?.values[i])
      ) {
        throw new Error(
          `Enum "${column.enum.name}" is declared with different values by more than one field (model "${model.name}", column "${column.name}"). ` +
            `Give each distinct value set its own db.enumName.`,
        )
      }
    }
  }
  return [...byName.values()]
}

const POSTGRES_IDENTIFIER_BYTES = 63

function prisma7Name(table: string, columns: string[], suffix: 'idx' | 'key' | 'fkey'): string {
  const base = `${table}_${columns.join('_')}`
  const room = POSTGRES_IDENTIFIER_BYTES - suffix.length - 1
  const bytes = Buffer.from(base, 'utf8')
  let trimmed = bytes.length > room ? bytes.subarray(0, room).toString('utf8') : base
  while (Buffer.byteLength(trimmed, 'utf8') > room) trimmed = trimmed.slice(0, -1)
  return `${trimmed}_${suffix}`
}

function applyPrisma7Names(model: ContractModel): void {
  const table = model.table ?? model.name
  const physical = (column: string): string =>
    model.columns.find((candidate) => candidate.name === column)?.map ?? column

  const hoisted: ContractIndex[] = []
  for (const column of model.columns) {
    if (column.unique) {
      delete column.unique
      hoisted.push({
        columns: [column.name],
        unique: true,
        asIndex: true,
        name: prisma7Name(table, [physical(column.name)], 'key'),
      })
    }
    if (column.index) {
      delete column.index
      hoisted.push({
        columns: [column.name],
        unique: false,
        name: prisma7Name(table, [physical(column.name)], 'idx'),
      })
    }
  }

  model.indexes = [
    ...model.indexes.map((index) => {
      const kinded = index.unique ? { ...index, asIndex: true } : index
      return kinded.name !== undefined
        ? kinded
        : {
            ...kinded,
            name: prisma7Name(table, index.columns.map(physical), index.unique ? 'key' : 'idx'),
          }
    }),
    ...hoisted,
  ]

  for (const foreignKey of model.foreignKeys) {
    foreignKey.name = prisma7Name(table, [physical(foreignKey.column)], 'fkey')
  }

  const fkColumns = new Set(model.foreignKeys.map((foreignKey) => foreignKey.column))
  const owners: { name: string; onForeignKey: boolean }[] = [
    ...model.indexes.flatMap((index) =>
      index.name !== undefined
        ? [
            {
              name: index.name,
              onForeignKey: index.columns.length === 1 && fkColumns.has(index.columns[0] ?? ''),
            },
          ]
        : [],
    ),
    ...model.foreignKeys.flatMap((foreignKey) =>
      foreignKey.name !== undefined ? [{ name: foreignKey.name, onForeignKey: true }] : [],
    ),
  ]
  const seen = new Map<string, boolean>()
  for (const { name, onForeignKey } of owners) {
    const earlier = seen.get(name)
    if (earlier !== undefined) {
      const fkRemedy =
        'Give the list a shorter table name with db.map, or rename one of the relationship fields so the foreign key columns differ earlier in the name (db.indexes cannot name a foreign key).'
      const indexRemedy = 'Give one of them an explicit db.indexes name.'
      const remedy =
        earlier && onForeignKey
          ? fkRemedy
          : earlier || onForeignKey
            ? `${fkRemedy} If one is a plain index, ${indexRemedy.charAt(0).toLowerCase()}${indexRemedy.slice(1)}`
            : indexRemedy
      throw new Error(
        `List "${model.name}": db.indexNaming 'prisma7' derives the constraint name "${name}" more than once (a long name truncated to 63 bytes, or two constraints on the same columns). ${remedy}`,
      )
    }
    seen.set(name, onForeignKey)
  }
}

function dedupeExtensions(extensions: ExtensionDescriptor[]): ExtensionDescriptor[] {
  const seen = new Map<string, ExtensionDescriptor>()
  for (const extension of extensions) {
    if (!seen.has(extension.name)) seen.set(extension.name, { ...extension })
  }
  return [...seen.values()]
}

function collectNamespaces(config: OpenSaasConfig, models: ContractModel[]): string[] {
  const namespaces = new Set<string>(config.db.schemas ?? [])
  for (const model of models) {
    if (model.namespace !== undefined) namespaces.add(model.namespace)
  }
  namespaces.delete(DEFAULT_NAMESPACE)
  return [...namespaces]
}

type DescribedFields = {
  descriptors: Map<string, Map<string, ContractFieldDescriptor>>
  failures: Map<string, Map<string, { error: unknown }>>
}

function describeContractFields(config: OpenSaasConfig): DescribedFields {
  const described: DescribedFields = { descriptors: new Map(), failures: new Map() }
  for (const [listKey, listConfig] of Object.entries(config.lists)) {
    const descriptors = new Map<string, ContractFieldDescriptor>()
    const failures = new Map<string, { error: unknown }>()
    for (const [fieldKey, field] of Object.entries(listConfig.fields ?? {})) {
      if (field.virtual) {
        descriptors.set(fieldKey, { kind: 'computed' })
        continue
      }
      if (!field.getContractField) {
        failures.set(fieldKey, {
          error: new Error(
            `Field "${listKey}.${fieldKey}" (type "${field.type}") does not implement getContractField, so its contract contribution is unknown`,
          ),
        })
        continue
      }
      try {
        descriptors.set(fieldKey, field.getContractField(fieldKey, listKey, config))
      } catch (error) {
        failures.set(fieldKey, { error })
      }
    }
    described.descriptors.set(listKey, descriptors)
    described.failures.set(listKey, failures)
  }
  return described
}

/** The List member table contract derivation reads its names from, refusing nothing. */
export function deriveListMemberTable(config: OpenSaasConfig): ListMemberTable {
  return listMembersFromDescriptors(config, describeContractFields(config).descriptors)
}

/**
 * Derive the contract data a config describes (ADR-0057): one model per list
 * with its id by strategy, stored columns from each field builder's structured
 * descriptor, `temporal` auto-timestamps, foreign keys with the relationship's
 * referential actions, `db.indexes` resolved to columns, the relation graph
 * with foreign-key ownership (ADR-0064), synthetic back-relations for
 * list-only refs, the native enums, the namespaces beyond `public`, and the
 * declared extension packs.
 *
 * Expects a config that passed `validateDatabaseConfig` and
 * `validateRelations`; what it still throws on — naming the list and field —
 * is a backstop for a config that skipped them, plus the `db.nativeType` and
 * `db.indexes` resolution errors that are only decidable here.
 *
 * @example
 * ```typescript
 * import { deriveContract } from '@opensaas/stack-core'
 * const data = deriveContract(config)
 * data.models.find((m) => m.name === 'Post')?.relations
 * // [{ name: 'author', target: 'User', kind: 'belongsTo', column: 'authorId', oneToOne: false, synthetic: false }]
 * ```
 *
 * Known limits:
 * - Composite primary keys and a relationship at a composite-keyed list are
 *   out of scope (ADR-0048) and refused before derivation.
 * - `db.nativeType` is folded only for the Postgres pack's own constructors;
 *   an extension type's native-type override is not supported.
 * - `keystoneCompat`'s implicit `""` text default is carried only where the
 *   field's own create validator accepts both an omission and `""`. A
 *   `validation.isRequired` text column therefore keeps no default — carrying
 *   one would drop the column from the required half of the generated create
 *   input while the validator still refused the omission — and neither does a
 *   `validation.length.min` above zero, whose validator refuses the `""` the
 *   default would insert. That leaves the flag inert for Keystone's commonest
 *   text column.
 */
export function deriveContract(config: OpenSaasConfig): ContractData {
  const extensions = dedupeExtensions(config.db.extensions ?? [])
  const timestampDefault = resolveTimestampDefault(config)
  const drafts = new Map<string, ModelDraft>()
  const described = describeContractFields(config)
  const table = listMembersFromDescriptors(config, described.descriptors)
  const members = table.lists
  const draftOf = (listKey: string): ModelDraft => {
    const draft = drafts.get(listKey)
    if (draft === undefined) throw new Error(`List "${listKey}" has no model draft`)
    return draft
  }

  walkContractMembers(config, {
    synthetics: table.syntheticClaims,
    startList: (listKey, listConfig, timestamps) => {
      const idStrategy = resolveIdStrategy(listConfig, config)
      drafts.set(listKey, {
        model: {
          name: listKey,
          ...(listConfig.db?.map !== undefined ? { table: listConfig.db.map } : {}),
          ...(listConfig.db?.schema !== undefined && listConfig.db.schema !== DEFAULT_NAMESPACE
            ? { namespace: listConfig.db.schema }
            : {}),
          singleton: idStrategy === 'singleton',
          id: idColumn(idStrategy),
          columns: [],
          foreignKeys: [],
          indexes: [],
          relations: [],
          timestamps,
          ...(timestampDefault !== undefined && (timestamps.createdAt || timestamps.updatedAt)
            ? { timestampType: timestampDefault }
            : {}),
        },
        fieldLevelIndexes: new Map(),
      })
    },
    describe: (listKey, fieldKey) => {
      const failure = described.failures.get(listKey)?.get(fieldKey)
      if (failure !== undefined) throw failure.error
      return described.descriptors.get(listKey)?.get(fieldKey)
    },
    beforeClaim: (listKey, fieldKey, field, descriptor) => {
      if (descriptor.kind !== 'relation') return
      if (!isRelationshipField(field)) {
        throw new Error(
          `Field "${listKey}.${fieldKey}" (type "${field.type}") describes a relation but is not a relationship field`,
        )
      }
      assertRelationEnds(listKey, fieldKey, field, descriptor, config)
    },
    beforePartClaim: (listKey, fieldKey, field, column) => {
      if (column.nullable === false) {
        throw new Error(
          `Field "${listKey}.${fieldKey}" (type "${field.type}") declares its multi-column ` +
            `part "${column.name}" as non-nullable. The secured surface always types a ` +
            `multi-column field's assembled logical key as optional on create — there is no ` +
            `all-parts-required case for it to satisfy a NOT NULL part with — so every part ` +
            `column must stay nullable. Remove nullable: false from this column.`,
        )
      }
    },
    afterPartClaim: (listKey, fieldKey, _field, column) => {
      draftOf(listKey).model.columns.push(toContractColumn(listKey, fieldKey, column))
    },
    afterClaim: (listKey, fieldKey, field, descriptor) => {
      const draft = draftOf(listKey)
      if (descriptor.kind === 'column') {
        const { kind: _kind, ...column } = descriptor
        const resolved = toContractColumn(listKey, fieldKey, column)
        draft.model.columns.push(
          timestampDefault !== undefined &&
            field.type === 'timestamp' &&
            column.nativeType === undefined
            ? { ...resolved, type: timestampDefault }
            : resolved,
        )
        const isIndexed = readIsIndexed(field)
        if (isIndexed !== undefined) {
          draft.fieldLevelIndexes.set(column.name, { fieldKey, isIndexed, implicit: false })
        }
      }
      if (descriptor.kind === 'relation' && isRelationshipField(field)) {
        recordRelation(listKey, fieldKey, field, descriptor, config, members, draft)
      }
    },
    endList: (listKey, listConfig) => {
      const draft = draftOf(listKey)
      draft.model.indexes = deriveIndexes(members, listKey, listConfig, draft)
      if (config.db.indexNaming !== undefined && config.db.indexNaming !== 'prisma7') {
        throw new Error(
          `db.indexNaming must be 'prisma7', received ${JSON.stringify(config.db.indexNaming)}`,
        )
      }
      if (config.db.indexNaming === 'prisma7') applyPrisma7Names(draft.model)
    },
    afterSyntheticClaim: (target, synthetic) => {
      draftOf(target).model.relations.push({
        name: synthetic.name,
        target: synthetic.sourceList,
        kind: 'hasMany',
        column: synthetic.foreignKey,
        oneToOne: false,
        synthetic: true,
      })
    },
  })

  for (const [listKey, draft] of drafts) {
    const composite = deriveCompositeForeignKeys(listKey, config, drafts, members)
    if (composite.length > 0) draft.model.compositeForeignKeys = composite
  }

  assertNoCrossListNameClashes([...drafts.values()].map((draft) => draft.model))

  const models = [...drafts.values()].map((draft) => draft.model)
  return {
    models,
    namespaces: collectNamespaces(config, models),
    enums: collectEnums(models),
    extensions,
  }
}
