import { list } from '@opensaas/stack-core'
import {
  text,
  timestamp,
  checkbox,
  integer,
  bigInt,
  relationship,
} from '@opensaas/stack-core/fields'
import { getAuthTables } from 'better-auth/db'
import type { BetterAuthOptions, BetterAuthPlugin } from 'better-auth'
import type { DBFieldAttribute } from 'better-auth/db'
import type {
  ListConfig,
  FieldConfig,
  ListIndex,
  FieldAccess,
  ReferentialAction,
} from '@opensaas/stack-core'
import type { RelationshipField } from '@opensaas/stack-core/fields'
import type { ExtendUserListConfig } from '../lists/index.js'
import type { AuthAccessConfig, NormalizedAuthModelConfig, NormalizedAuthModels } from './types.js'

/**
 * The derived Auth list set together with the keys each of the five base
 * better-auth models was placed under. Keys are surfaced separately so
 * callers (plugin add-vs-extend logic, runtime user-key resolution) don't
 * have to re-derive them. Better-auth *plugin* tables (e.g. `oauthApplication`)
 * are derived alongside these but aren't named here — their keys are only
 * needed internally, to resolve a reference target, and by callers that just
 * want every derived list (`Object.keys(lists)`).
 */
export type DerivedAuthLists = {
  keys: {
    user: string
    session: string
    account: string
    verification: string
    /** Only present when a `RateLimit` list was derived (`rateLimit.storage === 'database'`). */
    rateLimit?: string
  }
  /** The derived list configs, keyed by their derived list keys — base models and plugin tables alike. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- ListConfig must accept any TypeInfo
  lists: Record<string, ListConfig<any>>
  /**
   * Every better-auth model key — base models and plugin tables alike — mapped
   * to the list key it was derived under. The Auth adapter resolves a model
   * through this rather than re-deriving the naming rules (ADR-0060).
   */
  registry: Record<string, string>
}

type BaseModelKey = 'user' | 'session' | 'account' | 'verification' | 'rateLimit'
const BASE_MODEL_KEYS: readonly BaseModelKey[] = [
  'user',
  'session',
  'account',
  'verification',
  'rateLimit',
]

const FIELD_ORDER: Partial<Record<BaseModelKey, string[]>> = {
  user: ['name', 'email', 'emailVerified', 'image'],
  session: ['token', 'expiresAt', 'ipAddress', 'userAgent', 'user'],
  account: [
    'accountId',
    'providerId',
    'user',
    'accessToken',
    'refreshToken',
    'accessTokenExpiresAt',
    'refreshTokenExpiresAt',
    'scope',
    'idToken',
    'password',
  ],
  verification: ['identifier', 'value', 'expiresAt'],
  rateLimit: ['key', 'count', 'lastRequest'],
}

const TIMESTAMP_FIELDS = new Set(['createdAt', 'updatedAt'])

const CREDENTIAL_FIELDS: Record<string, readonly string[]> = {
  session: ['token'],
  verification: ['identifier', 'value'],
  account: ['password', 'accessToken', 'refreshToken', 'idToken'],
  oauthClient: ['clientSecret'],
  oauthAccessToken: ['token'],
  oauthRefreshToken: ['token', 'rotationReplayResponse'],
  twoFactor: ['secret', 'backupCodes'],
  jwks: ['privateKey'],
  deviceCode: ['deviceCode', 'userCode'],
}

const DENY_READ: Exclude<FieldAccess, { write: 'hooks' }> = { read: () => false }
const DENY_WRITE: Exclude<FieldAccess, { write: 'hooks' }> = {
  create: () => false,
  update: () => false,
  allowCreateDefault: true,
}

const DENY_UPDATE: Exclude<FieldAccess, { write: 'hooks' }> = { update: () => false }

/**
 * Identity fields better-auth refuses to update through `updateUser` with an endpoint
 * hook rather than `input: false` (ADR-0073 amendment). Keyed by better-auth model key.
 * - email: better-auth `api/routes/update-user` (EMAIL_CAN_NOT_BE_UPDATED)
 * - phoneNumber: phoneNumber plugin before-hook ("Phone number cannot be updated")
 * - username: username plugin validator and `immutableUsername` (refused upstream only under `immutableUsername`; denied here regardless. displayUsername is updatable upstream, so it is not listed)
 * Update only: create stays open so an admin can still create a user.
 */
