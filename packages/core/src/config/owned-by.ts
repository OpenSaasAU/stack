import type { AccessControl, FieldAccess, PrismaFilter, Session } from '../access/types.js'
import type { ListConfig, TypeInfo } from './types.js'

function sessionUserId(session: Session | null): string | number | undefined {
  const userId = session?.userId
  return typeof userId === 'string' || typeof userId === 'number' ? userId : undefined
}

function connectedId(value: unknown): unknown {
  if (typeof value !== 'object' || value === null || !('connect' in value)) return value
  const target = value.connect
  return typeof target === 'object' && target !== null && 'id' in target ? target.id : value
}

function namesNobodyElse(value: unknown, session: Session | null): boolean {
  if (value === undefined || value === null) return true
  const userId = sessionUserId(session)
  const id = connectedId(value)
  if (userId === undefined || (typeof id !== 'string' && typeof id !== 'number')) return false
  return String(id) === String(userId)
}

function guardedAccess(fieldKey: string, access: FieldAccess | undefined): FieldAccess {
  if (access?.write === 'hooks') return access
  const ownerOnly = ({
    session,
    inputData,
  }: {
    session: Session | null
    inputData: Record<string, unknown>
  }) =>
    namesNobodyElse(inputData[fieldKey], session) &&
    namesNobodyElse(inputData[`${fieldKey}Id`], session)

  return { ...access, create: access?.create ?? ownerOnly, update: access?.update ?? ownerOnly }
}

function assertOwnerField(
  fieldKey: string,
  field: { type: string; many?: boolean } | undefined,
): void {
  if (field === undefined) {
    throw new Error(`ownedBy names "${fieldKey}", which is not a field of this list.`)
  }
  if (field.type !== 'relationship' || field.many === true) {
    throw new Error(
      `ownedBy names "${fieldKey}", which is not a to-one relationship. ` +
        `Name the relationship field that points at the user, such as ` +
        `author: relationship({ ref: 'User.posts' }).`,
    )
  }
}

/**
 * The access rule `ownedBy` uses: the rows whose `field` is the signed-in user,
 * and none when nobody is signed in. Use it to build a wider rule.
 *
 * @example An admin can change every post, everyone else their own
 * ```typescript
 * update: (args) => isAdmin(args) || ownRows('author')(args)
 * ```
 */
export function ownRows<TItem = Record<string, unknown>>(fieldKey: string): AccessControl<TItem> {
  return ({ session }) => {
    const userId = sessionUserId(session)
    if (userId === undefined) return false
    const filter: PrismaFilter<TItem> = {}
    return Object.assign(filter, { [`${fieldKey}Id`]: { equals: userId } })
  }
}

export function applyOwnedBy<TTypeInfo extends TypeInfo>(
  config: ListConfig<TTypeInfo>,
): ListConfig<TTypeInfo> {
  const fieldKey = config.ownedBy
  if (fieldKey === undefined) return config

  const field = config.fields[fieldKey]
  assertOwnerField(fieldKey, field)
  const operation = config.access?.operation
  const owned = ownRows<TTypeInfo['item']>(fieldKey)
  const resolveInput = config.hooks?.resolveInput

  return {
    ...config,
    fields: {
      ...config.fields,
      [fieldKey]: { ...field, access: guardedAccess(fieldKey, field?.access) },
    },
    access: {
      operation: {
        query: operation?.query ?? owned,
        create: operation?.create ?? (({ session }) => sessionUserId(session) !== undefined),
        update: operation?.update ?? owned,
        delete: operation?.delete ?? owned,
      },
    },
    hooks: {
      ...config.hooks,
      resolveInput: async (args) => {
        if (args.operation === 'create') {
          const userId = sessionUserId(args.context.session)
          const {
            [fieldKey]: owner,
            [`${fieldKey}Id`]: ownerId,
            ...rest
          }: Record<string, unknown> = args.resolvedData
          if (userId !== undefined && (owner ?? ownerId ?? null) === null) {
            const resolvedData = { ...rest, [fieldKey]: { connect: { id: userId } } }
            return resolveInput ? resolveInput({ ...args, resolvedData }) : resolvedData
          }
        }
        return resolveInput ? resolveInput(args) : args.resolvedData
      },
    },
  }
}
