import { describe, it, expect } from 'vitest'
import { getAuthTables } from 'better-auth/db'
import { mcp } from '@better-auth/mcp'
import type { BetterAuthOptions } from 'better-auth'
import type { DBFieldAttribute } from 'better-auth/db'
import type { ColumnTypeDescriptor, FieldConfig, OpenSaasConfig } from '@opensaas/stack-core'
import type { RelationshipField } from '@opensaas/stack-core/fields'
import { deriveAuthLists } from '../src/config/derive-auth-lists.js'
import type { NormalizedAuthModels } from '../src/config/types.js'

type Divergence = {
  model: string
  field: string
  dimension: string
  detail: string
}

const FK_BRIDGE: Record<string, Record<string, string>> = {
  session: { userId: 'user' },
  account: { userId: 'user' },
  oauthClient: { userId: 'user' },
  oauthRefreshToken: { userId: 'user', sessionId: 'session' },
  oauthAccessToken: { userId: 'user', sessionId: 'session', refreshId: 'refresh' },
  oauthConsent: { userId: 'user' },
}

const TIMESTAMP_FIELDS = new Set(['createdAt', 'updatedAt'])

function normalizeOnDelete(action: string): string {
  return action.replace(/\s+/g, '').toLowerCase()
}

const DRIFT_CONFIG: OpenSaasConfig = { db: { provider: 'postgresql' }, lists: {} }

function expectedColumnType(upstream: DBFieldAttribute): ColumnTypeDescriptor | undefined {
  switch (upstream.type) {
    case 'string':
      return { pack: 'pg', type: 'text' }
    case 'boolean':
      return { pack: 'pg', type: 'boolean' }
    case 'date':
      return { pack: 'pg', type: 'dateTime' }
    case 'number':
      return { pack: 'pg', type: upstream.bigint ? 'bigint' : 'int' }
    default:
      return undefined
  }
}

function describeColumnType(type: ColumnTypeDescriptor): string {
  return `${type.pack}/${type.type}`
}

function isRelationshipField(field: FieldConfig): field is RelationshipField {
  return field.type === 'relationship'
}

function compareScalarField(
  model: string,
  fieldKey: string,
  upstream: DBFieldAttribute,
  derived: FieldConfig | undefined,
  divergences: Divergence[],
): void {
  const descriptor = derived?.getContractField?.(fieldKey, model, DRIFT_CONFIG)
  if (!descriptor || descriptor.kind !== 'column') {
    divergences.push({
      model,
      field: fieldKey,
      dimension: 'field presence',
      detail: `better-auth declares '${fieldKey}' but the derived list has no matching field`,
    })
    return
  }

  const isNullable = descriptor.nullable
  const isUnique = descriptor.unique === true
  const isIndexed = descriptor.index === true

  const upstreamColumn = upstream.fieldName ?? fieldKey
  const derivedColumn = derived?.db?.map ?? fieldKey
  if (derivedColumn !== upstreamColumn) {
    divergences.push({
      model,
      field: fieldKey,
      dimension: 'column name',
      detail: `better-auth column "${upstreamColumn}" vs derived map "${derivedColumn}"`,
    })
  }

  const upstreamRequired = upstream.required ?? true
  if (isNullable === upstreamRequired) {
    divergences.push({
      model,
      field: fieldKey,
      dimension: 'requiredness',
      detail: `better-auth required=${upstreamRequired} vs derived nullable=${isNullable}`,
    })
  }

  const upstreamIndex = upstream.index === true
  if (isIndexed !== upstreamIndex) {
    divergences.push({
      model,
      field: fieldKey,
      dimension: 'index presence',
      detail: `better-auth index=${upstreamIndex} vs derived isIndexed=true is ${isIndexed}`,
    })
  }

  const upstreamUnique = upstream.unique === true
  if (isUnique !== upstreamUnique) {
    divergences.push({
      model,
      field: fieldKey,
      dimension: 'uniqueness',
      detail: `better-auth unique=${upstreamUnique} vs derived isIndexed='unique' is ${isUnique}`,
    })
  }

  const expectedType = expectedColumnType(upstream)
  if (
    expectedType !== undefined &&
    describeColumnType(descriptor.type) !== describeColumnType(expectedType)
  ) {
    divergences.push({
      model,
      field: fieldKey,
      dimension: 'scalar type',
      detail: `better-auth type "${upstream.type}"${upstream.bigint ? ' (bigint)' : ''} expects column "${describeColumnType(expectedType)}" vs derived "${describeColumnType(descriptor.type)}"`,
    })
  }

  if (
    expectedType !== undefined &&
    typeof upstream.defaultValue !== 'function' &&
    upstream.defaultValue !== undefined
  ) {
    if (derived?.defaultValue !== upstream.defaultValue) {
      divergences.push({
        model,
        field: fieldKey,
        dimension: 'default value',
        detail: `better-auth defaultValue=${JSON.stringify(upstream.defaultValue)} vs derived defaultValue=${JSON.stringify(derived?.defaultValue)}`,
      })
    }
  }
}