export const HOOK_GUARDED_IDENTITY_FIELDS: Readonly<Record<string, readonly string[]>> = {
  user: ['email', 'phoneNumber', 'username'],
}

const IDENTITY_FOREIGN_KEYS: Readonly<Record<string, readonly string[]>> = {
  session: ['userId'],
  account: ['userId'],
}

type CredentialFieldRegistry = Record<string, ReadonlySet<string>>

function buildCredentialFieldRegistry(
  tables: Record<string, ResolvedTable>,
  appConfig: Record<string, string[]>,
): CredentialFieldRegistry {
  const merged = new Map<string, Set<string>>()
  for (const [modelKey, fields] of Object.entries(CREDENTIAL_FIELDS)) {
    merged.set(modelKey, new Set(fields))
  }
  for (const [modelKey, fields] of Object.entries(appConfig)) {
    const set = merged.get(modelKey) ?? new Set<string>()
    for (const fieldKey of fields) set.add(fieldKey)
    merged.set(modelKey, set)
  }

  const registry: CredentialFieldRegistry = {}
  for (const [modelKey, fields] of merged) {
    const table = tables[modelKey]
    if (!table) continue
    for (const fieldKey of fields) {
      const upstream = table.fields[fieldKey]
      if (!upstream) {
        throw new Error(
          `deriveAuthLists: credentialFields names "${modelKey}.${fieldKey}", but "${modelKey}" has no field "${fieldKey}"`,
        )
      }
      if (upstream.references?.field === 'id' && relationshipFieldName(fieldKey) !== fieldKey) {
        throw new Error(
          `deriveAuthLists: credentialFields names "${modelKey}.${fieldKey}", but "${fieldKey}" is a ` +
            `relationship field (references "${upstream.references.model}.id"), not a scalar credential column`,
        )
      }
    }
    registry[modelKey] = fields
  }
  return registry
}

type FieldAccessOverrideRegistry = Record<string, Record<string, FieldAccess>>

function buildFieldAccessOverrideRegistry(
  tables: Record<string, ResolvedTable>,
  credentialRegistry: CredentialFieldRegistry,
  appConfig: Record<string, Record<string, FieldAccess>>,
): FieldAccessOverrideRegistry {
  const registry: FieldAccessOverrideRegistry = {}
  for (const [modelKey, fields] of Object.entries(appConfig)) {
    const table = tables[modelKey]
    if (!table) continue

    const resolvedFields: Record<string, FieldAccess> = {}
    for (const [fieldKey, access] of Object.entries(fields)) {
      const upstream = table.fields[fieldKey]
      if (!upstream) {
        throw new Error(
          `deriveAuthLists: fieldAccess names "${modelKey}.${fieldKey}", but "${modelKey}" has no field "${fieldKey}"`,
        )
      }
      if ('read' in access && credentialRegistry[modelKey]?.has(fieldKey)) {
        throw new Error(
          `deriveAuthLists: fieldAccess sets "read" on "${modelKey}.${fieldKey}", which is a credential ` +
            `field (ADR-0036) — its read-deny cannot be reopened`,
        )
      }
      resolvedFields[fieldKey] = access
    }
    registry[modelKey] = resolvedFields
  }
  return registry
}

