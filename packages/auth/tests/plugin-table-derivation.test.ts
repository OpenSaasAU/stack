import { describe, it, expect, vi } from 'vitest'
import { mcp } from '@better-auth/mcp'
import type { BetterAuthPlugin } from 'better-auth'
import {
  deriveAuthLists as deriveAuthListsImpl,
  type DerivedAuthLists,
} from '../src/config/derive-auth-lists.js'
import type { NormalizedAuthModels } from '../src/config/types.js'
import type { AnyLists } from './helpers/field-types.js'

type TestDerivedAuthLists = Omit<DerivedAuthLists, 'lists'> & { lists: AnyLists }

function deriveAuthLists(...args: Parameters<typeof deriveAuthListsImpl>): TestDerivedAuthLists {
  return deriveAuthListsImpl(...args) as unknown as TestDerivedAuthLists
}

const defaultModels: NormalizedAuthModels = {
  user: { modelName: 'User', fields: {} },
  session: { modelName: 'Session', fields: {} },
  account: { modelName: 'Account', fields: {} },
  verification: { modelName: 'Verification', fields: {} },
}

describe('deriveAuthLists — better-auth plugin tables (issue #992)', () => {
  it('derives every MCP OAuth table under a PascalCase key, mapped back to its camelCase physical table', () => {
    const { lists } = deriveAuthLists(defaultModels, {}, {}, [
      mcp({ loginPage: '/sign-in', consentPage: '/consent', resource: 'https://example.com/mcp' }),
    ])

    expect(Object.keys(lists).sort()).toEqual([
      'Account',
      'OauthAccessToken',
      'OauthClient',
      'OauthClientAssertion',
      'OauthClientResource',
      'OauthConsent',
      'OauthRefreshToken',
      'OauthResource',
      'Session',
      'User',
      'Verification',
    ])
    expect(lists.OauthClient.db?.map).toBe('oauthClient')
    expect(lists.OauthAccessToken.db?.map).toBe('oauthAccessToken')
    expect(lists.OauthConsent.db?.map).toBe('oauthConsent')
  })

  it('generates a real relationship (not a bare column) for a PK-targeting reference (userId -> user.id)', () => {
    const { lists } = deriveAuthLists(defaultModels, {}, {}, [
      mcp({ loginPage: '/sign-in', consentPage: '/consent', resource: 'https://example.com/mcp' }),
    ])
    const userField = lists.OauthClient.fields.user

    expect(userField.type).toBe('relationship')
    expect(userField.ref).toBe('User.oauthClients')
    expect(userField.db?.foreignKey).toEqual({ map: 'userId' })
    expect(userField.db?.isNullable).toBe(true)
  })

  it('carries the referential action from `onDelete: cascade` through to the generated relation', () => {
    const { lists } = deriveAuthLists(defaultModels, {}, {}, [
      mcp({ loginPage: '/sign-in', consentPage: '/consent', resource: 'https://example.com/mcp' }),
    ])
    expect(lists.OauthClient.fields.user.db?.onDelete).toBe('cascade')
  })

  it('maps every declared referential action, not just cascade', () => {
    const plugin = {
      id: 'test-referential-actions',
      schema: {
        widget: {
          modelName: 'widget',
          fields: {
            ownerId: {
              type: 'string',
              required: true,
              references: { model: 'user', field: 'id', onDelete: 'restrict' as const },
            },
          },
        },
      },
    } as unknown as BetterAuthPlugin
    const { lists } = deriveAuthLists(defaultModels, {}, {}, [plugin])
    expect(lists.Widget.fields.owner.db?.onDelete).toBe('restrict')
  })

  it('leaves a non-PK-targeting reference as a plain scalar column (clientId -> oauthClient.clientId)', () => {
    const { lists } = deriveAuthLists(defaultModels, {}, {}, [
      mcp({ loginPage: '/sign-in', consentPage: '/consent', resource: 'https://example.com/mcp' }),
    ])
    const clientId = lists.OauthAccessToken.fields.clientId

    expect(clientId.type).toBe('text')
    expect(clientId).not.toHaveProperty('ref')
    expect(clientId.isIndexed).toBe(true)
    expect(clientId.validation?.isRequired).toBe(true)
  })

  it('adds a reverse relation on the target base list for every plugin-table reference to it, with no name collisions', () => {
    const { lists } = deriveAuthLists(defaultModels, {}, {}, [
      mcp({ loginPage: '/sign-in', consentPage: '/consent', resource: 'https://example.com/mcp' }),
    ])

    expect(lists.User.fields.oauthClients).toMatchObject({
      type: 'relationship',
      ref: 'OauthClient.user',
      many: true,
    })
    expect(lists.User.fields.oauthAccessTokens).toMatchObject({
      type: 'relationship',
      ref: 'OauthAccessToken.user',
      many: true,
    })
    expect(lists.User.fields.oauthConsents).toMatchObject({
      type: 'relationship',
      ref: 'OauthConsent.user',
      many: true,
    })
  })

  it('honours fieldName column maps and index: true on plugin scalar fields', () => {
    const plugin = {
      id: 'test-column-map',
      schema: {
        widget: {
          modelName: 'widget',
          fields: {
            label: { type: 'string', fieldName: 'display_label', index: true },
          },
        },
      },
    } as unknown as BetterAuthPlugin
    const { lists } = deriveAuthLists(defaultModels, {}, {}, [plugin])
    const label = lists.Widget.fields.label

    expect(label.db?.map).toBe('display_label')
    expect(label.isIndexed).toBe(true)
  })

  it('ships plugin-table lists closed — no access control', () => {
    const { lists } = deriveAuthLists(defaultModels, {}, {}, [
      mcp({ loginPage: '/sign-in', consentPage: '/consent', resource: 'https://example.com/mcp' }),
    ])

    expect(lists.OauthClient.access).toBeUndefined()
    expect(lists.OauthAccessToken.access).toBeUndefined()
    expect(lists.OauthConsent.access).toBeUndefined()
  })

  it.each(['createdAt', 'updatedAt'])(
    'derives a lone %s as a required column, without turning on timestamps',
    (fieldKey) => {
      const plugin = {
        id: 'test-lone-timestamp',
        schema: { widget: { fields: { [fieldKey]: { type: 'date', required: true } } } },
      } satisfies BetterAuthPlugin

      const { Widget } = deriveAuthLists(defaultModels, {}, {}, [plugin]).lists

      expect(Widget.db?.timestamps).toBeUndefined()
      expect(Widget.fields[fieldKey]).toMatchObject({
        type: 'timestamp',
        db: { isNullable: false },
      })
    },
  )

  it('turns on timestamps for a plugin table that declares both columns', () => {
    const plugin = {
      id: 'test-both-timestamps',
      schema: { widget: { fields: { createdAt: { type: 'date' }, updatedAt: { type: 'date' } } } },
    } satisfies BetterAuthPlugin

    const { Widget } = deriveAuthLists(defaultModels, {}, {}, [plugin]).lists

    expect(Widget.db?.timestamps).toBe(true)
    expect(Object.keys(Widget.fields)).toEqual([])
  })

  it('sets no db.map when a plugin already declares a PascalCase modelName', () => {
    const plugin = {
      id: 'test-passkey',
      schema: { passkey: { modelName: 'Passkey', fields: { publicKey: { type: 'string' } } } },
    } as unknown as BetterAuthPlugin
    const { lists } = deriveAuthLists(defaultModels, {}, {}, [plugin])

    expect(lists).toHaveProperty('Passkey')
    expect(lists.Passkey.db?.map).toBeUndefined()
  })

  it('PascalCases a snake_case schema key with no modelName override', () => {
    const plugin = {
      id: 'test-snake-case',
      schema: { oauth_widget: { fields: { data: { type: 'string' } } } },
    } as unknown as BetterAuthPlugin
    const { lists } = deriveAuthLists(defaultModels, {}, {}, [plugin])

    expect(lists).toHaveProperty('OauthWidget')
    expect(lists.OauthWidget.db?.map).toBe('oauth_widget')
  })

  it('throws a clear error when a plugin table references a model outside the registry', () => {
    const plugin = {
      id: 'test-bad-reference',
      schema: {
        widget: {
          modelName: 'widget',
          fields: {
            ownerId: {
              type: 'string',
              references: { model: 'nonexistentModel', field: 'id' },
            },
          },
        },
      },
    } as unknown as BetterAuthPlugin

    expect(() => deriveAuthLists(defaultModels, {}, {}, [plugin])).toThrow(
      /widget\.ownerId.*references unknown model "nonexistentModel"/,
    )
  })

  it('throws a clear error instead of silently colliding when two id-references on the same table target the same model', () => {
    const plugin = {
      id: 'test-reverse-collision',
      schema: {
        widget: {
          modelName: 'widget',
          fields: {
            ownerId: { type: 'string', references: { model: 'user', field: 'id' } },
            reviewerId: { type: 'string', references: { model: 'user', field: 'id' } },
          },
        },
      },
    } as unknown as BetterAuthPlugin

    expect(() => deriveAuthLists(defaultModels, {}, {}, [plugin])).toThrow(
      /"widget" has more than one reference to "user".*"widgets"/,
    )
  })

  it.each(['json', 'string[]', 'number[]'])(
    'maps the better-auth %s field type to a text() column without warning',
    (type) => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      try {
        const plugin = {
          id: 'test-serialised-type',
          schema: {
            widget: { modelName: 'widget', fields: { metadata: { type, required: true } } },
          },
        } as unknown as BetterAuthPlugin

        const { lists } = deriveAuthLists(defaultModels, {}, {}, [plugin])

        expect(lists.Widget.fields.metadata.type).toBe('text')
        expect(lists.Widget.fields.metadata.validation?.isRequired).toBe(true)
        expect(warn).not.toHaveBeenCalled()
      } finally {
        warn.mockRestore()
      }
    },
  )

  it('falls back to a text() column with a warning for a better-auth field type this derivation does not model', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const plugin = {
        id: 'test-unsupported-type',
        schema: {
          widget: { modelName: 'widget', fields: { metadata: { type: 'mystery' } } },
        },
      } as unknown as BetterAuthPlugin

      const { lists } = deriveAuthLists(defaultModels, {}, {}, [plugin])

      expect(lists.Widget.fields.metadata.type).toBe('text')
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('Unknown better-auth field type "mystery"'),
      )
    } finally {
      warn.mockRestore()
    }
  })

  it('merges a plugin schema extension of a base model directly into that base list, without a separate table', () => {
    const anonymousPlugin = {
      id: 'anonymous',
      schema: { user: { fields: { isAnonymous: { type: 'boolean', required: false } } } },
    } as unknown as BetterAuthPlugin
    const { lists } = deriveAuthLists(defaultModels, {}, {}, [anonymousPlugin])

    expect(Object.keys(lists).sort()).toEqual(['Account', 'Session', 'User', 'Verification'])
    expect(lists.User.fields).toHaveProperty('isAnonymous')
  })

  it('resolves a plugin table reference to a base model through a modelName remap (e.g. AuthUser)', () => {
    const remappedModels: NormalizedAuthModels = {
      user: { modelName: 'AuthUser', fields: {} },
      session: { modelName: 'AuthSession', fields: {} },
      account: { modelName: 'AuthAccount', fields: {} },
      verification: { modelName: 'AuthVerification', fields: {} },
    }
    const { lists } = deriveAuthLists(remappedModels, {}, {}, [
      mcp({ loginPage: '/sign-in', consentPage: '/consent', resource: 'https://example.com/mcp' }),
    ])

    expect(lists.OauthClient.fields.user.ref).toBe('AuthUser.oauthClients')
    expect(lists.AuthUser.fields.oauthClients).toBeDefined()
  })
})
