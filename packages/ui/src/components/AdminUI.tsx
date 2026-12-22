import * as React from 'react'
import Link from 'next/link.js'
import { notFound, redirect } from 'next/navigation.js'
import { SignInAgain } from './SignInAgain.js'
import { SaveNotice } from './SaveNotice.js'
import { operationAvailable } from '../lib/operationAvailable.js'
import { AdminWordmark, Navigation, NavLink } from './Navigation.js'
import { AdminShell } from './AdminShell.js'
import { ViewerTimeZone } from './ViewerTimeZone.js'
import { Dashboard } from './Dashboard.js'
import { ListView } from './ListView.js'
import { ItemForm } from './ItemForm.js'
import { ItemNotFound } from './ItemNotFound.js'
import { SingletonView } from './SingletonView.js'
import { DashboardSkeleton, ItemFormSkeleton, ListViewSkeleton } from './SkeletonLoader.js'
import type { ServerActionInput } from '../server/types.js'
import {
  type AnyStackContext,
  engineContextOf,
  getUrlKey,
  OpenSaasConfig,
  parseListId,
  resolveListKeyFromUrl,
  resolveNavCounts,
} from '@opensaas/stack-core'
import { resolveListUi } from '../lib/resolveListUi.js'
import { compileTheme } from '../lib/theme.js'
import { deriveCurrentPath } from '../lib/currentPath.js'
import { MAX_PAGE_SIZE } from '../lib/pageSize.js'
import { isSingletonList } from '../lib/listMembers.js'

export interface AdminUIProps {
  /** The app's context — what `getContext()` returned for this request. */
  context: AnyStackContext
  config: OpenSaasConfig
  params?: string[]
  searchParams?: { [key: string]: string | string[] | undefined }
  basePath?: string
  serverAction: (input: ServerActionInput) => Promise<unknown>
  /**
   * Ends the session: an app-owned server action calling `signOutAndConfirm`, then
   * `redirect()` to the sign-in page. It crosses to a client component, so it must
   * be a server action rather than a plain function. Without it no Sign Out control
   * renders. Ignored when `navigation` is supplied: that chrome renders its own
   * `UserMenu` and passes the action there.
   */
  onSignOut?: () => Promise<void>
  /**
   * Where a user whose session ended while a form was open signs in again. A
   * save refused for that reason links here, in a new tab so the form keeps
   * what was typed. Defaults to `basePath`, which suits an admin page that
   * redirects a visitor with no session to sign-in.
   */
  signInHref?: string
  /**
   * Replaces the built-in sidebar wholesale (ADR-0021, the "chrome slot").
   * `AdminUI` keeps routing, the shell, and theme compilation. It renders in
   * the page flow from `md` up, and in the menu button's drawer below that, so
   * it should not hide itself at narrow widths. Those are two instances, so any
   * state it holds does not carry between them, and the drawer's resets each
   * time it opens. `false` renders no navigation at all. `AdminUI` skips
   * `resolveNavCounts` when this is supplied, since host-owned chrome resolves
   * its own access-scoped counts. Takes precedence over `navItems` — if both
   * are supplied, `navigation` renders and `navItems` is ignored with a
   * development-only warning.
   */
  navigation?: React.ReactNode
  /**
   * Sugar over the built-in `Navigation`'s children region: one host-supplied
   * nav link per entry, rendered after the Lists and Settings groups and
   * above the footer. Ignored (with a dev-only warning) when `navigation` is
   * also supplied.
   */
  navItems?: Array<{ label: string; href: string; icon?: React.ReactNode }>
  /**
   * The request's Content-Security-Policy nonce, put on the inline `<style>` that
   * carries `ui.theme`, so a nonce-based `style-src` policy does not block it.
   */
  nonce?: string
}

/**
 * Routes based on `params`:
 * - [] → Dashboard
 * - [list] → ListView (or SingletonView when the list is `isSingleton`)
 * - [list, 'create'] → ItemForm (create)
 * - [list, id] → ItemForm (edit)
 */
