export type { Plugin, PluginContext, GeneratedFiles, ExtensionDescriptor } from './config/index.js'

export {
  writePluginOwnedField,
  HandlelessPluginFieldWriteError,
  UnknownPluginFieldWriteError,
  UndefinedPluginFieldWriteError,
  NoColumnsPluginFieldWriteError,
} from './context/plugin-field-write.js'
export type { PluginOwnedFieldWrite } from './context/plugin-field-write.js'

export { readPluginOwnedRow, HandlelessPluginFieldReadError } from './context/plugin-field-read.js'
export type { PluginOwnedRowRead } from './context/plugin-field-read.js'

export { isComputedField, readContractDescriptorKind } from './config/field-kind.js'

export type {
  BaseFieldConfig,
  ColumnsFieldConfig,
  NeedsObject,
  FieldKeys,
  TypeInfo,
  TypeDescriptor,
  ContractLiteral,
  ColumnTypeDescriptor,
  ColumnDefaultDescriptor,
  ContractColumnDescriptor,
  ContractForeignKeyDescriptor,
  ContractRelationDescriptor,
  ContractFieldDescriptor,
  VectorColumnDescriptor,
  VectorDistanceFunction,
} from './config/index.js'

export { typeDescriptorToTypeString, formatFieldName } from './fields/index.js'

export { deriveContract } from './contract/derive.js'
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
} from './contract/dependencies.js'
export type {
  ConstraintMap,
  DependencyTable,
  FieldDependencySet,
  GeneratedTables,
  ListDependencies,
  UniqueConstraint,
} from './contract/dependencies.js'

export type {
  FilterSpec,
  FilterNegation,
  FilterOperator,
  FilterDatePicker,
  FilterCondition,
  FilterValueSource,
  FilterValueFormat,
  FilterValuePattern,
} from './filter/index.js'
