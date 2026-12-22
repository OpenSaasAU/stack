import { AdminUI, adminMetadata } from '@opensaas/stack-ui'
import { FieldRegistration } from './FieldRegistration'
import type { ServerActionInput } from '@opensaas/stack-ui/server'
import { getContext, config } from '@/.opensaas/context'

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
        config={await config}
        params={resolvedParams.admin}
        searchParams={resolvedSearchParams}
        basePath="/admin"
        serverAction={serverAction}
      />
    </>
  )
}
