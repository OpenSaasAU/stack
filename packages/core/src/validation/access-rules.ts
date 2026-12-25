import type { ListConfig, NeedsObject, OpenSaasConfig, TypeInfo } from '../config/types.js'
import { deriveRelatedLists, needsEntriesOf } from '../contract/dependencies.js'
import { isRelationshipField } from '../fields/index.js'

const ORDINARY_USER_ID = 'opensaas-generate-ordinary-user'
const OTHER_USER_ID = 'opensaas-generate-other-user'
const RULE_ANSWER_LIMIT_MS = 1000

type Operation = 'query' | 'create' | 'update' | 'delete'

/** A field whose access the config leaves open where it looks like a decision was needed (ADR-0105). */
export interface AccessRuleRefusal {
  listKey: string
  fieldKey: string
  reason: 'undecided-owner' | 'undecided-computed-read'
  /** Ready to print: names the list, the field and the fix. */
  message: string
}

export type RuleSettlement =
  { kind: 'answered'; answer: unknown } | { kind: 'threw'; error: unknown } | { kind: 'unsettled' }

/** What an access rule came to when asked outside a request, giving up on one that has not settled in a second. */
export async function settleRule(ask: () => unknown): Promise<RuleSettlement> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const answered = Promise.resolve(ask()).then((answer): RuleSettlement => ({
      kind: 'answered',
      answer,
    }))
    const limit = new Promise<RuleSettlement>((resolve) => {
      timer = setTimeout(() => resolve({ kind: 'unsettled' }), RULE_ANSWER_LIMIT_MS)
    })
    return await Promise.race([answered, limit])
  } catch (error) {
    return { kind: 'threw', error }
  } finally {
    clearTimeout(timer)
  }
}

async function askAsOrdinaryUser(
  rule: ((...args: never[]) => unknown) | undefined,
  item?: Record<string, unknown>,
  inputData?: Record<string, unknown>,
): Promise<unknown> {
  if (rule === undefined) return false
  const session = { userId: ORDINARY_USER_ID }
  const settled = await settleRule(() =>
    Reflect.apply(rule, undefined, [{ session, item, inputData, context: { session } }]),
  )
  return settled.kind === 'answered' ? settled.answer : undefined
}

/** Whether an update rule lets a signed-in user with no other claim change the row that is their own. */
export async function letsUsersUpdateOwnRow(listConfig: ListConfig<TypeInfo>): Promise<boolean> {
  const answer = await askAsOrdinaryUser(listConfig.access?.operation?.update, {
    id: ORDINARY_USER_ID,
  })
  return answer === true || (typeof answer === 'object' && answer !== null)
}

function namesOrdinaryUser(condition: unknown): boolean {
  if (condition === ORDINARY_USER_ID) return true
  if (typeof condition !== 'object' || condition === null) return false
  if ('equals' in condition) return namesOrdinaryUser(condition.equals)
  if ('is' in condition) return namesOrdinaryUser(condition.is)
  return 'id' in condition && namesOrdinaryUser(condition.id)
}

function filterNamesOwner(filter: unknown, fieldKey: string): boolean {
  if (Array.isArray(filter)) return filter.some((entry) => filterNamesOwner(entry, fieldKey))
  if (typeof filter !== 'object' || filter === null) return false
  return Object.entries(filter).some(([key, condition]) =>
    key === 'AND' || key === 'OR'
      ? filterNamesOwner(condition, fieldKey)
      : (key === fieldKey || key === `${fieldKey}Id`) && namesOrdinaryUser(condition),
  )
}

function rowOwnedBy(fieldKey: string, userId: string): Record<string, unknown> {
  return { id: 'opensaas-generate-row', [`${fieldKey}Id`]: userId, [fieldKey]: { id: userId } }
}

function createNaming(fieldKey: string, userId: string): Record<string, unknown> {
  return { [`${fieldKey}Id`]: userId, [fieldKey]: { connect: { id: userId } } }
}

