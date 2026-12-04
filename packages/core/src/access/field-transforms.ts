import type { OpenSaasConfig, FieldConfig } from '../config/types.js'
import type { HashedPassword } from '../utils/password.js'

export type InferFieldReadType<TField extends FieldConfig, TOriginal> = TField extends {
  hooks?: { afterOperation?: (...args: never[]) => infer R }
}
  ? R extends never
    ? TOriginal
    : R
  : TOriginal

export type TransformModelFields<
  TModel extends object,
  TFields extends Record<string, FieldConfig>,
> = {
  [K in keyof TModel]: K extends keyof TFields
    ? InferFieldReadType<TFields[K], TModel[K]>
    : TModel[K]
}

export type GetListFields<
  TConfig extends OpenSaasConfig,
  TListKey extends keyof TConfig['lists'],
> = TConfig['lists'][TListKey]['fields']

export type TransformResult<
  TConfig extends OpenSaasConfig,
  TListKey extends keyof TConfig['lists'],
  TResult,
> = TResult extends object
  ? TransformModelFields<TResult, GetListFields<TConfig, TListKey>>
  : TResult

export type TransformOperationResult<
  TConfig extends OpenSaasConfig,
  TListKey extends keyof TConfig['lists'],
  TResult,
> =
  TResult extends Promise<infer R>
    ? Promise<
        R extends Array<infer Item>
          ? Array<TransformResult<TConfig, TListKey, Item>>
          : R extends null
            ? null
            : TransformResult<TConfig, TListKey, R>
      >
    : never

export interface FieldTypeTransforms {
  password: HashedPassword
}

export type InferFieldTypeTransform<TField extends FieldConfig> = TField extends {
  type: infer TType
}
  ? TType extends keyof FieldTypeTransforms
    ? FieldTypeTransforms[TType]
    : never
  : never
