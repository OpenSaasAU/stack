import { AdminUI, adminMetadata } from '@opensaas/stack-ui'
import type { ServerActionInput } from '@opensaas/stack-ui/server'
import { config } from '@/.opensaas/context'
import { getSession } from '@/lib/auth'
import { getServerContext } from '@/lib/server'
import { signOutAction } from '@/lib/actions/auth'
import { redirect } from 'next/navigation'

async function serverAction(props: ServerActionInput) {
  'use server'
  const context = await getServerContext()
  return await context.serverAction(props)
}

interface AdminPageProps {
  params: Promise<{ admin?: string[] }>
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}

export async function generateMetadata({ params }: AdminPageProps) {
  const { admin } = await params
  return adminMetadata({ config: await config, params: admin })
}

export default async function AdminPage({ params, searchParams }: AdminPageProps) {
  const resolvedParams = await params
  const resolvedSearchParams = await searchParams
  const session = await getSession()
  if (!session) redirect('/sign-in')
  return (
    <AdminUI
      context={await getServerContext()}
      config={await config}
      params={resolvedParams.admin}
      searchParams={resolvedSearchParams}
      basePath="/admin"
      serverAction={serverAction}
      onSignOut={signOutAction}
    />
  )
}
