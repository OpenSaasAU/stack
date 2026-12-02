import { getContext } from '@/.opensaas/context'

export async function demoSession(): Promise<{ userId: string } | undefined> {
  const anonymous = await getContext()
  const first = await anonymous.db.User.orderBy({ id: 'asc' }).select('id').first()
  return first === null ? undefined : { userId: first.id }
}
