import { resolveListKeyFromUrl, type OpenSaasConfig } from '@opensaas/stack-core'
import { ADMIN_WORDMARK } from '../components/Navigation.js'
import { isSingletonList } from './listMembers.js'
import { formatListName, formatListPlural } from './utils.js'

export interface AdminMetadataInput {
  config: OpenSaasConfig
  /** The catch-all segment's value: the same `params` the page gives `AdminUI`. */
  params?: string[]
}

function pageName({ config, params = [] }: AdminMetadataInput): string {
  const [urlSegment, action] = params
  if (urlSegment === undefined) return 'Dashboard'
  const listKey = resolveListKeyFromUrl(urlSegment, Object.keys(config.lists))
  if (listKey === undefined) return 'Not found'
  const listName = formatListName(listKey)
  if (isSingletonList(config, listKey)) return listName
  if (action === undefined) return formatListPlural(listKey, config.lists[listKey]?.ui?.plural)
  return action === 'create' ? `New ${listName}` : `Edit ${listName}`
}

/**
 * The document title of the admin page `params` routes to, such as
 * "Posts - Acme Console", for the page's `generateMetadata`. The app's name is
 * `ui.brand.name`. It reads the config only, so a title never carries a value
 * from a record, and it overrides a root layout's `title.template`.
 *
 * @example
 * ```typescript
 * export async function generateMetadata({ params }: AdminPageProps) {
 *   return adminMetadata({ config: await config, params: (await params).admin })
 * }
 * ```
 */
export function adminMetadata(input: AdminMetadataInput): { title: { absolute: string } } {
  const appName = input.config.ui?.brand?.name ?? ADMIN_WORDMARK
  return { title: { absolute: `${pageName(input)} - ${appName}` } }
}
