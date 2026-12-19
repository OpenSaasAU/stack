---
'@opensaas/stack-core': minor
'@opensaas/stack-rag': patch
---

`ColumnsFieldConfig` (from `@opensaas/stack-core/extend`) types a multi-column field builder, so leaving out `assembleColumns` or `outputType` is a compile error. `embedding()` uses it:

```typescript
import type { ColumnsFieldConfig, FieldKeys, TypeInfo } from '@opensaas/stack-core/extend'

export type MoneyField<
  TTypeInfo extends TypeInfo = TypeInfo,
  TKey extends FieldKeys<TTypeInfo['fields']> = FieldKeys<TTypeInfo['fields']>,
> = ColumnsFieldConfig<TTypeInfo, TKey> & { type: 'money' }
```
