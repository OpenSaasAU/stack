export { config, list, ownRows, getPluginData } from './config/index.js'

export type {
  OpenSaasConfig,
  AfterTransactionErrorReport,
  OutputConfig,
  ListConfig,
  ListUIOption,
  DatabaseConfig,
  DatabaseClientConfig,
  ExtensionDescriptor,
  IdFieldStrategy,
  ReferentialAction,
  ListForeignKey,
  ListIndex,
  ListIndexFieldRef,
  FieldConfig,
  OperationAccess,
  ContractLiteral,
  ColumnTypeDescriptor,
  ColumnDefaultDescriptor,
  ContractColumnDescriptor,
  ContractForeignKeyDescriptor,
  ContractRelationDescriptor,
  ContractFieldDescriptor,
  BulkAction,
  BulkActionContext,
  BulkActionResult,
  BulkActionVariant,
  RowAction,
  RowActionContext,
  RowActionIcon,
  RowActionId,
  RowActionResult,
  PresetView,
} from './config/index.js'

export type { Actor, AgentActor, HumanActor } from './access/actor.js'

export type {
  AccessControl,
  CreateAccessControl,
  FieldAccess,
  FieldAccessControl,
  FieldAccessRuleArgs,
  Session,
  AccessContext,
  PrismaFilter,
  OrmClient,
  OrmModelDelegate,
  OrmOperationArgs,
  OrmRow,
} from './access/index.js'

export {
  createUnsafeSurface,
  createUnsafeTransactionSurface,
  unavailableUnsafeSurface,
  UnsafeSurfaceUnavailableError,
} from './unsafe.js'
export type {
  TransactionId,
  TransactionIsolationLevel,
  TransactionOptions,
  TransactionPoisonOrigin,
} from './access/transaction-registry.js'
export type { UnsafeCapableClient, UnsafeSurface, UnsafeTransactionScope } from './unsafe.js'

export { checkAccess, checkCreateAccess, mergeFilters } from './access/index.js'
export { withRoutes } from './access/routes.js'
export type { DeclaredRoutes } from './access/routes.js'
export { isSudo } from './access/is-sudo.js'

export { BULK_ACTION_ID_LIMIT, getContext } from './context/index.js'
export {
  TransactionIsolationError,
  TransactionOrmHandleError,
  TransactionRolledBackError,
  TransactionUnavailableError,
} from './context/index.js'
export { InvalidSessionError } from './context/index.js'
export { requireOrmHandle, OrmHandleUnresolvableError } from './context/index.js'
export type { OrmRoot } from './context/index.js'
export { resolveJunctionEdge } from './context/junction.js'
export { engineContextOf, EngineContextUnavailableError } from './context/engine-context.js'
export { elevate, ElevateContextError } from './context/elevate.js'
export type { AnyStackContext } from './context/engine-context.js'
export type { JunctionEdge } from './context/junction.js'

export type {
  ListRemainder,
  RemainderBase,
  ColumnOutputTypes,
  ColumnInputTypes,
  RelationKey,
  RelationTarget,
  IsToOne,
  OwnedRelationKey,
  ForeignKeyColumn,
  ListId,
  Row,
  StoredRow,
  NeedsBranch,
  NeedsBranchRow,
  NeedsRow,
  RelationValue,
  SystemFieldKey,
  CreateInput,
  UpdateInput,
  WritableColumn,
  SecuredList,
  QueryResult,
  ListIdentityWhere,
  ListSelect,
  ListInclude,
  SingletonInclude,
  ListReduction,
  ListCursor,
  StoredKey,
  VectorKey,
  SubArgs,
  CreateArgs,
  UpdateArgs,
  DeleteArgs,
  GetArgs,
  StackBaseContext,
  StackTransactionContext,
  StackDb,
} from './types/index.js'
export type { StackContext } from './types/context.js'

export { SecuredCollectionMissingError } from './secured/read.js'
export { AccessFilterRecursionError, ACCESS_FILTER_MAX_DEPTH } from './secured/read.js'
export { InvalidRefinementError } from './secured/read.js'
export { DuplicateIncludeError } from './secured/read.js'
export { RelationSelectError } from './secured/read.js'
export { NEAREST_DEFAULT_LIMIT, VectorDecodeError } from './secured/read.js'
export {
  ROW_LOCK_MAX_KEYS,
  RowLockIdentityError,
  RowLockKeyLimitExceededError,
  RowLockLaneUnavailableError,
  RowLockUnavailableError,
} from './secured/read.js'
export { WriteCollectionMissingError } from './secured/write.js'
export {
  ConflictingRelationInputError,
  MalformedForeignKeyInputError,
  MalformedRelationInputError,
  NestedRelationInputError,
  NonOwningRelationInputError,
} from './context/relationship-input.js'
export { WriteMatchedNothingError } from './context/transaction-boundary.js'
export type {
  SecuredQuery,
  SecuredRefinement,
  Refinement,
  Aggregations,
  CountReduction,
  NearestMatch,
  NearestOptions,
  NearestVector,
  OrderBy,
  OrderDirection,
  OrderNulls,
  OrderSpec,
  RelationCondition,
  ScalarOperators,
  VectorColumnDescriptor,
  VectorDistanceFunction,
  Where,
  WhereCondition,
  WhereValue,
} from './secured/read.js'