function compareForeignKeyField(
  model: string,
  upstreamFieldKey: string,
  upstream: DBFieldAttribute,
  derived: RelationshipField | undefined,
  listKeys: Record<string, string>,
  divergences: Divergence[],
): void {
  if (!derived) {
    divergences.push({
      model,
      field: upstreamFieldKey,
      dimension: 'field presence',
      detail: `better-auth declares '${upstreamFieldKey}' but the derived relationship is missing`,
    })
    return
  }

  const upstreamColumn = upstream.fieldName ?? upstreamFieldKey
  const foreignKey = derived.db?.foreignKey
  const derivedColumn = typeof foreignKey === 'object' ? foreignKey.map : undefined
  if (derivedColumn !== upstreamColumn) {
    divergences.push({
      model,
      field: upstreamFieldKey,
      dimension: 'column name',
      detail: `better-auth column "${upstreamColumn}" vs derived FK map "${derivedColumn}"`,
    })
  }

  const isIndexed = derived.isIndexed === true
  const upstreamIndex = upstream.index === true
  if (isIndexed !== upstreamIndex) {
    divergences.push({
      model,
      field: upstreamFieldKey,
      dimension: 'index presence',
      detail: `better-auth index=${upstreamIndex} vs derived isIndexed=true is ${isIndexed}`,
    })
  }

  const isUnique = derived.isIndexed === 'unique'
  const upstreamUnique = upstream.unique === true
  if (isUnique !== upstreamUnique) {
    divergences.push({
      model,
      field: upstreamFieldKey,
      dimension: 'uniqueness',
      detail: `better-auth unique=${upstreamUnique} vs derived isIndexed='unique' is ${isUnique}`,
    })
  }

  const isNullable = derived.db?.isNullable ?? true
  const derivedRequired = !isNullable
  const upstreamRequired = upstream.required ?? true
  if (derivedRequired !== upstreamRequired) {
    divergences.push({
      model,
      field: upstreamFieldKey,
      dimension: 'requiredness',
      detail: `better-auth required=${upstreamRequired} vs derived required=${derivedRequired}`,
    })
  }

  const references = upstream.references
  if (references) {
    const [targetListKey] = derived.ref.split('.')
    const expectedListKey = listKeys[references.model]
    if (targetListKey !== expectedListKey) {
      divergences.push({
        model,
        field: upstreamFieldKey,
        dimension: 'references',
        detail: `better-auth references model "${references.model}" (list "${expectedListKey}") vs derived ref targets "${targetListKey}"`,
      })
    }

    const derivedOnDelete = derived.db?.onDelete ?? ''
    const upstreamOnDelete = references.onDelete ?? 'cascade'
    if (normalizeOnDelete(derivedOnDelete) !== normalizeOnDelete(upstreamOnDelete)) {
      divergences.push({
        model,
        field: upstreamFieldKey,
        dimension: 'references',
        detail: `better-auth onDelete="${upstreamOnDelete}" vs derived db.onDelete "${derivedOnDelete}"`,
      })
    }
  }
}

