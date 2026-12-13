import { Badge } from '@opensaas/stack-ui/primitives'

export function PostStatusBadge({ status }: { status: string | null }) {
  return <Badge variant={status === 'published' ? 'success' : 'warning'}>{status ?? 'draft'}</Badge>
}
