import Link from 'next/link.js'
import { ArrowRight, LayoutDashboard, Package, Plus, Settings, Table2, Zap } from 'lucide-react'
import { formatListName, formatListPlural } from '../lib/utils.js'
import {
  type AnyStackContext,
  engineContextOf,
  getUrlKey,
  OpenSaasConfig,
} from '@opensaas/stack-core'
import { Card, CardContent, CardHeader, CardTitle } from '../primitives/card.js'
import { PageHeader } from './PageHeader.js'
import { EmptyState } from './EmptyState.js'
import { resolveListUi } from '../lib/resolveListUi.js'
import { operationAvailable } from '../lib/operationAvailable.js'

export interface DashboardProps {
  context: AnyStackContext
  config: OpenSaasConfig
  basePath?: string
}

export async function Dashboard({ context, config, basePath = '/admin' }: DashboardProps) {
  const engine = engineContextOf(context)
  const { db } = engine
  const configuredLists = Object.keys(config.lists || {})
  const lists = (
    await Promise.all(
      configuredLists.map(async (listKey) => ({
        listKey,
        visible: await operationAvailable(context, listKey, 'query'),
      })),
    )
  )
    .filter(({ visible }) => visible)
    .map(({ listKey }) => listKey)

  // Split lists into standard lists (shown in the counted grid) and singletons
  // (shown in their own "Settings" section). A singleton's count is always 0/1,
  // so the "N items" label is misleading — show a "Configure" affordance instead.
  const standardLists = lists.filter((listKey) => !config.lists[listKey]?.isSingleton)
  const singletonLists = lists.filter((listKey) => config.lists[listKey]?.isSingleton)

  const creatableLists = (
    await Promise.all(
      standardLists.map(async (listKey) => ({
        listKey,
        creatable:
          !(await resolveListUi(config.lists[listKey], engine)).hideCreate &&
          (await operationAvailable(context, listKey, 'create')),
      })),
    )
  )
    .filter(({ creatable }) => creatable)
    .map(({ listKey }) => listKey)

  const listCounts = await Promise.all(
    standardLists.map(async (listKey) => {
      try {
        const reduced = await db[listKey].aggregate((aggregate) => ({
          total: aggregate.count(),
        }))
        return { listKey, count: reduced.total }
      } catch (error) {
        console.error(`Failed to get count for ${listKey}:`, error)
        return { listKey, count: null }
      }
    }),
  )

  return (
    <div className="p-4 md:p-8">
      {/* The dashboard header is the design system's one signature gradient
          moment in the chrome (spec: gradients as garnish, not sprinkled). */}
      <PageHeader
        title="Dashboard"
        icon={<LayoutDashboard />}
        description="Manage your application data"
        gradient
      />

      {configuredLists.length === 0 ? (
        <EmptyState
          icon={<Package className="h-6 w-6" />}
          title="No lists configured"
          description="Add lists to your opensaas.config.ts to get started."
        />
      ) : standardLists.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {listCounts.map(({ listKey, count }) => {
            const urlKey = getUrlKey(listKey)
            return (
              <Link key={listKey} href={`${basePath}/${urlKey}`}>
                <Card className="group h-full cursor-pointer transition-colors duration-200 hover:border-primary hover:shadow-md">
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div>
                        <CardTitle className="text-xl transition-colors group-hover:text-primary">
                          {formatListPlural(listKey, config.lists[listKey]?.ui?.plural)}
                        </CardTitle>
                        <p className="mt-1 text-sm font-medium tabular-nums text-muted-foreground">
                          {count === null
                            ? 'Count unavailable'
                            : `${count} ${count === 1 ? 'item' : 'items'}`}
                        </p>
                      </div>
                      <div className="text-muted-foreground opacity-60 transition-opacity group-hover:opacity-100 group-hover:text-primary">
                        <Table2 className="h-7 w-7" />
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center text-sm font-medium text-primary">
                      <span>View all</span>
                      <ArrowRight
                        className="ml-1 h-4 w-4 transition-transform group-hover:translate-x-1"
                        aria-hidden="true"
                      />
                    </div>
                  </CardContent>
                </Card>
              </Link>
            )
          })}
        </div>
      ) : null}

      {singletonLists.length > 0 && (
        <div className={standardLists.length > 0 ? 'mt-12' : ''}>
          <div className="mb-4 flex items-center gap-2">
            <Settings className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
            <h2 className="font-heading text-xl font-semibold text-foreground">Settings</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {singletonLists.map((listKey) => {
              const urlKey = getUrlKey(listKey)
              return (
                <Link key={listKey} href={`${basePath}/${urlKey}`}>
                  <Card className="group h-full cursor-pointer transition-colors duration-200 hover:border-primary hover:shadow-md">
                    <CardHeader>
                      <div className="flex items-start justify-between">
                        <div>
                          <CardTitle className="text-xl transition-colors group-hover:text-primary">
                            {formatListName(listKey)}
                          </CardTitle>
                        </div>
                        <div className="text-muted-foreground opacity-60 transition-opacity group-hover:opacity-100 group-hover:text-primary">
                          <Settings className="h-7 w-7" aria-hidden="true" />
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="flex items-center text-sm font-medium text-primary">
                        <span>Configure</span>
                        <ArrowRight
                          className="ml-1 h-4 w-4 transition-transform group-hover:translate-x-1"
                          aria-hidden="true"
                        />
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              )
            })}
          </div>
        </div>
      )}

      {/* Quick Actions only contains "Create {list}" links for standard lists,
          so hide the whole card when there are no standard lists (e.g. a
          singleton-only admin). */}
      {creatableLists.length > 0 && (
        <Card className="mt-12">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Zap className="h-5 w-5 text-primary" aria-hidden="true" />
              Quick Actions
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-3">
              {creatableLists.map((listKey) => {
                const urlKey = getUrlKey(listKey)
                return (
                  <Link
                    key={listKey}
                    href={`${basePath}/${urlKey}/create`}
                    className="inline-flex items-center gap-1.5 rounded-md border border-primary/20 bg-primary/10 px-4 py-2 text-sm font-medium text-primary transition-colors hover:bg-primary hover:text-primary-foreground"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Create {formatListName(listKey)}
                  </Link>
                )
              })}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