function compareModel(
  model: string,
  upstreamFields: Record<string, DBFieldAttribute>,
  derivedFields: Record<string, FieldConfig>,
  listKeys: Record<string, string>,
  divergences: Divergence[],
): void {
  const bridges = FK_BRIDGE[model] ?? {}

  for (const [fieldKey, upstream] of Object.entries(upstreamFields)) {
    if (TIMESTAMP_FIELDS.has(fieldKey)) continue

    const bridgedKey = bridges[fieldKey]
    if (bridgedKey) {
      const candidate = derivedFields[bridgedKey]
      const relationshipField = candidate && isRelationshipField(candidate) ? candidate : undefined
      compareForeignKeyField(model, fieldKey, upstream, relationshipField, listKeys, divergences)
    } else {
      compareScalarField(model, fieldKey, upstream, derivedFields[fieldKey], divergences)
    }
  }
}

const KNOWN_EXCEPTIONS: Divergence[] = []

function exceptionKey(d: Divergence): string {
  return `${d.model}.${d.field}:${d.dimension}`
}

describe('derived auth lists match better-auth’s own table definitions (issue #988)', () => {
  const defaultModels: NormalizedAuthModels = {
    user: { modelName: 'User', fields: {} },
    session: { modelName: 'Session', fields: {} },
    account: { modelName: 'Account', fields: {} },
    verification: { modelName: 'Verification', fields: {} },
  }

  const defaultOptions: BetterAuthOptions = {}
  const upstreamTables = getAuthTables(defaultOptions)
  const { keys, lists } = deriveAuthLists(defaultModels)

  const divergences: Divergence[] = []
  for (const model of ['user', 'session', 'account', 'verification'] as const) {
    const listKey = keys[model]
    compareModel(model, upstreamTables[model].fields, lists[listKey].fields, keys, divergences)
  }

  const unexpected = divergences.filter(
    (d) => !KNOWN_EXCEPTIONS.some((known) => exceptionKey(known) === exceptionKey(d)),
  )
  const staleExceptions = KNOWN_EXCEPTIONS.filter(
    (known) => !divergences.some((d) => exceptionKey(d) === exceptionKey(known)),
  )

  it('has no unexpected divergences from better-auth’s user/session/account/verification tables', () => {
    expect(unexpected, JSON.stringify(unexpected, null, 2)).toEqual([])
  })

  it('has no stale exception-list entries (fixed drift must be removed from KNOWN_EXCEPTIONS)', () => {
    expect(staleExceptions, JSON.stringify(staleExceptions, null, 2)).toEqual([])
  })

  it('detects a real regression: removing isIndexed from Session.user', () => {
    const mutated = deriveAuthLists(defaultModels)
    const userField = mutated.lists[mutated.keys.session].fields.user
    if (!isRelationshipField(userField))
      throw new Error('expected Session.user to be a relationship')
    userField.isIndexed = false

    const regressionDivergences: Divergence[] = []
    compareModel(
      'session',
      upstreamTables.session.fields,
      mutated.lists[mutated.keys.session].fields,
      mutated.keys,
      regressionDivergences,
    )

    expect(regressionDivergences).toContainEqual(
      expect.objectContaining({ model: 'session', field: 'userId', dimension: 'index presence' }),
    )
  })

  it('detects a real regression: changing the userId FK column map', () => {
    const mutated = deriveAuthLists(defaultModels)
    const userField = mutated.lists[mutated.keys.account].fields.user
    if (!isRelationshipField(userField))
      throw new Error('expected Account.user to be a relationship')
    userField.db = { ...userField.db, foreignKey: { map: 'wrong_column' } }

    const regressionDivergences: Divergence[] = []
    compareModel(
      'account',
      upstreamTables.account.fields,
      mutated.lists[mutated.keys.account].fields,
      mutated.keys,
      regressionDivergences,
    )

    expect(regressionDivergences).toContainEqual(
      expect.objectContaining({ model: 'account', field: 'userId', dimension: 'column name' }),
    )
  })

  it('detects a real regression: a field upstream declares going missing from the derived list', () => {
    const mutated = deriveAuthLists(defaultModels)
    delete mutated.lists[mutated.keys.account].fields.scope

    const regressionDivergences: Divergence[] = []
    compareModel(
      'account',
      upstreamTables.account.fields,
      mutated.lists[mutated.keys.account].fields,
      mutated.keys,
      regressionDivergences,
    )

    expect(regressionDivergences).toContainEqual(
      expect.objectContaining({ model: 'account', field: 'scope', dimension: 'field presence' }),
    )
  })
})

