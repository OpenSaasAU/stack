import type {
  AccessControl,
  CreateAccessControl,
  FieldAccessRuleArgs,
  FieldAccess,
} from '../access/types.js'
import type { FieldConfig, ListConfig, OpenSaasConfig, TypeInfo } from '../config/types.js'
import { engineFaceOf, EngineContextUnavailableError } from '../context/engine-context.js'
import { buildDbDelegate } from '../context/index.js'
import { ProcedureDefinitionError } from './definition-error.js'

type LooseRow = Record<string, unknown>

type RowOf<TList> = TList extends { delete: (...args: never[]) => Promise<infer TRow> }
  ? NonNullable<TRow>
  : LooseRow

type InputOf<TList, TOperation extends 'create' | 'update'> = TList extends {
  [P in TOperation]: (args: infer TArgs) => unknown
}
  ? TArgs extends { data: infer TData }
    ? TData
    : LooseRow
  : LooseRow

type FilterKeyOf<TList> = TList extends { where: (filter: infer TWhere) => unknown }
  ? Exclude<keyof TWhere, 'AND' | 'OR' | 'NOT'>
  : keyof RowOf<TList>

type FieldRule<TArgs> = (args: TArgs) => boolean | Promise<boolean>

/** The rules a procedure replaces on one field. */
export interface FieldAccessOverride<TRow, TCreateInput, TUpdateInput> {
  read?: FieldRule<FieldAccessRuleArgs<'read', TRow, TCreateInput, TUpdateInput>>
  create?: FieldRule<FieldAccessRuleArgs<'create', TRow, TCreateInput, TUpdateInput>>
  update?: FieldRule<FieldAccessRuleArgs<'update', TRow, TCreateInput, TUpdateInput>>
}

/**
 * The rules a procedure replaces on one list. Each is written as the list's
 * own would be: `query`, `update` and `delete` may return a filter, and
 * `create` compares its `inputData` and returns a boolean. A field declared
 * `write: 'hooks'` cannot have its `create` or `update` replaced.
 *
 * @typeParam TList - the list's own type on the application's `context.db`.
 */
export interface ListAccessOverride<TList = unknown> {
  query?: AccessControl<RowOf<TList>, FilterKeyOf<TList>>
  create?: CreateAccessControl<RowOf<TList>, FilterKeyOf<TList>, InputOf<TList, 'create'>>
  update?: AccessControl<RowOf<TList>, FilterKeyOf<TList>>
  delete?: AccessControl<RowOf<TList>, FilterKeyOf<TList>>
  fields?: {
    [F in keyof RowOf<TList> | keyof InputOf<TList, 'create'>]?: FieldAccessOverride<
      RowOf<TList>,
      InputOf<TList, 'create'>,
      InputOf<TList, 'update'>
    >
  }
}

/**
 * The access rules a procedure replaces for its own `context.db` calls, by list.
 *
 * @typeParam C - the application's own context, usually the generated `Context`.
 */
export type AccessOverrides<C extends { db: object }> = {
  [K in keyof C['db']]?: ListAccessOverride<C['db'][K]>
}

type OperationRules = NonNullable<NonNullable<ListConfig<TypeInfo>['access']>['operation']>
type FieldRules = Pick<FieldAccess, 'read' | 'create' | 'update'>

interface DefinedListOverride {
  readonly operation: Readonly<OperationRules>
  readonly fields: Readonly<Record<string, Readonly<FieldRules>>>
}

/** A procedure's access overrides as the builder checked, copied and froze them. */
export type DefinedAccessOverrides = Readonly<Record<string, DefinedListOverride>>

const OPERATIONS = ['query', 'create', 'update', 'delete'] as const
const FIELD_OPERATIONS = ['read', 'create', 'update'] as const

function isRule(value: unknown): value is () => boolean {
  return typeof value === 'function'
}

function entriesOf(value: unknown, where: string): Array<[string, unknown]> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new ProcedureDefinitionError(`A procedure's \`${where}\` is an object.`)
  }
  return Object.entries(value).filter(([, entry]) => entry !== undefined)
}

function rulesOf<TOperation extends string>(
  entries: Array<[string, unknown]>,
  operations: readonly TOperation[],
  where: string,
): Partial<Record<TOperation, () => boolean>> {
  const rules: Partial<Record<TOperation, () => boolean>> = {}
  for (const [key, rule] of entries) {
    const operation = operations.find((candidate) => candidate === key)
    if (operation === undefined) {
      throw new ProcedureDefinitionError(
        `A procedure's \`${where}\` names "${key}", which is not one of ${operations.join(', ')}.`,
      )
    }
    if (!isRule(rule)) {
      throw new ProcedureDefinitionError(
        `A procedure's \`${where}.${key}\` is a function, such as \`() => true\`.`,
      )
    }
    rules[operation] = rule
  }
  return Object.freeze(rules)
}