function withFieldAccess<T extends FieldConfig>(
  credentialRegistry: CredentialFieldRegistry,
  overrideRegistry: FieldAccessOverrideRegistry,
  modelKey: string,
  fieldKey: string,
  upstream: DBFieldAttribute,
  field: T,
): T {
  const isCredential = credentialRegistry[modelKey]?.has(fieldKey) ?? false
  const isWriteDenied =
    upstream.input === false ||
    isCredential ||
    (IDENTITY_FOREIGN_KEYS[modelKey]?.includes(fieldKey) ?? false)
  const isUpdateDenied = HOOK_GUARDED_IDENTITY_FIELDS[modelKey]?.includes(fieldKey) ?? false
  const override = overrideRegistry[modelKey]?.[fieldKey]

  if (!isCredential && !isWriteDenied && !isUpdateDenied && !override) return field

  const access: Exclude<FieldAccess, { write: 'hooks' }> = {
    ...(isCredential ? DENY_READ : {}),
    ...(isUpdateDenied ? DENY_UPDATE : {}),
    ...(isWriteDenied ? DENY_WRITE : {}),
  }
  if (override?.read !== undefined) access.read = override.read
  if (override?.create !== undefined) access.create = override.create
  if (override?.update !== undefined) access.update = override.update

  return {
    ...field,
    access,
    ...(isCredential
      ? {
          ui: {
            ...field.ui,
            listView: { ...field.ui?.listView, defaultColumn: false },
          },
        }
      : {}),
  }
}

function hasSymmetricTimestamps(upstreamFields: Record<string, DBFieldAttribute>): boolean {
  return 'createdAt' in upstreamFields && 'updatedAt' in upstreamFields
}

const REVERSE_RELATION_NAME_OVERRIDES: Partial<Record<string, string>> = {}

function pluralize(word: string): string {
  if (/[sxz]$|[cs]h$/.test(word)) return `${word}es`
  if (/[^aeiou]y$/.test(word)) return `${word.slice(0, -1)}ies`
  return `${word}s`
}

function reverseRelationName(modelKey: string): string {
  return REVERSE_RELATION_NAME_OVERRIDES[modelKey] ?? pluralize(modelKey)
}

function relationshipFieldName(upstreamFieldKey: string): string {
  return upstreamFieldKey.endsWith('Id') ? upstreamFieldKey.slice(0, -2) : upstreamFieldKey
}

const ON_DELETE_ACTIONS: Record<string, ReferentialAction> = {
  cascade: 'cascade',
  restrict: 'restrict',
  'set null': 'setNull',
  'set default': 'setDefault',
  'no action': 'noAction',
}

function mapOnDelete(action: string): ReferentialAction {
  return ON_DELETE_ACTIONS[action] ?? 'cascade'
}

function pascalCaseModelName(modelName: string): string {
  if (/[_-]/.test(modelName)) {
    return modelName
      .split(/[_-]/)
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join('')
  }
  return modelName.charAt(0).toUpperCase() + modelName.slice(1)
}

function scalarIsIndexed(upstream: DBFieldAttribute): true | 'unique' | undefined {
  if (upstream.unique) return 'unique'
  if (upstream.index) return true
  return undefined
}

function claimedIndexFields(indexes: ListIndex[]): Set<string> {
  const claimed = new Set<string>()
  for (const index of indexes) {
    if (index.where !== undefined) continue
    for (const fieldRef of index.fields) {
      claimed.add(typeof fieldRef === 'string' ? fieldRef : fieldRef.field)
    }
  }
  return claimed
}

function assertNoFieldsRemapCollision(
  baseKey: BaseModelKey,
  model: NormalizedAuthModelConfig,
  table: ResolvedTable,
): void {
  const fieldKeys = new Set(Object.keys(table.fields))
  for (const [fieldKey, target] of Object.entries(model.fields)) {
    if (target === fieldKey) continue
    if (fieldKeys.has(target)) {
      throw new Error(
        `deriveAuthLists: "${baseKey}.fields" remaps "${fieldKey}" to "${target}", which ` +
          `collides with "${baseKey}.${target}"'s own field key on the same model — ` +
          `better-auth would resolve column "${target}" back to "${target}" instead of ` +
          `"${fieldKey}", silently misattributing "${fieldKey}"'s attributes. Pick a target ` +
          `for "${baseKey}.fields.${fieldKey}" that isn't another field's own key.`,
      )
    }
  }
}

function scalarFieldDb(
  fieldKey: string,
  upstream: DBFieldAttribute,
): { isNullable: boolean; map?: string } {
  const columnName = upstream.fieldName ?? fieldKey
  return {
    isNullable: !(upstream.required ?? true),
    ...(columnName !== fieldKey ? { map: columnName } : {}),
  }
}

