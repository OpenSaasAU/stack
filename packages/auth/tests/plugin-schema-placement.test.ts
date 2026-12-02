import { describe, it, expect } from 'vitest'
import { config, list } from '@opensaas/stack-core'
import { text } from '@opensaas/stack-core/fields'
import type { OpenSaasConfig } from '@opensaas/stack-core'
import type { Plugin } from '@opensaas/stack-core/extend'
import { authPlugin } from '../src/config/plugin.js'

async function generationConfig(userConfig: OpenSaasConfig): Promise<OpenSaasConfig> {
  const resolved = await config(userConfig)
  let current = resolved
  const plugins: Plugin[] = resolved.plugins ?? []
  for (const plugin of plugins) {
    if (plugin.beforeGenerate) {
      current = await plugin.beforeGenerate(current)
    }
  }
  return current
}

describe('authPlugin - schema placement (greenfield default)', () => {
  it('places Auth lists in no schema and leaves the datasource untouched when no schema option is set', async () => {
    const result = await generationConfig({
      db: { provider: 'postgresql' },
      plugins: [authPlugin({})],
      lists: {},
    })

    expect(result.lists.User.db).toEqual({ timestamps: true, idField: 'uuid7' })
    expect(result.lists.User.db?.schema).toBeUndefined()
    expect(result.lists.User.db?.map).toBeUndefined()
    expect(result.lists.Session.db?.schema).toBeUndefined()
    expect(result.lists.Account.db?.schema).toBeUndefined()
    expect(result.lists.Verification.db?.schema).toBeUndefined()

    expect(result.db.schemas).toBeUndefined()
  })
})

describe('authPlugin - schema placement (adopt existing auth-schema install)', () => {
  it('places all Auth lists in the configured schema with @@schema + @@map and wires the datasource', async () => {
    const result = await generationConfig({
      db: { provider: 'postgresql' },
      plugins: [
        authPlugin({
          schema: 'auth',
          user: { modelName: 'AuthUser' },
          session: { modelName: 'AuthSession' },
          account: { modelName: 'AuthAccount' },
          verification: { modelName: 'AuthVerification' },
        }),
      ],
      lists: {
        User: list({
          fields: { subjectId: text({ validation: { isRequired: true } }) },
        }),
      },
    })

    expect(result.lists.AuthUser.db).toEqual({
      timestamps: true,
      map: 'AuthUser',
      schema: 'auth',
      idField: 'uuid7',
    })
    expect(result.lists.AuthSession.db).toEqual({
      timestamps: true,
      map: 'AuthSession',
      schema: 'auth',
      idField: 'uuid7',
    })
    expect(result.lists.AuthAccount.db).toEqual({
      timestamps: true,
      map: 'AuthAccount',
      schema: 'auth',
      idField: 'uuid7',
    })
    expect(result.lists.AuthVerification.db).toEqual({
      timestamps: true,
      map: 'AuthVerification',
      schema: 'auth',
      idField: 'uuid7',
    })

    expect(result.lists.User.fields).toHaveProperty('subjectId')
    expect(result.lists.User.fields).not.toHaveProperty('email')
    expect(result.lists.User.db?.schema).toBe('public')

    expect(result.db.schemas).toEqual(['public', 'auth'])
  })

  it('honours a per-list schema override on a single Auth list', async () => {
    const result = await generationConfig({
      db: { provider: 'postgresql' },
      plugins: [
        authPlugin({
          schema: 'auth',
          user: { modelName: 'AuthUser' },
          session: { modelName: 'AuthSession' },
          account: { modelName: 'AuthAccount' },
          verification: { modelName: 'AuthVerification', schema: 'auth_internal' },
        }),
      ],
      lists: {},
    })

    expect(result.lists.AuthUser.db?.schema).toBe('auth')
    expect(result.lists.AuthVerification.db?.schema).toBe('auth_internal')

    expect(result.db.schemas).toContain('public')
    expect(result.db.schemas).toContain('auth')
    expect(result.db.schemas).toContain('auth_internal')
  })
})

describe('authPlugin - RateLimit list schema placement', () => {
  it('places the RateLimit list in the configured schema and wires the datasource', async () => {
    const result = await generationConfig({
      db: { provider: 'postgresql' },
      plugins: [
        authPlugin({
          schema: 'auth',
          rateLimit: { enabled: true, storage: 'database', modelName: 'AuthRateLimit' },
        }),
      ],
      lists: {},
    })

    expect(result.lists.AuthRateLimit.db).toEqual({
      map: 'AuthRateLimit',
      schema: 'auth',
      idField: 'uuid7',
    })
    expect(result.db.schemas).toContain('auth')
  })

  it('honours a per-model schema override independent of the plugin-level schema', async () => {
    const result = await generationConfig({
      db: { provider: 'postgresql' },
      plugins: [
        authPlugin({
          schema: 'auth',
          rateLimit: {
            enabled: true,
            storage: 'database',
            modelName: 'AuthRateLimit',
            schema: 'auth_internal',
          },
        }),
      ],
      lists: {},
    })

    expect(result.lists.AuthRateLimit.db?.schema).toBe('auth_internal')
    expect(result.db.schemas).toContain('auth_internal')
  })
})