/**
 * A frozen copy of the overrides a procedure declares, so nothing `run` can
 * reach changes them.
 *
 * @throws {ProcedureDefinitionError} for a rule that is not a function, or an
 *   operation that does not exist.
 */
export function definedAccessOverrides(
  overrides: object | undefined,
): DefinedAccessOverrides | undefined {
  if (overrides === undefined) return undefined
  const lists = entriesOf(overrides, 'accessOverrides').map(([listName, list]) => {
    const where = `accessOverrides.${listName}`
    const entries = entriesOf(list, where)
    const operation = rulesOf(
      entries.filter(([key]) => key !== 'fields'),
      OPERATIONS,
      where,
    )
    const fields = entries
      .filter(([key]) => key === 'fields')
      .flatMap(([, named]) => entriesOf(named, `${where}.fields`))
      .map(([fieldName, rules]) => {
        const at = `${where}.fields.${fieldName}`
        return [fieldName, rulesOf(entriesOf(rules, at), FIELD_OPERATIONS, at)] as const
      })
    return [
      listName,
      Object.freeze({ operation, fields: Object.freeze(Object.fromEntries(fields)) }),
    ] as const
  })
  return Object.freeze(Object.fromEntries(lists))
}

function overriddenField(field: FieldConfig, rules: FieldRules, at: string): FieldConfig {
  const { access } = field
  if (access?.write === 'hooks') {
    if (rules.create !== undefined || rules.update !== undefined) {
      throw new ProcedureDefinitionError(
        `accessOverrides replaces a write rule on "${at}", which is declared \`write: 'hooks'\`. Only the list's own hooks may set it.`,
      )
    }
    return { ...field, access: { ...access, read: rules.read ?? access.read } }
  }
  return { ...field, access: { ...access, ...rules } }
}

function overriddenList(
  listName: string,
  list: ListConfig<TypeInfo>,
  override: DefinedListOverride,
): ListConfig<TypeInfo> {
  const fields = { ...list.fields }
  for (const [fieldName, rules] of Object.entries(override.fields)) {
    const at = `${listName}.${fieldName}`
    if (!Object.hasOwn(fields, fieldName)) {
      throw new ProcedureDefinitionError(
        `accessOverrides names "${at}", which is not a field of that list.`,
      )
    }
    fields[fieldName] = overriddenField(fields[fieldName], rules, at)
  }
  return {
    ...list,
    fields,
    access: { ...list.access, operation: { ...list.access?.operation, ...override.operation } },
  }
}

const overriddenConfigs = new WeakMap<
  DefinedAccessOverrides,
  WeakMap<OpenSaasConfig, OpenSaasConfig>
>()

/**
 * `config` with the overridden rules in place of the lists' own. Kept per
 * procedure and config, so what the engine derives from a config is derived once.
 *
 * @throws {ProcedureDefinitionError} for a list or field the config does not
 *   declare, or a write rule on a hook-only field.
 */
export function configWithOverrides(
  config: OpenSaasConfig,
  overrides: DefinedAccessOverrides,
): OpenSaasConfig {
  const kept = overriddenConfigs.get(overrides) ?? new WeakMap<OpenSaasConfig, OpenSaasConfig>()
  overriddenConfigs.set(overrides, kept)
  const known = kept.get(config)
  if (known !== undefined) return known

  const lists = { ...config.lists }
  for (const [listName, override] of Object.entries(overrides)) {
    if (!Object.hasOwn(lists, listName)) {
      throw new ProcedureDefinitionError(
        `accessOverrides names "${listName}", which is not a list in the config.`,
      )
    }
    lists[listName] = overriddenList(listName, lists[listName], override)
  }
  const overridden = { ...config, lists }
  kept.set(config, overridden)
  return overridden
}

/**
 * The `db` a procedure's own calls go through. Only the engine's binding sees
 * the overridden config: the context its rules and hooks receive is the
 * caller's own, whose `db` keeps the normal rules.
 */
export function overriddenDb<C extends { db: object }>(
  context: C,
  overrides: DefinedAccessOverrides | undefined,
): C['db'] {
  if (overrides === undefined) return context.db
  const engine = engineFaceOf(context)
  if (engine?._config === undefined) throw new EngineContextUnavailableError()
  const config = configWithOverrides(engine._config, overrides)
  return { ...context, db: buildDbDelegate(config, engine.ormHandle, engine) }.db
}
