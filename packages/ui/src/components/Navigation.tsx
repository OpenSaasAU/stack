import * as React from 'react'
import Link from 'next/link.js'
import { LayoutDashboard, List, Settings } from 'lucide-react'
import { cn, formatListName, formatListPlural } from '../lib/utils.js'
import { type AnyStackContext, getUrlKey, OpenSaasConfig } from '@opensaas/stack-core'
import { Badge } from '../primitives/badge.js'
import { UserMenu } from './UserMenu.js'
import { ThemeToggle } from './ThemeToggle.js'

export const ADMIN_WORDMARK = 'OpenSaas Admin'

export function AdminWordmark({
  brand,
  className,
}: {
  brand?: { name: string; logo?: string }
  className?: string
}) {
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-2', className)}>
      {brand?.logo && <img src={brand.logo} alt="" className="h-6 w-auto shrink-0" />}
      <span className="truncate">{brand?.name ?? ADMIN_WORDMARK}</span>
    </span>
  )
}

export function isCurrentList(currentPath: string, urlKey: string): boolean {
  return currentPath === `/${urlKey}` || currentPath.startsWith(`/${urlKey}/`)
}

export interface NavigationProps {
  context: AnyStackContext
  config: OpenSaasConfig
  basePath?: string
  currentPath?: string
  /**
   * Ends the session: an app-owned server action calling `signOutAndConfirm`, then
   * `redirect()` to the sign-in page. It crosses to a client component, so it must
   * be a server action rather than a plain function. Without it no Sign Out control
   * renders.
   */
  onSignOut?: () => Promise<void>
  /**
   * Access-scoped record counts to show next to opted-in list nav items (issue
   * #735), keyed by list key. Resolved upstream (by `AdminUI` via
   * `resolveNavCounts`) so this presentational chrome stays synchronous. Only
   * lists present in this map show a count; a list that didn't opt in, or whose
   * `query` the session's vocabulary denies, is absent and renders no badge.
   */
  navCounts?: Record<string, number>
  /** Lists left out of the nav because the session's `query` access denies them. */
  hiddenLists?: readonly string[]
  /**
   * Host-supplied navigation entries (ADR-0021), rendered in a dedicated
   * region after the Lists and Settings groups and above the footer. Absent
   * children leaves this output unchanged — existing markup is untouched.
   */
  children?: React.ReactNode
}

export interface NavLinkProps {
  href: string
  /**
   * Whether this link represents the current route. Defaults to `false` —
   * the correct default for a link leaving the mount (e.g. a host-supplied
   * entry pointing back to the surrounding application).
   */
  active?: boolean
  /**
   * Optional icon rendered in a fixed-size box. The box is reserved even when
   * no icon is supplied, so icon-less entries stay label-aligned with
   * built-in entries that do have one.
   */
  icon?: React.ReactNode
  /**
   * Optional access-scoped record count shown as a trailing badge (issue #735).
   * `undefined` renders no badge; `0` renders a "0" badge (the list opted in and
   * the session can see none — distinct from a list that didn't opt in).
   */
  count?: number
  children: React.ReactNode
}

/**
 * A single sidebar navigation link. Active links use a solid brand fill and
 * carry `aria-current="page"` (the accessible, testable active-state signal);
 * gradients are deliberately NOT used here — the spec limits them to a few
 * signature moments, so active nav is a quiet solid fill, not a glow.
 *
 * Public (ADR-0021): host-supplied nav entries import this so they render
 * identically to built-in ones, including the `data-slot="nav-link"` handle.
 */
