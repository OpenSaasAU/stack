import { describe, expect, it } from 'vitest'
import { config as defineConfig, list } from '@opensaas/stack-core'
import type { AccessControl, FieldAccess, OpenSaasConfig } from '@opensaas/stack-core'
import { executeBeforeGenerateHooks } from '@opensaas/stack-core/config/plugin-engine'
import { text } from '@opensaas/stack-core/fields'
import { authPlugin } from '../src/config/plugin.js'

const ownRow: AccessControl = ({ session, item }) => session?.userId === item?.id

async function generate({
  update = ownRow,
  role,
  sessionFields = ['userId', 'email', 'name', 'role'],
}: {
  update?: AccessControl
  role?: FieldAccess
  sessionFields?: string[]
}): Promise<OpenSaasConfig> {
  return executeBeforeGenerateHooks(
    await defineConfig({
      plugins: [
        authPlugin({
          sessionFields,
          extendUserList: { fields: { role: text({ access: role }) } },
          access: { user: { operation: { query: () => true, update } } },
        }),
      ],
      db: { provider: 'postgresql' },
      lists: {},
    }),
  )
}

describe('a session field users can change on their own row', () => {
  it('is refused at generate, naming the list, the field and the fix', async () => {
    await expect(generate({})).rejects.toThrow(/"User\.role".*access: \{ update/s)
  })

  it('is refused when the update rule returns a filter', async () => {
    const update: AccessControl = ({ session }) => ({ id: { equals: session?.userId } })
    await expect(generate({ update })).rejects.toThrow(/"User\.role"/)
  })

  it('is refused on a User list the application declares', async () => {
    const config = await defineConfig({
      plugins: [authPlugin({ sessionFields: ['userId', 'plan'] })],
      db: { provider: 'postgresql' },
      lists: {
        User: list({ fields: { plan: text() }, access: { operation: { update: ownRow } } }),
      },
    })
    await expect(executeBeforeGenerateHooks(config)).rejects.toThrow(/"User\.plan"/)
  })

  it.each<[string, Parameters<typeof generate>[0]]>([
    ['the field has an update rule', { role: { update: () => true } }],
    ['only hooks write the field', { role: { write: 'hooks' } }],
    ['the session does not carry it', { sessionFields: ['userId', 'email', 'name'] }],
    ['users cannot update their row', { update: ({ session }) => session?.role === 'admin' }],
  ])('is accepted when %s', async (_name, options) => {
    await expect(generate(options)).resolves.toBeDefined()
  })
})
