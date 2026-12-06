'use client'

import { useRouter } from 'next/navigation'
import { ListTable } from '@opensaas/stack-ui/standalone'

interface PostRow {
  id: string
  title: string
  authorName: string
  status: string
  createdAt: string
}

export function PostsTable({ items, emptyMessage }: { items: PostRow[]; emptyMessage: string }) {
  const router = useRouter()
  return (
    <ListTable
      items={items}
      fieldTypes={{
        title: 'text',
        authorName: 'text',
        status: 'select',
        createdAt: 'timestamp',
      }}
      columns={['title', 'authorName', 'status', 'createdAt']}
      sortable
      onRowClick={(item) => router.push(`/posts/${String(item.id)}`)}
      classNames={{
        frame: 'shadow-sm',
        headerCell: 'uppercase text-xs tracking-wide',
        row: 'hover:bg-accent/40 cursor-pointer',
      }}
      emptyMessage={emptyMessage}
    />
  )
}
