import { AdminUI, adminMetadata } from '@opensaas/stack-ui'
import { FieldRegistration } from './FieldRegistration'
import { getContext } from '@/.opensaas/context'
import config from '@/opensaas.config'
import type { ServerActionInput } from '@opensaas/stack-ui/server'

interface AdminPageProps {
  params: Promise<{ admin?: string[] }>
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}

async function serverAction(props: ServerActionInput) {
  'use server'
  const context = await getContext()
  return await context.serverAction(props)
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
