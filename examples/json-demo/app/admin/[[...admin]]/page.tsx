import { AdminUI, adminMetadata } from '@opensaas/stack-ui'
import { getContext, config } from '@/.opensaas/context'
import type { ServerActionInput } from '@opensaas/stack-ui/server'
import { FieldRegistration } from './FieldRegistration'

async function serverAction(props: ServerActionInput) {
  'use server'
  const context = await getContext()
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
  return (
    <>
      <FieldRegistration />
      <AdminUI
        context={await getContext()}
        params={resolvedParams.admin}
        searchParams={resolvedSearchParams}
        config={await config}
        basePath="/admin"
        serverAction={serverAction}
      />
    </>
  )
}
