import * as React from 'react'
import { unstable_rethrow } from 'next/navigation.js'
import { ItemNotFound } from './ItemNotFound.js'
import { ItemFormClient } from './ItemFormClient.js'
import { RelationshipTable } from './RelationshipTable.js'
import { formatListName, formatListPlural } from '../lib/utils.js'
import { PageHeader } from './PageHeader.js'
import { Card } from '../primitives/card.js'
import type { ServerActionInput } from '../server/types.js'
import {
  type AccessContext,
  type AnyStackContext,
  type FieldConfig,
  type ListConfig,
  type SecuredQuery,
  engineContextOf,
  getItemLabel,
  getUrlKey,
  OpenSaasConfig,
} from '@opensaas/stack-core'
import { resolveListUi } from '../lib/resolveListUi.js'
import { itemOperationsOf, operationAvailable } from '../lib/operationAvailable.js'
import { planAdminRead, type AdminReadPlan } from '../lib/adminReadPlan.js'
import { vocabularyQuestionsOf } from '../lib/vocabularyQuestions.js'
import { readSessionVocabulary } from '../lib/sessionFieldConfigs.js'
import { UnavailableState } from './UnavailableState.js'
import { buildRelationshipInclude, prepareItemForm } from '../lib/prepareItemForm.js'
import { readRelationshipPage, relationshipPagination } from '../lib/relationshipPages.js'
import { arrangementOf, deriveItemViewLayout, type ItemViewLayout } from '../lib/deriveItemView.js'
import { withoutItemViewHiddenFields } from '../lib/itemViewFields.js'