function withLowercasedEmail(field: FieldConfig): FieldConfig {
  return {
    ...field,
    hooks: {
      ...field.hooks,
      resolveInput: ({ resolvedData, fieldKey }) => {
        const value = resolvedData[fieldKey]
        return typeof value === 'string' ? value.toLowerCase() : value
      },
    },
  }
}

function buildScalarField(
  fieldKey: string,
  upstream: DBFieldAttribute,
  suppressIndex: boolean,
): FieldConfig {
  const isRequired = upstream.required ?? true
  const isIndexed = suppressIndex ? undefined : scalarIsIndexed(upstream)
  const db = scalarFieldDb(fieldKey, upstream)

  switch (upstream.type) {
    case 'string': {
      const staticDefault =
        typeof upstream.defaultValue === 'function' ? undefined : upstream.defaultValue
      return text({
        ...(isRequired ? { validation: { isRequired: true as const } } : {}),
        ...(isIndexed ? { isIndexed } : {}),
        ...(staticDefault !== undefined ? { defaultValue: staticDefault as string } : {}),
        db,
      })
    }
    case 'boolean': {
      const staticDefault =
        typeof upstream.defaultValue === 'function' ? undefined : upstream.defaultValue
      return checkbox({
        ...(isIndexed ? { isIndexed } : {}),
        ...(staticDefault !== undefined ? { defaultValue: staticDefault as boolean } : {}),
        db,
      })
    }
    case 'date':
      return timestamp({ ...(isIndexed ? { isIndexed } : {}), db })
    case 'number': {
      const staticDefault =
        typeof upstream.defaultValue === 'function' ? undefined : upstream.defaultValue
      return upstream.bigint
        ? bigInt({
            ...(isRequired ? { validation: { isRequired: true as const } } : {}),
            ...(isIndexed ? { isIndexed } : {}),
            ...(staticDefault !== undefined ? { defaultValue: staticDefault as number } : {}),
            db,
          })
        : integer({
            ...(isRequired ? { validation: { isRequired: true as const } } : {}),
            ...(isIndexed ? { isIndexed } : {}),
            ...(staticDefault !== undefined ? { defaultValue: staticDefault as number } : {}),
            db,
          })
    }
    case 'json':
    case 'string[]':
    case 'number[]':
      return text({
        ...(isRequired ? { validation: { isRequired: true as const } } : {}),
        ...(isIndexed ? { isIndexed } : {}),
        db,
      })
    default:
      console.warn(
        `[stack-auth] Unknown better-auth field type "${upstream.type}" for field "${fieldKey}", defaulting to text field`,
      )
      return text({
        ...(isRequired ? { validation: { isRequired: true as const } } : {}),
        ...(isIndexed ? { isIndexed } : {}),
        db,
      })
  }
}

function buildForeignKeyField(
  fieldKey: string,
  upstream: DBFieldAttribute,
  targetListKey: string,
  reverseFieldName: string,
  suppressIndex: boolean,
): RelationshipField {
  const references = upstream.references
  if (!references) {
    throw new Error(
      `deriveAuthLists: "${fieldKey}" was routed as a foreign key but has no references`,
    )
  }

  const isRequired = upstream.required ?? true
  const columnName = upstream.fieldName ?? fieldKey
  const onDelete = mapOnDelete(references.onDelete ?? 'cascade')
  const isIndexed = suppressIndex ? (false as const) : scalarIsIndexed(upstream)

  return relationship({
    ref: `${targetListKey}.${reverseFieldName}`,
    ...(isIndexed !== undefined ? { isIndexed } : {}),
    db: {
      isNullable: !isRequired,
      foreignKey: { map: columnName },
      onDelete,
    },
  })
}

function listDb(
  model: NormalizedAuthModelConfig,
  timestamps: boolean,
): { timestamps?: true; map?: string; schema?: string; indexes?: ListIndex[] } {
  const schema = model.schema
  const indexes = model.indexes
  return {
    ...(timestamps ? { timestamps: true as const } : {}),
    ...(model.tableName !== undefined ? { map: model.tableName } : {}),
    ...(schema !== undefined ? { schema } : {}),
    ...(indexes && indexes.length > 0 ? { indexes } : {}),
  }
}

