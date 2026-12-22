import { AdminUI, adminMetadata } from '@opensaas/stack-ui'
import type { ServerActionInput } from '@opensaas/stack-ui/server'
import { getContext, config } from '@/.opensaas/context'
import { demoSession } from '@/lib/demo-session'
import { FieldRegistration } from './FieldRegistration'

async function serverAction(props: ServerActionInput) {
  'use server'
  const session = await demoSession()
  const context = session ? await getContext(session) : await getContext()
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
  const session = await demoSession()
  const adminContext = session ? await getContext(session) : await getContext()
  return (
    <>
      <FieldRegistration />
      <AdminUI
        context={adminContext}
        config={await config}
        params={resolvedParams.admin}
        searchParams={resolvedSearchParams}
        basePath="/admin"
        serverAction={serverAction}
      />
    </>
  )
}
