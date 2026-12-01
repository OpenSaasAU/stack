import Link from 'next/link'
import { Button, Card, CardContent, CardHeader, CardTitle } from '@opensaas/stack-ui/primitives'
import { ListTable, SearchBar } from '@opensaas/stack-ui/standalone'
import { getContext } from '@/.opensaas/context'
import { demoSession } from '../../lib/demo-session'
import { CreatePostDialog } from '../../components/CreatePostDialog'
import { serializeFieldConfigs } from '@opensaas/stack-ui/server'

export default async function PostsPage(props: { searchParams: Promise<{ search?: string }> }) {
  const searchParams = await props.searchParams
  const search = searchParams.search || ''
  const session = await demoSession()
  const context = await getContext(session)

  const listing = context.db.Post.orderBy({ createdAt: 'desc' }).include('author', (author) =>
    author.select('name'),
  )
  const posts = await (
    search
      ? listing.where({ OR: [{ title: { contains: search } }, { content: { contains: search } }] })
      : listing
  ).all()

  const postsWithAuthorName = posts.map((post) => ({
    ...post,
    authorName: post.author?.name ?? 'Unknown',
  }))

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card">
        <div className="container mx-auto px-6 py-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h1 className="text-2xl font-bold">Composable Dashboard</h1>
            <nav className="flex flex-wrap gap-2">
              <Link href="/">
                <Button variant="ghost">Dashboard</Button>
              </Link>
              <Link href="/posts">
                <Button variant="ghost">Posts</Button>
              </Link>
              <Link href="/users">
                <Button variant="ghost">Users</Button>
              </Link>
            </nav>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-6 py-8">
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-3xl font-bold">Posts</h2>
          <CreatePostDialog
            fields={await serializeFieldConfigs(context, 'Post', 'create')}
            seeded={session !== undefined}
          />
        </div>

        <div className="mb-6">
          <SearchBar
            defaultValue={search}
            placeholder="Search posts by title or content..."
            classNames={{ input: 'h-11' }}
          />
        </div>

        <Card>
          <CardHeader>
            <CardTitle>All Posts ({posts.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <ListTable
              items={postsWithAuthorName}
              fieldTypes={{
                title: 'text',
                authorName: 'text',
                status: 'select',
                createdAt: 'timestamp',
              }}
              columns={['title', 'authorName', 'status', 'createdAt']}
              sortable
              classNames={{
                frame: 'shadow-sm',
                headerCell: 'uppercase text-xs tracking-wide',
                row: 'hover:bg-accent/40',
              }}
              emptyMessage={
                search
                  ? `No posts found matching "${search}"`
                  : 'No posts yet. Create one to get started!'
              }
            />
          </CardContent>
        </Card>
      </main>
    </div>
  )
}