export interface ItemFormProps {
  context: AnyStackContext
  config: OpenSaasConfig
  listKey: string
  mode: 'create' | 'edit'
  /** The record's id at its list's own key type (ADR-0048) — a number on an integer-keyed list. */
  itemId?: string | number
  basePath?: string
  serverAction: (input: ServerActionInput) => Promise<unknown>
  /** The item page's query, which carries each Relationship table's page. */
  searchParams?: { [key: string]: string | string[] | undefined }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- ListConfig is generic over TypeInfo
type AnyListConfig = ListConfig<any>

function includeReadable(
  query: SecuredQuery,
  fieldName: string,
  plan: AdminReadPlan | undefined,
): SecuredQuery {
  const columns = plan?.relationColumns.get(fieldName)
  return columns
    ? query.include(fieldName, (target) => target.select(...columns))
    : query.include(fieldName)
}

/**
 * Compose the item-view read that derives Relationship tables.
 *
 * To-one / details relationships are reached one hop. Each to-many
 * Relationship table is reached as a `combine` of two independently scoped
 * branches: the bounded page of rows the table renders (`ui.itemView.take`,
 * default `DEFAULT_ITEM_VIEW_TAKE`, issue #752) and the access-scoped total its
 * footer shows. The engine ANDs the related list's own `query` access into
 * both, so the total can never count a row the rows branch may not show, and
 * neither is a rule this component re-derives.
 *
 * A relationship column on a table's rows is nested as a further include on the
 * rows branch, so its Cell renders the related record rather than a bare key.
 */
export function composeItemViewRead(
  read: SecuredQuery,
  listConfig: AnyListConfig,
  layout: ItemViewLayout,
  pages: Record<string, number> = {},
  plan?: AdminReadPlan,
): SecuredQuery {
  const available = (fieldName: string) => !plan?.unavailableRelations.has(fieldName)
  const withDetails = layout.detailsFields.reduce(
    (query, fieldName) =>
      listConfig.fields[fieldName]?.type === 'relationship' && available(fieldName)
        ? includeReadable(query, fieldName, plan)
        : query,
    plan ? read.select(...plan.columns) : read,
  )

  return layout.sections.reduce(
    (query, section) =>
      !available(section.fieldName)
        ? query
        : query.include(section.fieldName, (rows) =>
            rows.combine({
              [SECTION_ROWS]: (section.countedColumns ?? []).reduce(
                (page, column) => page.include(column, (related) => related.count()),
                (section.relationshipColumns ?? []).reduce(
                  (page, column) => page.include(column),
                  rows
                    .orderBy({ id: 'asc' })
                    .offset(((pages[section.fieldName] ?? 1) - 1) * section.take)
                    .limit(section.take),
                ),
              ),
              [SECTION_TOTAL]: rows.count(),
            }),
          ),
    withDetails,
  )
}

const SECTION_ROWS = 'items'
const SECTION_TOTAL = 'total'

function combinedSection(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

/** The bounded related rows for a section, or `[]` when absent/denied. */
export function sectionRows(value: unknown): Array<Record<string, unknown>> {
  const rows = combinedSection(value)?.[SECTION_ROWS]
  return Array.isArray(rows) ? (rows as Array<Record<string, unknown>>) : []
}

/**
 * The access-scoped total (M) for a Relationship-table section's "showing N of
 * M" footer, off the count branch {@link composeItemViewRead} composed.
 *
 * A relation this session may not read counts 0 rather than its true size, so
 * the total the footer shows is always one the session was allowed to learn.
 * The fallback covers only a value that carries no numeric total at all — a
 * shape the count branch did not produce.
 */
export function readAccessScopedTotal(value: unknown, fallback: number): number {
  const total = combinedSection(value)?.[SECTION_TOTAL]
  return typeof total === 'number' && Number.isFinite(total) ? total : fallback
}

/**
 * Strip a fetched item-view record down to the details-card fields (issue
 * #797): every Relationship-table section's field is rendered separately as a
 * read-only table, and its value carries the synthetic branch keys the footer
 * reads. Neither is a field of the list, so a value that survived into the
 * submit payload would make the server reject the whole update.
 */
export function buildDetailsItemData(
  itemData: Record<string, unknown>,
  layout: ItemViewLayout,
): Record<string, unknown> {
  const detailsItemData: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(itemData)) {
    if (!layout.sections.some((section) => section.fieldName === key)) {
      detailsItemData[key] = value
    }
  }
  return detailsItemData
}

async function withoutUnqueryableSections(
  context: AccessContext,
  layout: ItemViewLayout,
): Promise<ItemViewLayout> {
  const queryable = await Promise.all(
    layout.sections.map(({ relatedListKey }) => mayQuery(context, relatedListKey)),
  )
  const sections = layout.sections.filter((_, index) => queryable[index])
  return { ...layout, sections, arrangement: arrangementOf(sections.length) }
}

async function mayQuery(context: AccessContext, listKey: string): Promise<boolean> {
  try {
    return (await vocabularyQuestionsOf(context, listKey)?.operation('query')) !== 'deny'
  } catch (error) {
    unstable_rethrow(error)
    console.error(`Failed to read the session vocabulary for ${listKey}:`, error)
    return true
  }
}

async function ItemViewLayoutView({
  context,
  config,
  listConfig,
  listKey,
  itemId,
  basePath,
  serverAction,
  layout,
  searchParams,
}: {
  searchParams: { [key: string]: string | string[] | undefined }
  context: AccessContext
  config: OpenSaasConfig
  listConfig: AnyListConfig
  listKey: string
  itemId: string | number
  basePath: string
  serverAction: (input: ServerActionInput) => Promise<unknown>
  layout: ItemViewLayout
}) {
  const urlKey = getUrlKey(listKey)
  const resolvedUi = await resolveListUi(listConfig, context)
  const { hideDelete } = resolvedUi
  const {
    canUpdate,
    canDelete: canDeleteRow,
    vocabulary: itemVocabulary,
  } = await itemOperationsOf(context, listKey, itemId)
  const canDelete = !hideDelete && canDeleteRow
  const fieldMode = canUpdate ? resolvedUi.fieldMode : 'read'

  const pages = Object.fromEntries(
    layout.sections.map((section) => [
      section.fieldName,
      readRelationshipPage(searchParams, section.fieldName),
    ]),
  )

  let itemData: Record<string, unknown> | null = null
  try {
    const plan = await planAdminRead(
      context,
      config,
      listKey,
      await readSessionVocabulary(context, listKey),
    )
    itemData = await composeItemViewRead(
      context.db[listKey].where({ id: itemId }),
      listConfig,
      layout,
      pages,
      plan,
    ).first()
  } catch (error) {
    console.error(`Failed to fetch item ${itemId}:`, error)
  }

  if (!itemData) {
    return <ItemNotFound config={config} listKey={listKey} basePath={basePath} />
  }

  const detailsFieldEntries = layout.detailsFields
    .map((fieldName): [string, FieldConfig] | null => {
      const field = listConfig.fields[fieldName]
      return field ? [fieldName, field] : null
    })
    .filter((entry): entry is [string, FieldConfig] => entry !== null)
  const detailsListConfig: AnyListConfig = {
    ...listConfig,
    fields: Object.fromEntries(detailsFieldEntries),
  }
  const detailsItemData = buildDetailsItemData(itemData, layout)
  const itemLabel = getItemLabel(listConfig, itemData)

  const { serializableFields, initialData, relationshipData } = await prepareItemForm(
    context,
    config,
    listKey,
    detailsListConfig,
    detailsItemData,
    'update',
    itemId,
    itemVocabulary,
  )

  const detailsCard = (
    <Card data-slot="item-view-details" className="p-4 md:p-6">
      <ItemFormClient
        listKey={listKey}
        urlKey={urlKey}
        mode="edit"
        fields={serializableFields}
        initialData={initialData}
        itemId={String(itemId)}
        basePath={basePath}
        serverAction={serverAction}
        relationshipData={relationshipData}
        canDelete={canDelete}
        fieldMode={fieldMode}
        itemLabel={itemLabel}
      />
    </Card>
  )

  const tables = layout.sections.map((section) => {
    const sectionValue = itemData?.[section.fieldName]
    const rows = sectionRows(sectionValue)
    const total = readAccessScopedTotal(sectionValue, rows.length)
    return (
      <RelationshipTable
        key={section.fieldName}
        config={config}
        section={section}
        rows={rows}
        total={total}
        pagination={relationshipPagination({
          itemHref: `${basePath}/${urlKey}/${itemId}`,
          searchParams,
          fieldName: section.fieldName,
          page: pages[section.fieldName],
          take: section.take,
          total,
        })}
        unavailable={sectionValue === undefined}
        basePath={basePath}
        context={context}
        parentListKey={listKey}
        parentId={String(itemId)}
        serverAction={serverAction}
        readOnly={fieldMode === 'read'}
      />
    )
  })

  return (
    <div className="p-4 md:p-8">
      <PageHeader
        backHref={`${basePath}/${urlKey}`}
        backLabel={`Back to ${formatListPlural(listKey, config.lists[listKey]?.ui?.plural)}`}
        title={itemLabel}
        description={formatListName(listKey)}
      />

      {layout.arrangement === 'split' ? (
        <div
          data-slot="item-view-layout"
          className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2"
        >
          {detailsCard}
          {tables}
        </div>
      ) : (
        <div data-slot="item-view-layout" className="space-y-6">
          {detailsCard}
          {tables}
        </div>
      )}
    </div>
  )
}

export async function ItemForm({
  context: appContext,
  config: appConfig,
  listKey,
  mode,
  itemId,
  basePath = '/admin',
  serverAction,
  searchParams = {},
}: ItemFormProps) {
  const context = engineContextOf(appContext)
  const listed = Object.hasOwn(appConfig.lists, listKey)
  const config =
    listed && mode === 'edit' ? withoutItemViewHiddenFields(appConfig, listKey) : appConfig
  const listConfig = listed ? config.lists[listKey] : undefined
  const urlKey = getUrlKey(listKey)

  if (!listConfig) {
    return (
      <div className="p-4 md:p-8">
        <div className="bg-destructive/10 border border-destructive text-destructive-on-tint rounded-lg p-6">
          <h1 className="text-lg font-semibold mb-2">List not found</h1>
          <p>The list &quot;{listKey}&quot; does not exist in your configuration.</p>
        </div>
      </div>
    )
  }

  if (mode === 'create' && !(await operationAvailable(appContext, listKey, 'create'))) {
    return (
      <div className="max-w-4xl p-4 md:p-8">
        <PageHeader
          backHref={`${basePath}/${urlKey}`}
          backLabel={`Back to ${formatListPlural(listKey, config.lists[listKey]?.ui?.plural)}`}
          title={`Create ${formatListName(listKey)}`}
        />
        <UnavailableState
          slot="item-create-unavailable"
          title={`${formatListName(listKey)} can't be created here.`}
          description={`You don't have access to create ${formatListName(listKey)} records.`}
        />
      </div>
    )
  }

  if (mode === 'edit' && itemId) {
    const layout = deriveItemViewLayout(config, listKey)
    if (layout.sections.length > 0) {
      return (
        <ItemViewLayoutView
          context={context}
          config={config}
          listConfig={listConfig}
          listKey={listKey}
          itemId={itemId}
          basePath={basePath}
          serverAction={serverAction}
          layout={await withoutUnqueryableSections(context, layout)}
          searchParams={searchParams}
        />
      )
    }
  }

  let itemData: Record<string, unknown> | null = {}
  if (mode === 'edit' && itemId) {
    try {
      const plan = await planAdminRead(
        context,
        config,
        listKey,
        await readSessionVocabulary(context, listKey),
      )
      itemData = await buildRelationshipInclude(listConfig)
        .filter((fieldName) => !plan.unavailableRelations.has(fieldName))
        .reduce(
          (read, fieldName) => includeReadable(read, fieldName, plan),
          context.db[listKey].where({ id: itemId }).select(...plan.columns),
        )
        .first()
    } catch (error) {
      console.error(`Failed to fetch item ${itemId}:`, error)
    }

    if (!itemData) {
      return <ItemNotFound config={config} listKey={listKey} basePath={basePath} />
    }
  }

  const resolvedUi = await resolveListUi(listConfig, context)
  const { hideDelete } = resolvedUi
  const editingId = mode === 'edit' ? itemId : undefined
  const {
    canUpdate,
    canDelete: canDeleteRow,
    vocabulary: itemVocabulary,
  } = editingId === undefined
    ? { canUpdate: true, canDelete: false, vocabulary: undefined }
    : await itemOperationsOf(appContext, listKey, editingId)
  const canDelete = !hideDelete && canDeleteRow
  const fieldMode = canUpdate ? resolvedUi.fieldMode : 'read'

  const { serializableFields, initialData, relationshipData } = await prepareItemForm(
    context,
    config,
    listKey,
    listConfig,
    itemData,
    mode === 'create' ? 'create' : 'update',
    mode === 'create' ? undefined : itemId,
    itemVocabulary,
  )
  const itemLabel =
    mode === 'edit' && itemData !== null ? getItemLabel(listConfig, itemData) : undefined

  return (
    <div className="max-w-4xl p-4 md:p-8">
      <PageHeader
        backHref={`${basePath}/${urlKey}`}
        backLabel={`Back to ${formatListPlural(listKey, config.lists[listKey]?.ui?.plural)}`}
        title={itemLabel ?? `Create ${formatListName(listKey)}`}
        description={itemLabel === undefined ? undefined : formatListName(listKey)}
      />

      <div className="bg-card border border-border rounded-lg p-4 md:p-6">
        <ItemFormClient
          listKey={listKey}
          urlKey={urlKey}
          mode={mode}
          fields={serializableFields}
          initialData={initialData}
          itemId={itemId === undefined ? undefined : String(itemId)}
          basePath={basePath}
          serverAction={serverAction}
          relationshipData={relationshipData}
          canDelete={canDelete}
          fieldMode={fieldMode}
          itemLabel={itemLabel}
        />
      </div>
    </div>
  )
}
