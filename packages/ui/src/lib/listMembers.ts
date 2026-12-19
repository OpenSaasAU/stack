import type { OpenSaasConfig } from '@opensaas/stack-core'
import { resolveListMembers, type ListMembers } from '@opensaas/stack-core/internal'

export function listMembersOf(config: OpenSaasConfig, listKey: string): ListMembers | undefined {
  try {
    return resolveListMembers(config, listKey)
  } catch {
    return undefined
  }
}

export function isSingletonList(config: OpenSaasConfig, listKey: string): boolean {
  if (!Object.hasOwn(config.lists, listKey)) return false
  return listMembersOf(config, listKey)?.singleton ?? config.lists[listKey].isSingleton === true
}

export function foreignKeyNamesOf(
  config: OpenSaasConfig,
  listKey: string,
  fieldKey: string,
): readonly string[] | undefined {
  const members = listMembersOf(config, listKey)
  if (members === undefined) return undefined
  return [...members.members.values()]
    .filter((member) => member.kind === 'foreignKey' && member.field === fieldKey)
    .map((member) => member.name)
}
