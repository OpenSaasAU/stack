import { withOrigin } from '@opensaas/stack-core/origin'
import type { AccessContext } from '@opensaas/stack-core'

type Condition = object

interface RowColumn {
  eq(value: unknown): Condition
  neq(value: unknown): Condition
}

type RowModel = Readonly<Record<string, RowColumn>>

interface SqlFunctions {
  or(...conditions: Condition[]): Condition
  raw(
    strings: TemplateStringsArray,
    ...values: (RowColumn | string)[]
  ): { returns(codecId: string): Condition }
}

interface RowReader {
  where(condition: (model: RowModel, tools: { fns: SqlFunctions }) => Condition): RowReader
  aggregate(
    build: (reductions: { count(): unknown }) => { holders: unknown },
  ): PromiseLike<{ holders: number }>
}

function isRowReader(value: unknown): value is RowReader {
  return typeof value === 'object' && value !== null && 'aggregate' in value && 'where' in value
}

function holdsFilename(filename: string): string {
  const name = JSON.stringify(filename)
  return `$ ? (@.filename == ${name} || @.transformations.*.filename == ${name})`
}

/**
 * Whether any row of the list, whatever the session can see, stores `filename`,
 * as the original or as a transformation variant, in this field. Reads through the engine's own handle: the answer must not
 * depend on access rules, since a row the session cannot read still owns its file.
 *
 * `filenameColumns` names the text columns a multi-column field may keep the
 * filename in; leave it out for a field stored as one JSON column.
 */
export async function isAssetReferenced(
  context: AccessContext,
  listKey: string,
  fieldKey: string,
  filenameColumns: readonly string[] | undefined,
  filename: string,
  excludeId?: unknown,
): Promise<boolean> {
  const collection = context.ormHandle[listKey]
  if (!isRowReader(collection)) {
    throw new Error(`Cannot check references to '${filename}': no ORM model for list '${listKey}'`)
  }
  const candidates =
    excludeId === undefined ? collection : collection.where((model) => model.id.neq(excludeId))
  const holders = candidates.where((model, { fns }) =>
    filenameColumns === undefined
      ? fns.raw`(${model[fieldKey]}::jsonb @? ${holdsFilename(filename)}::text::jsonpath)`.returns(
          'pg/bool@1',
        )
      : fns.or(...filenameColumns.map((column) => model[column].eq(filename))),
  )
  const { holders: count } = await withOrigin('engine', async () =>
    holders.aggregate(({ count }) => ({ holders: count() })),
  )
  return count > 0
}
