import type {
  ColumnInputTypes,
  ColumnNull,
  ForeignKeyColumn,
  HasColumnDefault,
  ListId,
  MultiColumnFieldKey,
  MultiColumnPhysicalColumn,
  OwnedRelationKey,
  RelationsOf,
  RelationTarget,
  RemainderBase,
  SystemFilledColumn,
} from './contract.js'

/**
 * Every column a caller may write: the contract's input columns minus the ones
 * the system fills (the primary key, an ORM-side create generator, the
 * auto-maintained `createdAt`) and minus a multi-column field's own physical columns,
 * which are never writable directly — only its assembled logical key is
 * (#1195). Foreign-key columns stay writable — `connect` lowers to exactly
 * such an assignment (ADR-0050).
 */
export type WritableColumn<C, R extends RemainderBase, K extends keyof R & string> = Exclude<
  keyof ColumnInputTypes<C, K> & string,
  SystemFilledColumn<C, K> | MultiColumnPhysicalColumn<R, K>
>

/** The value a write accepts for one column. */
export type ColumnInput<
  C,
  R extends RemainderBase,
  K extends keyof R & string,
  F,
> = F extends keyof R[K]['input']
  ? R[K]['input'][F] | ColumnNull<C, K, F>
  : F extends keyof ColumnInputTypes<C, K>
    ? ColumnInputTypes<C, K>[F]
    : never

type HookSupplied<R extends RemainderBase, K extends keyof R & string> = R[K] extends {
  readonly suppliedByHook: infer Supplied
}
  ? Supplied
  : never

type RequirableColumn<C, R extends RemainderBase, K extends keyof R & string> = Exclude<
  WritableColumn<C, R, K>,
  ForeignKeyColumn<C, K> | HookSupplied<R, K>
>

type RequiredCreateColumn<C, R extends RemainderBase, K extends keyof R & string> = {
  [F in RequirableColumn<C, R, K>]: null extends ColumnInputTypes<C, K>[F &
    keyof ColumnInputTypes<C, K>]
    ? never
    : HasColumnDefault<C, K, F> extends true
      ? never
      : F
}[RequirableColumn<C, R, K>]

type ForeignKeyOf<C, K extends string, Rel> = Rel extends keyof RelationsOf<C, K>
  ? RelationsOf<C, K>[Rel] extends { readonly on: { readonly localFields: infer L } }
    ? L extends readonly (infer Col)[]
      ? Col
      : never
    : never
  : never

type SessionFilledRelation<R extends RemainderBase, K extends keyof R & string> = R[K] extends {
  readonly ownedBy: infer Owner
}
  ? Owner
  : never

type RequirableRelation<C, R extends RemainderBase, K extends keyof R & string> = Exclude<
  OwnedRelationKey<C, K>,
  SessionFilledRelation<R, K> | HookSupplied<R, K>
>

type RequiredCreateRelation<C, R extends RemainderBase, K extends keyof R & string> = {
  [Rel in RequirableRelation<C, R, K>]: null extends ColumnInputTypes<C, K>[ForeignKeyOf<
    C,
    K,
    Rel
  > &
    keyof ColumnInputTypes<C, K>]
    ? never
    : HasColumnDefault<C, K, ForeignKeyOf<C, K, Rel>> extends true
      ? never
      : Rel
}[RequirableRelation<C, R, K>]

type RelationInput<C, K extends string, Rel> = null extends ColumnInputTypes<C, K>[ForeignKeyOf<
  C,
  K,
  Rel
> &
  keyof ColumnInputTypes<C, K>]
  ? { connect: { id: ListId<C, RelationTarget<C, K, Rel>> } } | null
  : { connect: { id: ListId<C, RelationTarget<C, K, Rel>> } }

/**
 * The create payload for one list: scalars from the contract's input types
 * with the remainder's `input` overrides applied, `connect` on exactly the
 * relations the contract shows own a foreign key, required members exactly
 * where the contract shows a non-nullable column with no default, and a
 * multi-column field's assembled logical key, always optional — every part
 * column is nullable (ADR-0006), so there is no all-parts-required case to
 * mirror `RequiredCreateColumn`'s column-default logic for.
 */
export type CreateInput<C, R extends RemainderBase, K extends keyof R & string> = {
  [F in Extract<WritableColumn<C, R, K>, RequiredCreateColumn<C, R, K>>]: ColumnInput<C, R, K, F>
} & {
  [F in Exclude<WritableColumn<C, R, K>, RequiredCreateColumn<C, R, K>>]?: ColumnInput<C, R, K, F>
} & {
  [Rel in Extract<OwnedRelationKey<C, K>, RequiredCreateRelation<C, R, K>>]: RelationInput<
    C,
    K,
    Rel
  >
} & {
  [Rel in Exclude<OwnedRelationKey<C, K>, RequiredCreateRelation<C, R, K>>]?: RelationInput<
    C,
    K,
    Rel
  >
} & {
  [F in MultiColumnFieldKey<R, K>]?: ColumnInput<C, R, K, F>
}

/**
 * The update payload for one list: every writable column, every
 * foreign-key-owning relation and every multi-column field's logical key, all
 * optional — an update is partial.
 */
export type UpdateInput<C, R extends RemainderBase, K extends keyof R & string> = {
  [F in WritableColumn<C, R, K>]?: ColumnInput<C, R, K, F>
} & {
  [Rel in OwnedRelationKey<C, K>]?: RelationInput<C, K, Rel>
} & {
  [F in MultiColumnFieldKey<R, K>]?: ColumnInput<C, R, K, F>
}