describe('derived RateLimit list matches better-auth’s database-backed rateLimit table (issue #988)', () => {
  const models: NormalizedAuthModels = {
    user: { modelName: 'User', fields: {} },
    session: { modelName: 'Session', fields: {} },
    account: { modelName: 'Account', fields: {} },
    verification: { modelName: 'Verification', fields: {} },
    rateLimit: { modelName: 'RateLimit', fields: {} },
  }

  const rateLimitOptions: BetterAuthOptions = { rateLimit: { storage: 'database' } }
  const upstreamTables = getAuthTables(rateLimitOptions)
  const { keys, lists } = deriveAuthLists(models)

  it('is present upstream only when rateLimit.storage is "database"', () => {
    expect(upstreamTables.rateLimit).toBeDefined()
    expect(keys.rateLimit).toBe('RateLimit')
  })

  it('has no divergences on key/count/lastRequest', () => {
    const divergences: Divergence[] = []
    compareModel(
      'rateLimit',
      upstreamTables.rateLimit.fields,
      lists.RateLimit.fields,
      keys,
      divergences,
    )

    expect(divergences, JSON.stringify(divergences, null, 2)).toEqual([])
  })
})

describe('derived better-auth plugin tables match better-auth’s own table definitions (issue #992)', () => {
  const defaultModels: NormalizedAuthModels = {
    user: { modelName: 'User', fields: {} },
    session: { modelName: 'Session', fields: {} },
    account: { modelName: 'Account', fields: {} },
    verification: { modelName: 'Verification', fields: {} },
  }

  const plugin = mcp({
    loginPage: '/sign-in',
    consentPage: '/consent',
    resource: 'https://example.com/mcp',
  })
  const upstreamTables = getAuthTables({ plugins: [plugin] })
  const { keys, lists } = deriveAuthLists(defaultModels, {}, {}, [plugin])
  const pluginModelToListKey: Record<string, string> = {
    oauthClient: 'OauthClient',
    oauthClientAssertion: 'OauthClientAssertion',
    oauthClientResource: 'OauthClientResource',
    oauthAccessToken: 'OauthAccessToken',
    oauthRefreshToken: 'OauthRefreshToken',
    oauthResource: 'OauthResource',
    oauthConsent: 'OauthConsent',
  }
  const listKeys = { ...keys, ...pluginModelToListKey }

  const divergences: Divergence[] = []
  for (const model of Object.keys(pluginModelToListKey)) {
    const listKey = pluginModelToListKey[model]
    compareModel(model, upstreamTables[model].fields, lists[listKey].fields, listKeys, divergences)
  }

  const unexpected = divergences.filter(
    (d) => !KNOWN_EXCEPTIONS.some((known) => exceptionKey(known) === exceptionKey(d)),
  )

  it('has no unexpected divergences from better-auth’s MCP plugin OAuth tables', () => {
    expect(unexpected, JSON.stringify(unexpected, null, 2)).toEqual([])
  })

  it('derives every OAuth table under a PascalCase key', () => {
    for (const listKey of Object.values(pluginModelToListKey)) {
      expect(lists).toHaveProperty(listKey)
    }
  })
})
