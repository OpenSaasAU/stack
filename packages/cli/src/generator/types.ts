import type {
  ContractFieldDescriptor,
  DependencyTable,
  FieldDependencySet,
  FieldConfig,
  OpenSaasConfig,
} from '@opensaas/stack-core'
import { deriveRelatedLists, nestedSetOf } from '@opensaas/stack-core'
import type { TypeDescriptor } from '@opensaas/stack-core/extend'
import { isComputedField, typeDescriptorToTypeString } from '@opensaas/stack-core/extend'
import { resolveListMembers } from '@opensaas/stack-core/internal'
import * as fs from 'fs'
import * as path from 'path'
import { contractTypesImport, DEFAULT_CONTRACT_JSON_IMPORT } from './output-paths.js'
import { assertFieldKeysAreIdentifiers, quote } from './source-text.js'

const EMPTY = 'Record<never, never>'

function readOutputType(field: FieldConfig): string | null {
  const declared: TypeDescriptor | undefined = field.outputType
  return declared === undefined ? null : typeDescriptorToTypeString(declared)
}

function readInputType(field: FieldConfig): string | null {
  const declared: TypeDescriptor | undefined = field.inputType
  return declared === undefined ? null : typeDescriptorToTypeString(declared)
}

function readDescriptor(
  field: FieldConfig,
  fieldKey: string,
  listKey: string,
  config: OpenSaasConfig,
): ContractFieldDescriptor | undefined {
  try {
    return field.getContractField?.(fieldKey, listKey, config)
  } catch {
    return undefined
  }
}

function renderMembers(members: string[], indent: string): string {
  if (members.length === 0) return EMPTY
  return `{\n${members.map((m) => `${indent}  ${m}`).join('\n')}\n${indent}}`
}

const HOOK_CONTEXT_KINDS = ['boolean', 'string', 'number']

/** One optional member per value the list's `hookContext` declares. */
export function hookContextMembers(listName: string, config: OpenSaasConfig): string[] {
  return Object.entries(config.lists[listName].hookContext ?? {}).map(([key, kind]) => {
    if (!HOOK_CONTEXT_KINDS.includes(kind)) {
      throw new Error(
        `List "${listName}": \`hookContext.${key}\` must be 'boolean', 'string' or 'number', ` +
          `not ${JSON.stringify(kind)}.`,
      )
    }
    return `${quote(key)}?: ${kind}`
  })
}

function isHookSupplied(field: FieldConfig): boolean {
  return field.db?.suppliedByHook === true || field.access?.write === 'hooks'
}

function generateRemainderEntry(
  listName: string,
  fields: Record<string, FieldConfig>,
  dependencies: DependencyTable,
  isSingleton: boolean,
  config: OpenSaasConfig,
): string {
  const computed: string[] = []
  const output: string[] = []
  const input: string[] = []
  const columns: string[] = []

  for (const [fieldName, field] of Object.entries(fields)) {
    const outputType = readOutputType(field)
    const descriptor = readDescriptor(field, fieldName, listName, config)
    if (isComputedField(field, fieldName, listName, config, { kind: descriptor?.kind })) {
      if (outputType === null) {
        throw new Error(
          `List "${listName}", field "${fieldName}": a virtual field must declare an ` +
            '`outputType` — there is no column for the contract to type it from.',
        )
      }
      computed.push(`${fieldName}: ${outputType}`)
      continue
    }
    if (outputType !== null) output.push(`${fieldName}: ${outputType}`)
    const inputType = readInputType(field)
    if (inputType !== null) input.push(`${fieldName}: ${inputType}`)

    if (descriptor?.kind === 'columns') {
      const names = descriptor.columns.map((column) => quote(column.name))
      columns.push(`${fieldName}: ${names.length === 0 ? 'never' : names.join(' | ')}`)
    }
  }

  const needs = needsEntries(listName, fields, dependencies, config).map(
    ([fieldName, keys]) => `${fieldName}: ${keys}`,
  )

  const lines = [
    `  ${listName}: {`,
    `    computed: ${renderMembers(computed, '    ')}`,
    `    output: ${renderMembers(output, '    ')}`,
    `    input: ${renderMembers(input, '    ')}`,
    `    columns: ${renderMembers(columns, '    ')}`,
    `    needs: ${renderMembers(needs, '    ')}`,
  ]
  if (isSingleton) lines.push('    singleton: true')
  const { ownedBy } = config.lists[listName]
  if (ownedBy !== undefined) lines.push(`    ownedBy: ${quote(ownedBy)}`)
  const supplied = Object.keys(fields).filter((name) => isHookSupplied(fields[name]))
  if (supplied.length > 0) lines.push(`    suppliedByHook: ${union(supplied)}`)
  const hookContext = hookContextMembers(listName, config)
  if (hookContext.length > 0) lines.push(`    hookContext: ${renderMembers(hookContext, '    ')}`)
  const synthetic = [...resolveListMembers(config, listName).members.values()]
    .filter((member) => member.kind === 'syntheticBackRelation')
    .map((member) => member.name)
  if (synthetic.length > 0) lines.push(`    synthetic: ${union(synthetic)}`)
  lines.push('  }')
  return lines.join('\n')
}

