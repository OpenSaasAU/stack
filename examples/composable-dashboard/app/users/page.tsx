import Link from 'next/link'
import { Button, Card, CardContent, CardHeader, CardTitle } from '@opensaas/stack-ui/primitives'
import { ListTable } from '@opensaas/stack-ui/standalone'
import { getContext } from '@/.opensaas/context'
import { demoSession } from '../../lib/demo-session'
import { connection } from 'next/server'

export default async function UsersPage() {
  await connection()
  const context = await getContext(await demoSession())

  // `.select()` because the table shows four columns and an unprojected row
  // carries `password`, which reads as a `HashedPassword` and is not something
  // a Client Component may be handed; the relation is reduced to its count
  // rather than fetched and measured here.
  const users = await context.db.User.orderBy({ createdAt: 'desc' })
    .select('id', 'name', 'email', 'createdAt')
    .include('posts', (posts) => posts.count())
    .all()

  const usersWithPostCount = users.map((user) => ({
    ...user,
    postCount: user.posts,
  }))

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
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

      {/* Main Content */}
      <main className="container mx-auto px-6 py-8">
        <div className="mb-6">
          <h2 className="text-3xl font-bold">Users</h2>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>All Users ({users.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <ListTable
              items={usersWithPostCount}
              fieldTypes={{
                name: 'text',
                email: 'text',
                postCount: 'integer',
                createdAt: 'timestamp',
              }}
              columns={['name', 'email', 'postCount', 'createdAt']}
              sortable
              emptyMessage="No users yet."
            />
          </CardContent>
        </Card>
      </main>
    </div>
  )
}