export function NavLink({ href, active = false, icon, count, children }: NavLinkProps) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      data-slot="nav-link"
      data-active={active ? '' : undefined}
      className={cn(
        'group flex items-center gap-2 rounded-md px-3 py-2 text-sm max-md:py-3 font-medium transition-colors',
        active
          ? 'bg-primary text-primary-foreground shadow-sm'
          : 'text-foreground hover:bg-accent hover:text-accent-foreground',
      )}
    >
      <span
        className={cn(
          'flex h-4 w-4 items-center justify-center transition-opacity',
          active ? 'opacity-100' : 'opacity-60 group-hover:opacity-100',
        )}
        aria-hidden="true"
      >
        {icon}
      </span>
      <span className="truncate">{children}</span>
      {count !== undefined && (
        <Badge
          data-slot="nav-count"
          variant={active ? 'outline' : 'secondary'}
          className="ml-auto tabular-nums"
        >
          {count}
        </Badge>
      )}
    </Link>
  )
}

export function Navigation({
  context,
  config,
  basePath = '/admin',
  currentPath = '',
  onSignOut,
  navCounts,
  hiddenLists = [],
  children,
}: NavigationProps) {
  const allLists = Object.keys(config.lists || {}).filter(
    (listKey) => !hiddenLists.includes(listKey),
  )
  // Split lists into standard lists (under "Lists") and singletons (under
  // "Settings"). A singleton edits a single record, so it belongs in a distinct
  // Settings group rather than the standard list grid.
  const lists = allLists.filter((listKey) => !config.lists[listKey]?.isSingleton)
  const singletons = allLists.filter((listKey) => config.lists[listKey]?.isSingleton)

  return (
    <nav className="sticky top-0 flex h-dvh w-64 flex-col border-r border-border bg-card">
      {/* Solid wordmark — same gradient-reservation rule as NavLink's active state. */}
      <div className="border-b border-border p-6">
        <Link href={basePath} className="block">
          <p className="font-heading text-xl font-bold tracking-tight text-foreground">
            <AdminWordmark brand={config.ui?.brand} />
          </p>
        </Link>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        <div className="space-y-1">
          <NavLink
            href={basePath}
            active={currentPath === ''}
            icon={<LayoutDashboard className="h-4 w-4" />}
          >
            Dashboard
          </NavLink>

          {lists.length > 0 && (
            <>
              <div className="px-3 pb-2 pt-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Lists
                </p>
              </div>
              {lists.map((listKey) => {
                const urlKey = getUrlKey(listKey)
                return (
                  <NavLink
                    key={listKey}
                    href={`${basePath}/${urlKey}`}
                    active={isCurrentList(currentPath, urlKey)}
                    icon={<List className="h-4 w-4" />}
                    count={navCounts?.[listKey]}
                  >
                    {formatListPlural(listKey, config.lists[listKey]?.ui?.plural)}
                  </NavLink>
                )
              })}
            </>
          )}

          {singletons.length > 0 && (
            <>
              <div className="px-3 pb-2 pt-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Settings
                </p>
              </div>
              {singletons.map((listKey) => {
                const urlKey = getUrlKey(listKey)
                return (
                  <NavLink
                    key={listKey}
                    href={`${basePath}/${urlKey}`}
                    active={isCurrentList(currentPath, urlKey)}
                    icon={<Settings className="h-4 w-4" />}
                  >
                    {formatListName(listKey)}
                  </NavLink>
                )
              })}
            </>
          )}

          {children}
        </div>
      </div>

      {/* Footer - User Menu (authenticated) or a bare theme toggle (anonymous).
          The ThemeToggle lives in the user menu when signed in; when there is
          no session (e.g. the starter example) it still appears in the footer
          so the color-scheme control is always reachable. Custom chrome that
          builds its own Navigation opts out simply by not rendering it. */}
      {context.session ? (
        <UserMenu
          userName={
            typeof context.session.name === 'string' && context.session.name.length > 0
              ? context.session.name
              : 'User'
          }
          userEmail={typeof context.session.email === 'string' ? context.session.email : ''}
          onSignOut={onSignOut}
        />
      ) : (
        <div className="flex justify-end border-t border-border p-4">
          <ThemeToggle />
        </div>
      )}
    </nav>
  )
}