/**
 * Each computed field's declared dependency set, read off the one table
 * `deriveDependencyTable` produced (ADR-0051). The runtime widens a read from
 * that table and the `Remainder` renders the same rows as types, so the two
 * cannot disagree about which columns a hook is handed — including the
 * foreign-key column a declared relation implies on the owning side.
 *
 * Only a COMPUTED field's row becomes a type — by `isComputedField`, the same
 * flag-or-descriptor rule `generateRemainderEntry` sorts a field into
 * `computed` by (issue #1531). `field-visibility.ts` builds the narrowed
 * `computedFieldItem` for a computed field's `resolveOutput` and hands a
 * stored field's the whole `workingItem`, which carries the field's own
 * column — a column `NeedsRow`'s `Pick` does not name. So a `NeedsItem` for a
 * stored field would reject a read that always succeeds. The table keeps those
 * rows because the widening still pays for their declarations.
 *
 * `never` for a field whose hook declares nothing: `NeedsRow` still adds the
 * list's system fields, which is exactly what such a hook receives.
 */
export function needsEntries(
  listName: string,
  fields: Record<string, FieldConfig>,
  dependencies: DependencyTable,
  config: OpenSaasConfig,
): Array<[string, string]> {
  const rows = dependencies[listName]?.fields ?? {}
  return Object.keys(rows)
    .sort()
    .filter((fieldName) => {
      const field = fields[fieldName]
      return field !== undefined && isComputedField(field, fieldName, listName, config)
    })
    .map((fieldName): [string, string] => {
      const { columns, relations } = rows[fieldName]
      return [fieldName, union([...columns, ...relations])]
    })
}

function isObjectNeeds(config: OpenSaasConfig, listName: string, fieldName: string): boolean {
  const needs = config.lists[listName]?.fields[fieldName]?.needs
  return needs !== undefined && !Array.isArray(needs)
}

function union(keys: readonly string[]): string {
  return keys.length === 0 ? 'never' : keys.map((key) => quote(key)).join(' | ')
}

function renderNeedsBranch(
  set: FieldDependencySet,
  listName: string,
  dependencies: DependencyTable,
  relatedOf: ReturnType<typeof deriveRelatedLists>,
): string {
  const columns = new Set([...dependencies[listName].systemFields, ...set.columns])
  const relations = set.relations.map((relation) => {
    const nested = nestedSetOf(set, relation)
    const related = relatedOf(listName, relation)
    const beneath =
      nested === undefined || related === undefined
        ? 'true'
        : renderNeedsBranch(nested, related, dependencies, relatedOf)
    return `${relation}: ${beneath}`
  })
  return `{ columns: ${union([...columns])}; relations: ${relations.length === 0 ? EMPTY : `{ ${relations.join('; ')} }`} }`
}

function imported(name: string): string {
  return `Stack$${name}`
}

const MODULE_NAMES = [
  'Remainder',
  'DB',
  'TxDB',
  'BaseContext',
  'Context',
  'TransactionContext',
] as const

const LIST_SUFFIXES = ['', 'StoredRow', 'CreateInput', 'UpdateInput', 'List', 'TxList'] as const

