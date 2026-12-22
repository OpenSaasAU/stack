declare namespace DocBlocksPrelude {
  type StoredEmbedding = import('@opensaas/stack-rag').StoredEmbedding
  type Where = import('@opensaas/stack-core').Where
  type OrderBy = import('@opensaas/stack-core').OrderBy
  type NearestOptions = import('@opensaas/stack-core').NearestOptions
  type NearestMatch<TRow> = import('@opensaas/stack-core').NearestMatch<TRow>
  type Aggregations = import('@opensaas/stack-core').Aggregations
  type CountReduction = import('@opensaas/stack-core').CountReduction
  type Session = import('@opensaas/stack-core').Session

  type Article = {
    id: string
    title: string
    content: string
    summary: string | null
    published: boolean
    titleEmbedding: StoredEmbedding | null
    summaryEmbedding: StoredEmbedding | null
    contentEmbedding: StoredEmbedding | null
    createdAt: Date
    updatedAt: Date
  }

  type Document = {
    id: string
    title: string
    content: string
    published: boolean
    contentEmbedding: StoredEmbedding | null
    createdAt: Date
    updatedAt: Date
  }

  type DocumentChunk = {
    id: string
    documentId: string
    chunkIndex: number
    content: string
    embedding: StoredEmbedding | null
    startOffset: number
    endOffset: number
    createdAt: Date
    updatedAt: Date
  }

  type SystemFieldKey = 'id' | 'createdAt' | 'updatedAt'
  type VectorKey<TRow> = {
    [F in keyof TRow]: TRow[F] extends StoredEmbedding | null ? F : never
  }[keyof TRow] &
    string

  type Selected<TRow, F extends keyof TRow & string> = Pick<
    TRow,
    Extract<F | SystemFieldKey, keyof TRow>
  >

  interface Query<TRow, TSelected = TRow> {
    where(predicate: Where): this
    orderBy(order: OrderBy | readonly OrderBy[]): this
    limit(count: number): this
    offset(count: number): this
    select<F extends keyof TRow & string>(...fields: F[]): Query<TRow, Selected<TRow, F>>
    all(): Promise<TSelected[]>
    first(): Promise<TSelected | null>
    nearest(
      field: VectorKey<TRow>,
      vector: readonly number[] | (() => Promise<readonly number[]>),
      options?: NearestOptions,
    ): Promise<NearestMatch<TSelected>[]>
    aggregate<S extends Record<string, CountReduction>>(
      build: (aggregations: Aggregations) => S,
    ): Promise<{ [P in keyof S]: number }>
  }

  interface TxQuery<TRow, TSelected = TRow> extends Query<TRow, TSelected> {
    select<F extends keyof TRow & string>(...fields: F[]): TxQuery<TRow, Selected<TRow, F>>
    forUpdate(): this
  }

  type RelationInput = { connect: { id: string } } | null

  type NoRelations = Record<never, never>

  interface Writes<TRow, TRelations = NoRelations> {
    create(args: {
      data: Partial<Omit<TRow, SystemFieldKey>> & Partial<TRelations>
    }): Promise<TRow | null>
    update(args: {
      where: { id: string }
      data: Partial<Omit<TRow, SystemFieldKey>> & Partial<TRelations>
    }): Promise<TRow | null>
    delete(args: { where: { id: string } }): Promise<TRow | null>
  }

  interface List<TRow, TRelations = NoRelations> extends Query<TRow>, Writes<TRow, TRelations> {}
  interface TxList<TRow, TRelations = NoRelations>
    extends TxQuery<TRow>, Writes<TRow, TRelations> {}

  type DocumentChunkRelations = { document: RelationInput }

  interface DB {
    Article: List<Article>
    Document: List<Document>
    DocumentChunk: List<DocumentChunk, DocumentChunkRelations>
  }

  interface TxDB {
    Article: TxList<Article>
    Document: TxList<Document>
    DocumentChunk: TxList<DocumentChunk, DocumentChunkRelations>
  }

  type Context = import('@opensaas/stack-core').StackContext<
    DB,
    Session,
    Record<string, unknown>,
    TxDB
  >
}

declare const context: DocBlocksPrelude.Context

declare const document: string
declare const longDocument: string
declare const veryLongDocument: string
declare const documentId: string
declare const largeArrayOfTexts: string[]
declare const queryVector: number[]
declare const oneMonthAgo: Date

declare function logToSentry(message: string, fields: Record<string, unknown>): void
declare function logMetric(name: string, fields: Record<string, unknown>): void
declare function saveToCache(
  entries: ReadonlyArray<{ query: string; embedding: number[] }>,
): Promise<void>
declare function saveChunkEmbedding(
  chunk: import('@opensaas/stack-rag/runtime').TextChunk,
  embedding: import('@opensaas/stack-rag').StoredEmbedding,
): Promise<void>

declare module '@/.opensaas/context' {
  export function getContext(session?: { userId: string }): Promise<DocBlocksPrelude.Context>
}
