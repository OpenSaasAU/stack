'use server'

import { getContext } from '@/.opensaas/context'
import { demoSession } from '@/lib/demo-session'
import { revalidatePath } from 'next/cache'
import type { PostCreateInput, PostUpdateInput } from '../../.opensaas/types'

async function sessionContext() {
  const session = await demoSession()
  return session ? getContext(session) : getContext()
}

export async function createPost(data: Omit<PostCreateInput, 'author'>) {
  const session = await demoSession()
  if (!session?.userId) return { success: false, error: 'Failed to create post - access denied' }
  const context = await getContext(session)

  const post = await context.db.Post.create({
    data: {
      ...data,
      author: { connect: { id: session.userId } },
    },
  })

  if (!post) {
    return { success: false, error: 'Failed to create post - access denied' }
  }

  revalidatePath('/blog')
  return { success: true, post }
}

export async function updatePost(postId: string, data: PostUpdateInput) {
  const context = await sessionContext()

  const post = await context.db.Post.update({
    where: { id: postId },
    data,
  })

  if (!post) {
    return { success: false, error: 'Post not found or access denied' }
  }

  revalidatePath('/blog')
  return { success: true, post }
}

export async function publishPost(postId: string) {
  const context = await sessionContext()

  const post = await context.db.Post.update({
    where: { id: postId },
    data: {
      status: 'published',
      publishedAt: new Date().toISOString(),
    },
  })

  if (!post) {
    return { success: false, error: 'Post not found or access denied' }
  }

  revalidatePath('/blog')
  return { success: true, post }
}

export async function deletePost(postId: string) {
  const context = await sessionContext()

  const post = await context.db.Post.delete({
    where: { id: postId },
  })

  if (!post) {
    return { success: false, error: 'Post not found or access denied' }
  }

  revalidatePath('/blog')
  return { success: true }
}

export async function getPublishedPosts() {
  const context = await getContext()

  return context.db.Post.where({ status: { equals: 'published' } }).all()
}

export async function getPost(postId: string) {
  const context = await sessionContext()

  return context.db.Post.where({ id: { equals: postId } }).first()
}

export async function getUserPosts() {
  const session = await demoSession()
  if (!session?.userId) return []
  const context = await getContext(session)

  return context.db.Post.where({ authorId: { equals: session.userId } }).all()
}