function claimNames(config: OpenSaasConfig, needsFields: Array<[string, string]>): void {
  const claimed = new Map<string, string>()
  const claim = (name: string, origin: string): void => {
    const existing = claimed.get(name)
    if (existing !== undefined) {
      throw new Error(
        `The generated types would declare "${name}" twice: ${existing}, and ${origin}. ` +
          'Rename one of them.',
      )
    }
    claimed.set(name, origin)
  }

  for (const name of MODULE_NAMES) claim(name, `the bundle's own \`${name}\``)
  for (const listName of Object.keys(config.lists)) {
    for (const suffix of LIST_SUFFIXES) {
      claim(`${listName}${suffix}`, `list "${listName}"`)
    }
  }
  for (const [listName, fieldName] of needsFields) {
    claim(
      `${listName}${capitalize(fieldName)}NeedsItem`,
      `list "${listName}"'s computed field "${fieldName}"`,
    )
  }
}

function generateListInterfaces(listName: string): string {
  const key = `<${imported('Contract')}, Remainder, '${listName}'>`
  return [
    `export interface ${listName} extends ${imported('Row')}${key} {}`,
    `export interface ${listName}StoredRow extends ${imported('StoredRow')}${key} {}`,
    `export interface ${listName}CreateInput extends ${imported('CreateInput')}${key} {}`,
    `export interface ${listName}UpdateInput extends ${imported('UpdateInput')}${key} {}`,
    `export interface ${listName}List extends ${imported('SecuredList')}${key} {}`,
    `export interface ${listName}TxList extends ${imported('SecuredList')}<${imported('Contract')}, Remainder, '${listName}', true> {}`,
  ].join('\n')
}

function generateDbType(config: OpenSaasConfig): string {
  const listNames = Object.keys(config.lists)
  const lines: string[] = []
  lines.push('/**')
  lines.push(' * The access-controlled `db` surface, one member per list.')
  lines.push(' */')
  lines.push('export interface DB {')
  for (const listName of listNames) {
    lines.push(`  ${listName}: ${listName}List`)
  }
  lines.push('}')
  lines.push('')
  lines.push('/**')
  lines.push(' * The same surface inside `context.transaction()`, where a read can take a')
  lines.push(' * row lock. `forUpdate()` is the only difference between the two.')
  lines.push(' */')
  lines.push('export interface TxDB {')
  for (const listName of listNames) {
    lines.push(`  ${listName}: ${listName}TxList`)
  }
  lines.push('}')
  return lines.join('\n')
}

function generateContextTypes(): string {
  const session = imported('Session')
  const services = imported('PluginServices')
  const client = `${imported('PostgresClient')}<${imported('Contract')}>`
  return `/**
 * The context a hook, an access rule and a plugin service see: the secured
 * \`db\`, the session and the ambient plumbing, with nothing that can start a
 * transaction or change who is asking.
 */
export interface BaseContext<TSession extends ${session} = ${session}>
  extends ${imported('StackBaseContext')}<DB, TSession, ${services}, ${client}> {}

/**
 * The full context a server action or page component holds — everything
 * \`BaseContext\` carries plus \`sudo()\`, \`withSession()\` and \`transaction()\`.
 */
export interface Context<TSession extends ${session} = ${session}>
  extends ${imported('StackContext')}<DB, TSession, ${services}, TxDB, ${client}> {}

/**
 * The context inside \`context.transaction()\`: the same surface over \`TxDB\`,
 * whose reads carry \`forUpdate()\`, plus \`advisoryLock()\`.
 */
export interface TransactionContext<TSession extends ${session} = ${session}>
  extends ${imported('StackTransactionContext')}<TxDB, TSession, ${services}, TxDB, ${client}> {}`
}

