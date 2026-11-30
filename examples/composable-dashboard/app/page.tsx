import Link from 'next/link'
import { Card, CardContent, CardHeader, CardTitle } from '@opensaas/stack-ui/primitives'
import { Button } from '@opensaas/stack-ui/primitives'
import { getContext } from '@/.opensaas/context'
import { demoSession } from '../lib/demo-session'
import { CreatePostDialog } from '../components/CreatePostDialog'
import { serializeFieldConfigs } from '@opensaas/stack-ui/server'
import { PostStatusBadge } from '../components/PostStatusBadge'
import { connection } from 'next/server'

export default async function HomePage() {
  await connection()
  // Use context for access-controlled queries
  const session = await demoSession()
  const context = await getContext(session)

  // Each count is an aggregate over the rows this session may see
  const [posts, published, drafts, users] = await Promise.all([
    context.db.Post.aggregate((aggregate) => ({ total: aggregate.count() })),
    context.db.Post.where({ status: { equals: 'published' } }).aggregate((aggregate) => ({
      total: aggregate.count(),
    })),
    context.db.Post.where({ status: { equals: 'draft' } }).aggregate((aggregate) => ({
      total: aggregate.count(),
    })),
    context.db.User.aggregate((aggregate) => ({ total: aggregate.count() })),
  ])
  const totalPosts = posts.total
  const publishedPosts = published.total
  const draftPosts = drafts.total
  const totalUsers = users.total

  // Get recent posts using context (access control applied)
  const recentPosts = await context.db.Post.orderBy({ createdAt: 'desc' })
    .limit(5)
    .include('author', (author) => author.select('name'))
    .all()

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
        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Total Posts
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold">{totalPosts}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Published</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold text-success">{publishedPosts}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Drafts</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold text-warning">{draftPosts}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Users</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold">{totalUsers}</p>
            </CardContent>
          </Card>
        </div>

        {/* Quick Actions & Recent Posts */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Quick Actions */}
          <Card>
            <CardHeader>
              <CardTitle>Quick Actions</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <CreatePostDialog
                fields={await serializeFieldConfigs(context, 'Post', 'create')}
                seeded={session !== undefined}
              />
              <Link href="/posts" className="block">
                <Button variant="outline" className="w-full">
                  View All Posts
                </Button>
              </Link>
              <Link href="/users" className="block">
                <Button variant="outline" className="w-full">
                  Manage Users
                </Button>
              </Link>
            </CardContent>
          </Card>

          {/* Recent Posts */}
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Recent Posts</CardTitle>
            </CardHeader>
            <CardContent>
              {recentPosts.length === 0 ? (
                <p className="text-muted-foreground text-center py-8">
                  No posts yet. Create one to get started!
                </p>
              ) : (
                <div className="space-y-4">
                  {recentPosts.map((post) => (
                    <Link
                      key={post.id}
                      href={`/posts/${post.id}`}
                      className="block border border-border rounded-lg p-4 hover:bg-accent transition-colors"
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <h3 className="font-semibold">{post.title}</h3>
                          <p className="text-sm text-muted-foreground mt-1">
                            by {post.author?.name || 'Unknown'} •{' '}
                            {new Date(post.createdAt).toLocaleDateString()}
                          </p>
                        </div>
                        <PostStatusBadge status={post.status} />
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  )
}