export { getUrlKey, getListKeyFromUrl, resolveListKeyFromUrl } from './lib/case-utils.js'

export { getLabelFieldName, getItemLabel } from './config/label.js'

export { resolveNavCounts } from './config/nav-count.js'

export { UsageError, ValidationError } from './lib/validation-error.js'
export { transitionGuard } from './hooks/transition-guard.js'
export type {
  TransitionSpec,
  FlatTransitionSpec,
  KeyedTransitionSpec,
} from './hooks/transition-guard.js'

export {
  ColumnLimitExceeded,
  DatabaseError,
  SerializationFailure,
  UniqueConstraintViolation,
  isSerializationFailure,
  isUniqueConstraintViolation,
} from './lib/database-errors.js'

export { AccessScopeDepthExceededError } from './access/index.js'

export { ResolveOutputCycleError, SingletonRowUnavailableError } from './access/index.js'

export { InvalidFieldAccessResultError } from './access/index.js'

export { InvalidCreateAccessResultError } from './access/index.js'

export { UndefinedAccessFilterError, VacuousAccessFilterError } from './access/index.js'

/** @deprecated Never thrown; kept so existing imports compile. */
export { RelationFilterAccessDeniedError } from './access/index.js'

export { validateFieldConfig, validateConfigFields } from './validation/field-config.js'
export type { FieldConfigValidationError } from './validation/field-config.js'

export { findChainedNeeds, validateNeedsDeclarations } from './validation/needs-closure.js'
export type { ChainedNeedsWarning, NeedsClosureError } from './validation/needs-closure.js'

export { validateRelations } from './validation/relations.js'
export { validateAccessRules } from './validation/access-rules.js'
export type { AccessRuleRefusal } from './validation/access-rules.js'
export { validateDatabaseConfig } from './validation/database-config.js'
export { validateExtensionPacks } from './validation/extension-packs.js'
export { validateFieldNames } from './validation/field-names.js'
export { validateDefaultValues } from './validation/default-value.js'
export type { ConfigRefusal, ConfigRefusalReason } from './validation/config-refusal.js'

export { resolveDatabaseUrl, findDatabaseUrl, DatabaseUrlUnresolvedError } from './db/url.js'
export type {
  DatabaseUrlLookupOptions,
  DatabaseUrlProvenance,
  ResolvedDatabaseUrl,
} from './db/url.js'

export { deriveContract, resolveListTimestamps } from './contract/derive.js'
export { postgresExtensionsOf } from './contract/postgres-extensions.js'
export type { PostgresExtension } from './contract/postgres-extensions.js'
export {
  listIdColumn,
  parseListId,
  type ListIdParse,
  type ListIdValue,
} from './contract/id-boundary.js'
export {
  assertRelationGraphAgrees,
  RelationGraphDivergenceError,
  type EmittedContract,
} from './contract/relation-graph.js'
export type {
  ContractColumn,
  ContractData,
  ContractEnum,
  ContractForeignKey,
  ContractCompositeForeignKey,
  ContractIdColumn,
  ContractIdStrategy,
  ContractIndex,
  ContractModel,
  ContractRelation,
  ContractRelationKind,
  ContractTimestamps,
} from './contract/types.js'

export {
  deriveConstraintMap,
  deriveDependencyTable,
  deriveGeneratedTables,
  deriveRelatedLists,
  nestedSetOf,
} from './contract/dependencies.js'
export type {
  ConstraintMap,
  DependencyTable,
  FieldDependencySet,
  GeneratedTables,
  ListDependencies,
  UniqueConstraint,
} from './contract/dependencies.js'

export {
  getRelationshipOptions,
  isRelationshipLabelReadable,
} from './query/relationship-options.js'
export type { RelationshipOption, RelationshipOptionsArgs } from './query/relationship-options.js'

export {
  parseFilterQuery,
  serializeFilterQuery,
  quoteFilterValue,
  filterTermTokens,
  filterQueryTokens,
  FILTER_GROUP_KEYWORD,
  FILTER_OPERATOR_PREFIXES,
  FILTER_COMPARISON_PREFIXES,
  buildFilterWhere,
  FilterTooLongError,
  filterTokenFreeTextWord,
  isEmptyFilterToken,
  filterTokenRecordId,
  filterValueRecordId,
  recordIdFilterToken,
  isFieldConditionToken,
  supportsFilterRange,
  filterTokenOperators,
  effectiveFilterToken,
  collectFilterSpecs,
  buildListFilterWhere,
  collectFilterSuggestions,
  filterSuggestionsOf,
  isFieldFilterableById,
} from './filter/index.js'
export type {
  FilterOperator,
  FilterTokenOperator,
  FilterDatePicker,
  FilterToken,
  FilterValue,
  FilterFieldCapabilities,
  FilterGroup,
  FilterTerm,
  FilterQuery,
  FilterCondition,
  FilterSpec,
  FilterNegation,
  FilterValueSource,
  FilterValueFormat,
  FilterValuePattern,
  FilterFieldSuggestion,
  FilterAccessArgs,
} from './filter/index.js'

export { isToManyRelationshipField } from './fields/index.js'

export { resolveForeignKeyOwnership } from './config/foreign-key-ownership.js'
export type { ForeignKeyOwnership } from './config/foreign-key-ownership.js'