function betterAuthModelOptions(model: NormalizedAuthModelConfig): {
  fields: Record<string, string>
} {
  return { fields: model.fields }
}

/**
 * The options object fed to `getAuthTables` — carries the per-model column
 * overrides the app configured, plus the app's better-auth plugins so their
 * own `schema` (base-model extensions and standalone plugin tables alike)
 * merges into the same resolved table set (issue #992).
 */
export function buildBetterAuthTableOptions(
  models: NormalizedAuthModels,
  plugins: BetterAuthPlugin[],
): BetterAuthOptions {
  return {
    user: betterAuthModelOptions(models.user),
    session: betterAuthModelOptions(models.session),
    account: betterAuthModelOptions(models.account),
    verification: betterAuthModelOptions(models.verification),
    ...(models.rateLimit
      ? { rateLimit: { storage: 'database' as const, ...betterAuthModelOptions(models.rateLimit) } }
      : {}),
    ...(plugins.length ? { plugins } : {}),
  }
}

type ResolvedTable = { modelName: string; fields: Record<string, DBFieldAttribute> }

function buildModelRegistry(
  tables: Record<string, ResolvedTable>,
  models: NormalizedAuthModels,
): { keys: DerivedAuthLists['keys']; registry: Map<string, string> } {
  const keys: DerivedAuthLists['keys'] = {
    user: models.user.modelName,
    session: models.session.modelName,
    account: models.account.modelName,
    verification: models.verification.modelName,
    ...(models.rateLimit ? { rateLimit: models.rateLimit.modelName } : {}),
  }

  const registry = new Map<string, string>()
  for (const baseKey of BASE_MODEL_KEYS) {
    const listKey = keys[baseKey]
    if (listKey) registry.set(baseKey, listKey)
  }

  for (const modelKey of Object.keys(tables)) {
    if (registry.has(modelKey)) continue
    registry.set(modelKey, pascalCaseModelName(tables[modelKey].modelName))
  }

  return { keys, registry }
}

/**
 * Derive the OpenSaaS Auth lists from the resolved better-auth model config —
 * the four base models, an optional database-backed `RateLimit`, and any
 * table a better-auth plugin declares in its own `schema` (issue #992).
 *
 * Per ADR-0013 every derived list ships **closed** (no permissive operation
 * access) unless the application supplies access via `accessConfig` (the
 * `authPlugin({ access: … })` passthrough, keyed by better-auth model name) or,
 * for the user list specifically, `userConfig.access` (`extendUserList.access`,
 * which takes precedence — see {@link AuthAccessConfig}). Plugin tables have no
 * `access` passthrough at all — an app that needs to grant access declares the
 * list itself under the same derived key so this function's field-only merge
 * (in `authPlugin`'s add-vs-extend loop) leaves the app's own access standing.
 *
 * A fifth `RateLimit` list is included only when `models.rateLimit` is
 * present (i.e. `rateLimit.storage === 'database'`).
 *
 * Each base model's `indexes` (`AuthModelConfig.indexes`) carries through to
 * the derived list's `db.indexes` unchanged, and suppresses this function's
 * own derived field-level `isIndexed` for any column an entry names — the
 * application's declaration wins over a derived default (ADR-0035).
 *
 * @param models - Resolved better-auth per-model config (modelName + field column maps + app-supplied indexes)
 * @param userConfig - Extra User-list fields/access/hooks supplied via `extendUserList`
 * @param accessConfig - App-authored access for each base Auth list, keyed by better-auth model name
 * @param plugins - The app's better-auth plugins (`authPlugin({ betterAuthPlugins })`), whose own
 *   `schema` (base-model extensions and standalone plugin tables) is derived alongside the base models
 * @param credentialFieldsConfig - App-authored additions to the credential-field read-deny
 *   (`authPlugin({ credentialFields })`), keyed by better-auth model key. Additive only — see
 *   {@link buildCredentialFieldRegistry}.
 * @param fieldAccessConfig - App-authored field-access overrides (`authPlugin({ fieldAccess })`,
 *   ADR-0073), keyed by better-auth model key then field key. See {@link buildFieldAccessOverrideRegistry}.
 * @returns The derived base-model list keys and every derived list config (base models and plugin tables)
 */