export function generateTypes(
  config: OpenSaasConfig,
  dependencies: DependencyTable,
  contractJsonImport: string = DEFAULT_CONTRACT_JSON_IMPORT,
): string {
  assertFieldKeysAreIdentifiers(config)
  const listNames = Object.keys(config.lists)
  const needsFields: Array<[string, string]> = Object.entries(config.lists).flatMap(
    ([listName, listConfig]) =>
      needsEntries(listName, listConfig.fields, dependencies, config).map(
        ([fieldName]): [string, string] => [listName, fieldName],
      ),
  )
  claimNames(config, needsFields)

  const lines: string[] = []

  lines.push('/**')
  lines.push(' * Generated types from OpenSaas configuration')
  lines.push(' * DO NOT EDIT - This file is automatically generated')
  lines.push(' */')
  lines.push('')

  const coreImports = ['Session', 'StackBaseContext', 'StackContext', 'StackTransactionContext']
  if (listNames.length > 0) {
    coreImports.push('CreateInput', 'Row', 'SecuredList', 'StoredRow', 'UpdateInput')
  }
  const objectNeeds = needsFields.filter(([listName, fieldName]) =>
    isObjectNeeds(config, listName, fieldName),
  )
  if (objectNeeds.length > 0) coreImports.push('NeedsBranchRow')
  if (objectNeeds.length < needsFields.length) coreImports.push('NeedsRow')
  lines.push(
    `import type { Contract as ${imported('Contract')} } from ${quote(contractTypesImport(contractJsonImport))}`,
  )
  lines.push(
    `import type { PostgresClient as ${imported('PostgresClient')} } from '@prisma/orm-postgres/runtime'`,
  )
  lines.push('import type {')
  for (const name of coreImports.sort()) {
    lines.push(`  ${name} as ${imported(name)},`)
  }
  lines.push("} from '@opensaas/stack-core'")
  lines.push(
    `import type { PluginServices as ${imported('PluginServices')} } from './plugin-types.ts'`,
  )
  lines.push('')

  lines.push('/**')
  lines.push(' * The contract remainder, one entry per list:')
  lines.push(' *')
  lines.push(' * - `computed` — a virtual field, which has no column to type it from')
  lines.push(' * - `output` / `input` — a stored field whose TypeScript face differs')
  lines.push(' *   from its codec (`password` reads as `HashedPassword`)')
  lines.push(' * - `columns` — a multi-column field’s physical column names, hidden')
  lines.push(' *   behind its assembled logical key')
  lines.push(' * - `needs` — each computed field’s declared dependency set')
  lines.push(' * - `singleton` — a config fact the contract cannot see')
  lines.push(' */')
  lines.push('export type Remainder = {')
  const remainderEntries = Object.entries(config.lists).map(([listName, listConfig]) =>
    generateRemainderEntry(
      listName,
      listConfig.fields,
      dependencies,
      resolveListMembers(config, listName).singleton,
      config,
    ),
  )
  lines.push(remainderEntries.join('\n'))
  lines.push('}')
  lines.push('')

  for (const listName of listNames) {
    lines.push(generateListInterfaces(listName))
    lines.push('')
  }

  const relatedOf = deriveRelatedLists(config)
  const needsInterfaces = needsFields.map(([listName, fieldName]) => {
    const name = `${listName}${capitalize(fieldName)}NeedsItem`
    const key = `${imported('Contract')}, Remainder, '${listName}'`
    return isObjectNeeds(config, listName, fieldName)
      ? `export interface ${name} extends ${imported('NeedsBranchRow')}<${key}, ${renderNeedsBranch(dependencies[listName].fields[fieldName], listName, dependencies, relatedOf)}> {}`
      : `export interface ${name} extends ${imported('NeedsRow')}<${key}, Remainder['${listName}']['needs']['${fieldName}']> {}`
  })
  if (needsInterfaces.length > 0) {
    lines.push(needsInterfaces.join('\n'))
    lines.push('')
  }

  lines.push(generateDbType(config))
  lines.push('')
  lines.push(generateContextTypes())

  return lines.join('\n')
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1)
}

export function writeTypes(
  config: OpenSaasConfig,
  outputPath: string,
  dependencies: DependencyTable,
  contractJsonImport: string = DEFAULT_CONTRACT_JSON_IMPORT,
): void {
  const types = generateTypes(config, dependencies, contractJsonImport)

  const dir = path.dirname(outputPath)
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true })
  }

  fs.writeFileSync(outputPath, types, 'utf-8')
}