export async function AdminUI({
  context,
  config,
  params = [],
  searchParams = {},
  basePath = '/admin',
  serverAction,
  onSignOut,
  signInHref = basePath,
  navigation,
  navItems,
  nonce,
}: AdminUIProps) {
  if (process.env.NODE_ENV !== 'production' && navigation && navItems) {
    console.warn(
      'AdminUI: both `navigation` and `navItems` were supplied. `navigation` takes precedence and `navItems` is ignored.',
    )
  }

  const [urlSegment, action, ...trailing] = params
  const listKey = urlSegment
    ? resolveListKeyFromUrl(urlSegment, Object.keys(config.lists))
    : undefined
  if (urlSegment !== undefined && listKey === undefined) notFound()
  const routedList = listKey === undefined ? undefined : config.lists[listKey]
  const routedSingleton = listKey !== undefined && isSingletonList(config, listKey)
  if (trailing.length > 0 && !routedSingleton) notFound()
  const currentPath = deriveCurrentPath(params)

  let content: React.ReactNode

  if (!listKey) {
    content = <Dashboard context={context} config={config} basePath={basePath} />
  } else if (routedSingleton && action) {
    redirect(`${basePath}/${getUrlKey(listKey)}`)
  } else if (action === 'create') {
    if ((await resolveListUi(routedList, engineContextOf(context))).hideCreate) notFound()
    content = (
      <ItemForm
        context={context}
        config={config}
        listKey={listKey}
        mode="create"
        basePath={basePath}
        serverAction={serverAction}
      />
    )
  } else if (action && action !== 'create') {
    const parsedId = parseListId(config, listKey, action)

    content = parsedId.ok ? (
      <ItemForm
        context={context}
        config={config}
        listKey={listKey}
        mode="edit"
        itemId={parsedId.value}
        basePath={basePath}
        serverAction={serverAction}
        searchParams={searchParams}
      />
    ) : (
      <ItemNotFound config={config} listKey={listKey} basePath={basePath} />
    )
  } else if (routedSingleton) {
    content = (
      <SingletonView
        context={context}
        config={config}
        listKey={listKey}
        basePath={basePath}
        serverAction={serverAction}
      />
    )
  } else {
    const search = typeof searchParams.search === 'string' ? searchParams.search : undefined
    const preset = typeof searchParams.preset === 'string' ? searchParams.preset : undefined
    const page =
      typeof searchParams.page === 'string' && /^\d+$/.test(searchParams.page)
        ? Number(searchParams.page)
        : 1
    const pageSizeParam =
      typeof searchParams.pageSize === 'string' && /^\d+$/.test(searchParams.pageSize)
        ? Number(searchParams.pageSize)
        : undefined
    const pageSize =
      pageSizeParam !== undefined && Number.isFinite(pageSizeParam) && pageSizeParam > 0
        ? Math.min(pageSizeParam, MAX_PAGE_SIZE)
        : undefined

    const visibleColumns =
      searchParams.columns === undefined
        ? undefined
        : [searchParams.columns]
            .flat()
            .flatMap((value) => value.split(','))
            .map((name) => name.trim())
            .filter((name) => name.length > 0)

    const listView = routedList?.ui?.listView

    const sortParam = typeof searchParams.sort === 'string' ? searchParams.sort : undefined
    let urlSort: { field: string; direction: 'asc' | 'desc' } | undefined
    if (sortParam) {
      const colonIdx = sortParam.lastIndexOf(':')
      if (colonIdx > 0) {
        const field = sortParam.slice(0, colonIdx)
        const dir = sortParam.slice(colonIdx + 1)
        if (dir === 'asc' || dir === 'desc') {
          urlSort = { field, direction: dir }
        }
      }
    }

    content = (
      <ListView
        context={context}
        config={config}
        listKey={listKey}
        basePath={basePath}
        search={search}
        page={page}
        pageSize={pageSize}
        columns={listView?.initialColumns}
        visibleColumns={visibleColumns}
        urlControls
        initialSort={listView?.initialSort}
        sort={urlSort}
        preset={preset}
        serverAction={serverAction}
      />
    )
  }

  let fallback: React.ReactNode
  if (!listKey) {
    fallback = <DashboardSkeleton />
  } else if (action || routedSingleton) {
    fallback = <ItemFormSkeleton />
  } else {
    fallback = <ListViewSkeleton />
  }

  const themeStyles = config.ui?.theme ? compileTheme(config.ui.theme) : null

  const navCounts = navigation
    ? undefined
    : await resolveNavCounts(engineContextOf(context), config)

  const hiddenLists = navigation
    ? []
    : (
        await Promise.all(
          Object.keys(config.lists).map(async (key) => ({
            key,
            visible: await operationAvailable(context, key, 'query'),
          })),
        )
      )
        .filter(({ visible }) => !visible)
        .map(({ key }) => key)

  const sidebar = navigation ?? (
    <Navigation
      context={context}
      config={config}
      basePath={basePath}
      currentPath={currentPath}
      onSignOut={onSignOut}
      navCounts={navCounts}
      hiddenLists={hiddenLists}
    >
      {navItems?.map((item) => (
        <NavLink key={item.href} href={item.href} icon={item.icon}>
          {item.label}
        </NavLink>
      ))}
    </Navigation>
  )

  const page = <React.Suspense fallback={fallback}>{content}</React.Suspense>

  return (
    <>
      {themeStyles && <style nonce={nonce} dangerouslySetInnerHTML={{ __html: themeStyles }} />}
      <ViewerTimeZone />
      <AdminShell
        sidebar={sidebar}
        brand={
          navigation !== undefined && navigation !== null ? undefined : (
            <Link
              href={basePath}
              className="truncate font-heading text-lg font-bold tracking-tight"
            >
              <AdminWordmark brand={config.ui?.brand} />
            </Link>
          )
        }
      >
        {engineContextOf(context).session === null ? (
          page
        ) : (
          <SignInAgain href={signInHref}>{page}</SignInAgain>
        )}
      </AdminShell>
      <SaveNotice />
    </>
  )
}