export function deriveAuthLists(
  models: NormalizedAuthModels,
  userConfig: ExtendUserListConfig = {},
  accessConfig: AuthAccessConfig = {},
  plugins: BetterAuthPlugin[] = [],
  credentialFieldsConfig: Record<string, string[]> = {},
  fieldAccessConfig: Record<string, Record<string, FieldAccess>> = {},
): DerivedAuthLists {
  const tables = getAuthTables(buildBetterAuthTableOptions(models, plugins)) as Record<
    string,
    ResolvedTable
  >
  const { keys, registry } = buildModelRegistry(tables, models)

  for (const baseKey of BASE_MODEL_KEYS) {
    const model = models[baseKey]
    const table = tables[baseKey]
    if (model && table) assertNoFieldsRemapCollision(baseKey, model, table)
  }

  const credentialRegistry = buildCredentialFieldRegistry(tables, credentialFieldsConfig)
  const fieldAccessRegistry = buildFieldAccessOverrideRegistry(
    tables,
    credentialRegistry,
    fieldAccessConfig,
  )

  const claimedFieldsByModel: Partial<Record<BaseModelKey, Set<string>>> = {}
  for (const baseKey of BASE_MODEL_KEYS) {
    const model = models[baseKey]
    if (model) claimedFieldsByModel[baseKey] = claimedIndexFields(model.indexes ?? [])
  }

  const scalarFields: Record<string, Record<string, FieldConfig>> = {}
  const foreignKeyFields: Record<string, Record<string, RelationshipField>> = {}
  const reverseRelationFields: Record<string, Record<string, RelationshipField>> = {}

  for (const modelKey of Object.keys(tables)) {
    const upstreamFields = tables[modelKey].fields
    const skipTimestampFields =
      (BASE_MODEL_KEYS as readonly string[]).includes(modelKey) ||
      hasSymmetricTimestamps(upstreamFields)
    for (const [fieldKey, upstream] of Object.entries(upstreamFields)) {
      if (TIMESTAMP_FIELDS.has(fieldKey) && skipTimestampFields) continue

      if (upstream.references) {
        const targetModelKey = upstream.references.model
        const targetListKey = registry.get(targetModelKey)
        if (!targetListKey) {
          throw new Error(
            `deriveAuthLists: "${modelKey}.${fieldKey}" references unknown model "${targetModelKey}"`,
          )
        }

        const relationFieldKey = relationshipFieldName(fieldKey)
        if (upstream.references.field === 'id' && relationFieldKey !== fieldKey) {
          const reverseName = reverseRelationName(modelKey)
          if (reverseRelationFields[targetModelKey]?.[reverseName]) {
            throw new Error(
              `deriveAuthLists: "${modelKey}" has more than one reference to "${targetModelKey}" ` +
                `resolving to the same reverse relation name "${reverseName}" — add an override to ` +
                `REVERSE_RELATION_NAME_OVERRIDES in derive-auth-lists.ts`,
            )
          }
          ;(foreignKeyFields[modelKey] ??= {})[relationFieldKey] = withFieldAccess(
            credentialRegistry,
            fieldAccessRegistry,
            modelKey,
            fieldKey,
            upstream,
            buildForeignKeyField(
              fieldKey,
              upstream,
              targetListKey,
              reverseName,
              claimedFieldsByModel[modelKey as BaseModelKey]?.has(relationFieldKey) ?? false,
            ),
          )
          ;(reverseRelationFields[targetModelKey] ??= {})[reverseName] = relationship({
            ref: `${registry.get(modelKey)}.${relationFieldKey}`,
            many: true,
          })
        } else {
          ;(scalarFields[modelKey] ??= {})[fieldKey] = withFieldAccess(
            credentialRegistry,
            fieldAccessRegistry,
            modelKey,
            fieldKey,
            upstream,
            buildScalarField(
              fieldKey,
              upstream,
              claimedFieldsByModel[modelKey as BaseModelKey]?.has(fieldKey) ?? false,
            ),
          )
        }
      } else {
        const scalar = buildScalarField(
          fieldKey,
          upstream,
          claimedFieldsByModel[modelKey as BaseModelKey]?.has(fieldKey) ?? false,
        )
        ;(scalarFields[modelKey] ??= {})[fieldKey] = withFieldAccess(
          credentialRegistry,
          fieldAccessRegistry,
          modelKey,
          fieldKey,
          upstream,
          modelKey === 'user' && fieldKey === 'email' ? withLowercasedEmail(scalar) : scalar,
        )
      }
    }
  }

  function assembleFields(modelKey: string): Record<string, FieldConfig> {
    const fields: Record<string, FieldConfig> = {}
    const remaining = new Map([
      ...Object.entries(scalarFields[modelKey] ?? {}),
      ...Object.entries(foreignKeyFields[modelKey] ?? {}),
    ])

    for (const fieldKey of FIELD_ORDER[modelKey as BaseModelKey] ?? []) {
      const field = remaining.get(fieldKey)
      if (field) {
        fields[fieldKey] = field
        remaining.delete(fieldKey)
      }
    }
    for (const [fieldKey, field] of remaining) {
      fields[fieldKey] = field
    }

    Object.assign(fields, reverseRelationFields[modelKey])
    return fields
  }

  const derivedUserFields = assembleFields('user')
  for (const fieldKey of Object.keys(userConfig.fields ?? {})) {
    const isBaseUserField =
      FIELD_ORDER.user?.includes(fieldKey) === true && derivedUserFields[fieldKey] !== undefined
    if (isBaseUserField || derivedUserFields[fieldKey]?.access !== undefined) {
      throw new Error(
        `deriveAuthLists: extendUserList.fields declares "${fieldKey}", but better-auth already ` +
          `derives a "${fieldKey}" field on the user list, and redeclaring it would discard its ` +
          `column, index, validation and hooks. Remove it from extendUserList, or adjust its ` +
          `access with authPlugin({ fieldAccess: { user: { ${fieldKey}: ... } } }) or add behaviour ` +
          `through the user list's hooks.`,
      )
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- ListConfig must accept any TypeInfo
  const lists: Record<string, ListConfig<any>> = {
    [keys.user]: list({
      fields: { ...derivedUserFields, ...(userConfig.fields || {}) },
      db: listDb(models.user, true),
      access: userConfig.access || accessConfig.user,
      hooks: userConfig.hooks,
    }),
    [keys.session]: list({
      fields: assembleFields('session'),
      db: listDb(models.session, true),
      access: accessConfig.session,
    }),
    [keys.account]: list({
      fields: assembleFields('account'),
      db: listDb(models.account, true),
      access: accessConfig.account,
    }),
    [keys.verification]: list({
      fields: assembleFields('verification'),
      db: listDb(models.verification, true),
      access: accessConfig.verification,
    }),
  }

  if (models.rateLimit && keys.rateLimit) {
    lists[keys.rateLimit] = list({
      fields: assembleFields('rateLimit'),
      db: listDb(models.rateLimit, false),
      access: accessConfig.rateLimit,
    })
  }

  const baseKeysPresent = new Set<string>(['user', 'session', 'account', 'verification'])
  if (models.rateLimit) baseKeysPresent.add('rateLimit')

  for (const modelKey of Object.keys(tables)) {
    if (baseKeysPresent.has(modelKey)) continue

    const listKey = registry.get(modelKey)
    if (!listKey) continue

    const physicalName = tables[modelKey].modelName
    const timestamps = hasSymmetricTimestamps(tables[modelKey].fields)
    const mapNeeded = listKey !== physicalName
    lists[listKey] = list({
      fields: assembleFields(modelKey),
      ...(timestamps || mapNeeded
        ? {
            db: {
              ...(timestamps ? { timestamps: true as const } : {}),
              ...(mapNeeded ? { map: physicalName } : {}),
            },
          }
        : {}),
    })
  }

  return { keys, lists, registry: Object.fromEntries(registry) }
}
