import type { Context } from './.opensaas/types'

type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false
type Expect<T extends true> = T

export async function includedToManyIsARequiredArray(context: Context) {
  const user = await context.db.User.include('posts').first()
  if (user === null) return
  type Posts = typeof user.posts
  type _required = Expect<Equal<undefined extends Posts ? true : false, false>>
  type _array = Expect<Equal<Posts extends unknown[] ? true : false, true>>
  const titles: string[] = user.posts.map((post) => post.title)
  return titles
}

export async function unincludedToManyStaysOptional(context: Context) {
  const user = await context.db.User.first()
  if (user === null) return
  type _optional = Expect<Equal<undefined extends typeof user.posts ? true : false, true>>
}