async function scopesToOwner(
  listConfig: ListConfig<TypeInfo>,
  operation: Operation,
  fieldKey: string,
): Promise<boolean> {
  const rule = listConfig.access?.operation?.[operation]
  const ownRow = await askAsOrdinaryUser(rule, rowOwnedBy(fieldKey, ORDINARY_USER_ID))
  if (ownRow !== true) return filterNamesOwner(ownRow, fieldKey)
  return (await askAsOrdinaryUser(rule, rowOwnedBy(fieldKey, OTHER_USER_ID))) === false
}

async function refuseUndecidedOwners(
  listKey: string,
  listConfig: ListConfig<TypeInfo>,
): Promise<AccessRuleRefusal[]> {
  const refusals: AccessRuleRefusal[] = []

  for (const [fieldKey, field] of Object.entries(listConfig.fields)) {
    if (!isRelationshipField(field) || field.many || field.access?.write === 'hooks') continue
    if (field.access?.create && field.access.update) continue

    const scopesUpdate = await scopesToOwner(listConfig, 'update', fieldKey)
    if (!scopesUpdate && !(await scopesToOwner(listConfig, 'delete', fieldKey))) continue

    const createIsOpen =
      !field.access?.create &&
      (await askAsOrdinaryUser(
        listConfig.access?.operation?.create,
        undefined,
        createNaming(fieldKey, OTHER_USER_ID),
      )) === true
    const missing = [
      ...(createIsOpen ? ['create'] : []),
      ...(scopesUpdate && !field.access?.update ? ['update'] : []),
    ]
    if (missing.length === 0) continue

    refusals.push({
      listKey,
      fieldKey,
      reason: 'undecided-owner',
      message:
        `"${listKey}.${fieldKey}" says whose row it is, but has no ${missing.join(' and ')} rule, ` +
        `so a signed-in user can put someone else's id there. Put ownedBy: '${fieldKey}' on ` +
        `"${listKey}", or give the field its own access: { ${missing
          .map((slot) => `${slot}: …`)
          .join(', ')} }. Write () => true if any user may be named.`,
    })
  }

  return refusals
}

function closedFieldNamed(
  config: OpenSaasConfig,
  relatedList: ReturnType<typeof deriveRelatedLists>,
  listKey: string,
  needs: NeedsObject[string],
): string | undefined {
  if (needs === true) return undefined
  for (const [name, beneath] of needsEntriesOf(needs)) {
    if (config.lists[listKey]?.fields[name]?.access?.read) return `${listKey}.${name}`
    const related = relatedList(listKey, name)
    const found = related && closedFieldNamed(config, relatedList, related, beneath)
    if (found) return found
  }
  return undefined
}

function refuseUndecidedComputedReads(config: OpenSaasConfig): AccessRuleRefusal[] {
  const refusals: AccessRuleRefusal[] = []
  let related: ReturnType<typeof deriveRelatedLists> | undefined

  for (const [listKey, listConfig] of Object.entries(config.lists)) {
    for (const [fieldKey, field] of Object.entries(listConfig.fields)) {
      if (!field.needs || field.access?.read) continue
      related ??= deriveRelatedLists(config)
      const closed = closedFieldNamed(config, related, listKey, field.needs)
      if (closed === undefined) continue
      refusals.push({
        listKey,
        fieldKey,
        reason: 'undecided-computed-read',
        message:
          `"${listKey}.${fieldKey}" is made from "${closed}", which has a read rule, but has none ` +
          `itself, so it is shown to people who may not read "${closed}". Give "${listKey}.${fieldKey}" ` +
          `the same access: { read }, or read: () => true if its value gives nothing away.`,
      })
    }
  }

  return refusals
}

/**
 * The access mistakes a config shows on its own (ADR-0105). Only a field with
 * no rule is reported: any rule on it, however open, is taken as a decision.
 */
export async function validateAccessRules(config: OpenSaasConfig): Promise<AccessRuleRefusal[]> {
  const owners = await Promise.all(
    Object.entries(config.lists).map(([listKey, listConfig]) =>
      refuseUndecidedOwners(listKey, listConfig),
    ),
  )
  return [...owners.flat(), ...refuseUndecidedComputedReads(config)]
}
