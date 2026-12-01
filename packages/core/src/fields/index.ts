import { z } from 'zod'
import type {
  TextField,
  IntegerField,
  DecimalField,
  BigIntField,
  CheckboxField,
  TimestampField,
  CalendarDayField,
  PasswordField,
  SelectField,
  RelationshipField,
  JsonField,
  VirtualField,
  OpenSaasConfig,
  FieldConfig,
  ColumnDefaultDescriptor,
  ColumnTypeDescriptor,
  ContractColumnDescriptor,
  ContractFieldDescriptor,
  ContractForeignKeyDescriptor,
  ContractLiteral,
  ContractRelationDescriptor,
} from '../config/types.js'
import { hashPassword, isHashedPassword, HashedPassword } from '../utils/password.js'
import { getLabelFieldName } from '../config/label.js'
import { parseListId } from '../contract/id-boundary.js'
import type {
  FilterCondition,
  FilterOperator,
  FilterSpec,
  FilterValueFormat,
} from '../filter/types.js'

function quoteStringLiteral(value: string): string {
  const escaped = value
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
  return `'${escaped}'`
}

/** Operators shared by numeric/date fields' `getFilterSpec`. */
const COMPARISON_OPERATORS: FilterOperator[] = ['eq', 'gt', 'gte', 'lt', 'lte']

const WHOLE_NUMBER: FilterValueFormat = { pattern: '^-?\\d+$', description: 'takes a whole number' }
const WHOLE_NUMBER_MATCH = new RegExp(WHOLE_NUMBER.pattern)

const DECIMAL_VALUE: FilterValueFormat = {
  pattern: '^-?\\d+(?:\\.\\d+)?$',
  description: 'takes a number',
}
const DECIMAL_VALUE_MATCH = new RegExp(DECIMAL_VALUE.pattern)

const DATE_VALUE: FilterValueFormat = {
  pattern: '^\\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\\d|3[01])$',
  description: 'takes a date, like 2026-01-31',
}
const DATE_VALUE_MATCH = new RegExp(DATE_VALUE.pattern)

const PRESENCE_COUNT: FilterValueFormat = {
  pattern: '^0$',
  description: 'takes 0: “is 0” finds none, “greater than 0” finds any',
  operators: { gte: { pattern: '^1$', description: 'takes 1 with “at least”, which finds any' } },
}

function formatMatcher(format: FilterValueFormat) {
  const base = new RegExp(format.pattern)
  const byOperator = new Map<string, RegExp>()
  for (const [operator, pattern] of Object.entries(format.operators ?? {})) {
    if (pattern) byOperator.set(operator, new RegExp(pattern.pattern))
  }
  return (operator: FilterOperator, value: string) => (byOperator.get(operator) ?? base).test(value)
}

const PRESENCE_COUNT_MATCH = formatMatcher(PRESENCE_COUNT)

function emptyWhenNullable(fieldName: string, nullable: boolean): FilterCondition | undefined {
  return nullable ? { [fieldName]: { equals: null } } : undefined
}

function prismaComparisonKey(operator: FilterOperator): string {
  return operator === 'eq' ? 'equals' : operator
}

// Field-config types live here, alongside the builders that produce them.
// (The umbrella `FieldConfig` and authoring `BaseFieldConfig` stay on the root
// and `/extend` entry points respectively.)
export type {
  TextField,
  IntegerField,
  DecimalField,
  BigIntField,
  CheckboxField,
  TimestampField,
  CalendarDayField,
  PasswordField,
  SelectField,
  SelectOption,
  SelectOptionVariant,
  RelationshipField,
  JsonField,
  VirtualField,
  ColumnDefaultDescriptor,
  ColumnTypeDescriptor,
  ContractColumnDescriptor,
  ContractFieldDescriptor,
  ContractForeignKeyDescriptor,
  ContractLiteral,
  ContractRelationDescriptor,
} from '../config/types.js'

/**
 * Renders a field key the way validation messages address the user:
 * `internalNotes` becomes `Internal notes`.
 *
 * Exported on `/extend` so a third-party field's messages read the same as a
 * built-in one's — a `richText()` and a `json()` on the same form should not
 * disagree about whether the field is called `content` or `Content`.
 */
export function formatFieldName(fieldName: string): string {
  return fieldName
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, (str) => str.toUpperCase())
    .trim()
}

function pgType(type: string, args?: ContractLiteral[]): ColumnTypeDescriptor {
  return args ? { pack: 'pg', type, args } : { pack: 'pg', type }
}

function isContractLiteral(value: unknown): value is ContractLiteral {
  if (value === null) return true
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return true
  }
  if (Array.isArray(value)) return value.every(isContractLiteral)
  if (typeof value !== 'object') return false
  const proto: unknown = Object.getPrototypeOf(value)
  return (
    (proto === Object.prototype || proto === null) && Object.values(value).every(isContractLiteral)
  )
}

function describeDefault(value: unknown): string {
  if (typeof value !== 'object' || value === null) return `a ${typeof value}`
  return `an instance of ${value.constructor?.name ?? 'an unnamed class'}`
}

function literalDefault(
  value: unknown,
  listKey: string,
  fieldName: string,
): ColumnDefaultDescriptor | undefined {
  if (value === undefined) return undefined
  if (!isContractLiteral(value)) {
    throw new Error(
      `"${listKey}.${fieldName}" has a defaultValue the contract cannot carry: expected a JSON ` +
        `literal (string, number, boolean, null, array or plain object), got ${describeDefault(value)}.`,
    )
  }
  return { kind: 'literal', value }
}

function checkedDefault(
  value: unknown,
  listKey: string,
  fieldName: string,
  expected: string,
  accepts: (value: unknown) => boolean,
): void {
  if (value === undefined || value === null || accepts(value)) return
  throw new Error(
    `"${listKey}.${fieldName}" has an invalid defaultValue: expected ${expected}, got ${
      typeof value === 'string' ? JSON.stringify(value) : describeDefault(value)
    }.`,
  )
}

const DECIMAL_GRAMMAR = /^([+-])?(\d*)(?:\.(\d*))?$/

function decimalParts(text: string): RegExpExecArray | null {
  const parts = DECIMAL_GRAMMAR.exec(text)
  return parts !== null && (parts[2] !== '' || (parts[3] ?? '') !== '') ? parts : null
}

function numberToDecimalText(value: number): string {
  const [mantissa = '', exponent] = String(value).split('e')
  if (exponent === undefined) return mantissa
  const sign = mantissa.startsWith('-') ? '-' : ''
  const [whole = '', fraction = ''] = mantissa.replace('-', '').split('.')
  const digits = whole + fraction
  const point = whole.length + Number(exponent)
  if (point <= 0) return `${sign}0.${'0'.repeat(-point)}${digits}`
  if (point >= digits.length) return `${sign}${digits}${'0'.repeat(point - digits.length)}`
  return `${sign}${digits.slice(0, point)}.${digits.slice(point)}`
}

function fitsDecimal(value: unknown, precision: number, scale: number): boolean {
  if (typeof value === 'number' && !Number.isFinite(value)) return false
  if (typeof value !== 'number' && typeof value !== 'string') return false
  const text = typeof value === 'number' ? numberToDecimalText(value) : value.trim()
  const parts = decimalParts(text)
  if (parts === null) return false
  const fraction = (parts[3] ?? '').replace(/0+$/, '')
  if (fraction.length > scale) return false
  const scaled = BigInt(`${parts[2] || '0'}${fraction.padEnd(scale, '0')}`)
  return (scaled === 0n ? 1 : scaled.toString().length) <= precision
}

const INT32_MIN = -2147483648
const INT32_MAX = 2147483647
const INT64_MIN = -(2n ** 63n)
const INT64_MAX = 2n ** 63n - 1n

const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/

const hasLoneSurrogate = (text: string): boolean => LONE_SURROGATE.test(text)

const JSON_MAX_DEPTH = 1000

const exceedsDepth = (root: unknown): boolean => {
  const pending: Array<{ value: unknown; depth: number }> = [{ value: root, depth: 0 }]
  const deepest = new Map<object, number>()
  for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
    const { value, depth } = next
    if (typeof value !== 'object' || value === null) continue
    if (depth >= JSON_MAX_DEPTH) return true
    const seenAt = deepest.get(value)
    if (seenAt !== undefined && seenAt >= depth) continue
    deepest.set(value, depth)
    for (const child of Object.values(value)) pending.push({ value: child, depth: depth + 1 })
  }
  return false
}

function integerFilterBounds(nativeType: string | undefined): { min: number; max: number } {
  switch (nativeType?.toLowerCase()) {
    case 'smallint':
      return { min: -32768, max: 32767 }
    case 'bigint':
      return { min: Number.MIN_SAFE_INTEGER, max: Number.MAX_SAFE_INTEGER }
    default:
      return { min: INT32_MIN, max: INT32_MAX }
  }
}

const hasNul = (root: unknown): boolean => {
  const seen = new Set<object>()
  const pending: unknown[] = [root]
  while (pending.length > 0) {
    const value = pending.pop()
    if (typeof value === 'string') {
      if (value.includes('\u0000') || hasLoneSurrogate(value)) return true
    } else if (typeof value === 'object' && value !== null && !seen.has(value)) {
      seen.add(value)
      if (Array.isArray(value)) pending.push(...value)
      else {
        for (const [key, child] of Object.entries(value)) pending.push(key, child)
      }
    }
  }
  return false
}

function isCalendarDate(value: unknown): boolean {
  if (typeof value !== 'string') return false
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (match === null) return false
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  if (year < 1) return false
  const date = new Date(0)
  date.setUTCFullYear(year, month - 1, day)
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  )
}

function isBigIntDefault(value: unknown): boolean {
  return (
    typeof value === 'bigint' ||
    (typeof value === 'number' && Number.isSafeInteger(value)) ||
    (typeof value === 'string' && /^[+-]?\d+$/.test(value))
  )
}

function checkedDecimalSize(
  precision: unknown,
  scale: unknown,
  listKey: string,
  fieldName: string,
): { precision: number; scale: number } {
  if (
    typeof precision !== 'number' ||
    !Number.isInteger(precision) ||
    precision < 1 ||
    precision > 1000
  ) {
    throw new Error(
      `"${listKey}.${fieldName}" has an invalid precision: expected an integer from 1 to 1000, got ${typeof precision === 'string' ? JSON.stringify(precision) : String(precision)}.`,
    )
  }
  if (typeof scale !== 'number' || !Number.isInteger(scale) || scale < 0 || scale > precision) {
    throw new Error(
      `"${listKey}.${fieldName}" has an invalid scale: expected an integer from 0 to precision (${precision}), got ${typeof scale === 'string' ? JSON.stringify(scale) : String(scale)}.`,
    )
  }
  return { precision, scale }
}

function decimalDefault(
  value: unknown,
  listKey: string,
  fieldName: string,
  precision: number,
  scale: number,
): ColumnDefaultDescriptor | undefined {
  const literal = literalDefault(value, listKey, fieldName)
  if (literal === undefined || literal.kind !== 'literal') return literal
  const text = String(literal.value).trim()
  const parts = decimalParts(text)
  let operand = `'${text.replace(/'/g, "''")}'`
  if (parts !== null) {
    const integer = parts[2].replace(/^0+(?=\d)/, '') || '0'
    const fraction = parts[3] ?? ''
    const magnitude = fraction === '' ? integer : `${integer}.${fraction}`
    if (parts[1] === '-') operand = `'-${magnitude}'`
    else operand = fraction === '' ? `(${magnitude})` : magnitude
  }
  return { kind: 'sql', expression: `${operand}::numeric(${precision},${scale})` }
}

type ScalarColumn = {
  type: ColumnTypeDescriptor
  nullable: boolean
  nativeType?: string
  map?: string
  isIndexed?: boolean | 'unique'
  default?: ColumnDefaultDescriptor
  enum?: { name: string; values: string[] }
}

function scalarColumn(fieldName: string, column: ScalarColumn): ContractFieldDescriptor {
  const descriptor: { kind: 'column' } & ContractColumnDescriptor = {
    kind: 'column',
    name: fieldName,
    type: column.type,
    nullable: column.nullable,
  }
  if (column.nativeType !== undefined) descriptor.nativeType = column.nativeType
  if (column.map !== undefined) descriptor.map = column.map
  if (column.isIndexed === 'unique') descriptor.unique = true
  if (column.isIndexed === true) descriptor.index = true
  if (column.default !== undefined) descriptor.default = column.default
  if (column.enum !== undefined) descriptor.enum = column.enum
  return descriptor
}

/**
 * Text field
 */
export function text<
  TTypeInfo extends import('../config/types.js').TypeInfo = import('../config/types.js').TypeInfo,
  TKey extends import('../config/types.js').FieldKeys<TTypeInfo['fields']> =
    import('../config/types.js').FieldKeys<TTypeInfo['fields']>,
>(options?: Omit<TextField<TTypeInfo, TKey>, 'type' | 'nullable'>): TextField<TTypeInfo, TKey> {
  const nullable = options?.db?.isNullable ?? !options?.validation?.isRequired
  const zodSchema = (fieldName: string, operation: 'create' | 'update') => {
    const validation = options?.validation
    const isRequired = validation?.isRequired
    const length = validation?.length
    const declaredMin = length?.min !== undefined && length.min > 0 ? length.min : undefined
    const minLength = declaredMin ?? 1

    const baseSchema = z.string({
      message: `${formatFieldName(fieldName)} must be text`,
    })

    const withMin =
      isRequired || declaredMin !== undefined
        ? baseSchema.min(minLength, {
            message:
              minLength > 1
                ? `${formatFieldName(fieldName)} must be at least ${minLength} characters`
                : `${formatFieldName(fieldName)} is required`,
          })
        : baseSchema

    const withMax =
      length?.max !== undefined
        ? withMin.max(length.max, {
            message: `${formatFieldName(fieldName)} must be at most ${length.max} characters`,
          })
        : withMin

    const notBlank = isRequired
      ? withMax.refine((value) => value.trim().length > 0, {
          message: `${formatFieldName(fieldName)} is required`,
        })
      : withMax
    const noNul = notBlank.refine(
      (value) => !value.includes('\u0000') && !hasLoneSurrogate(value),
      {
        message: `${formatFieldName(fieldName)} must not contain NUL or lone surrogate characters`,
      },
    )
    if (isRequired && operation === 'update') return noNul.optional()
    if (isRequired) return noNul
    return nullable ? noNul.optional().nullable() : noNul.optional()
  }

  return {
    type: 'text',
    ...options,
    nullable,
    getZodSchema: zodSchema,
    getContractField: (fieldName: string, listKey: string, config: OpenSaasConfig) => {
      // Keystone 6 gives every non-null text column an implicit empty-string
      // default; `db.keystoneCompat` mirrors that so a migrating project
      // reaches parity without hand-setting `defaultValue: ''`.
      //
      // A column default makes the field optional on `CreateInput`
      // (`RequiredCreateColumn`, `types/inputs.ts`), so the column may only
      // carry one where the create validator both accepts the omission it
      // fills and accepts `''` itself. Both are asked of the schema rather
      // than restated, so the column and the validator cannot drift apart —
      // and an implicit compat default reaches the same verdict as the
      // explicit `defaultValue: ''` that `applyCreateDefaults` fills.
      const createSchema = zodSchema(fieldName, 'create')
      const compatDefault =
        options?.defaultValue === undefined &&
        config.db.keystoneCompat === true &&
        !nullable &&
        createSchema.safeParse(undefined).success &&
        createSchema.safeParse('').success
      const defaultSource = compatDefault ? '' : options?.defaultValue
      return scalarColumn(fieldName, {
        type: pgType('text'),
        nullable,
        nativeType: options?.db?.nativeType,
        map: options?.db?.map,
        isIndexed: options?.isIndexed,
        default: literalDefault(defaultSource, listKey, fieldName),
      })
    },
    getFilterSpec: (fieldName: string): FilterSpec => ({
      operators: ['eq'],
      freeText: true,
      toCondition: (operator, value) =>
        operator === 'eq' ? { [fieldName]: { contains: value } } : null,
      empty: nullable
        ? { OR: [{ [fieldName]: { equals: null } }, { [fieldName]: { equals: '' } }] }
        : options?.validation?.isRequired
          ? undefined
          : { [fieldName]: { equals: '' } },
      suggestions: { valueSource: { kind: 'none' } },
    }),
  }
}

/**
 * Integer field
 */
export function integer<
  TTypeInfo extends import('../config/types.js').TypeInfo = import('../config/types.js').TypeInfo,
  TKey extends import('../config/types.js').FieldKeys<TTypeInfo['fields']> =
    import('../config/types.js').FieldKeys<TTypeInfo['fields']>,
>(
  options?: Omit<IntegerField<TTypeInfo, TKey>, 'type' | 'nullable'>,
): IntegerField<TTypeInfo, TKey> {
  return {
    type: 'integer',
    ...options,
    getZodSchema: (fieldName: string, operation: 'create' | 'update') => {
      const whole = z
        .number({ message: `${formatFieldName(fieldName)} must be a number` })
        .int({ message: `${formatFieldName(fieldName)} must be a whole number` })
      const baseSchema =
        options?.db?.nativeType === undefined
          ? whole
              .min(INT32_MIN, {
                message: `${formatFieldName(fieldName)} is below the 32-bit range`,
              })
              .max(INT32_MAX, {
                message: `${formatFieldName(fieldName)} is above the 32-bit range`,
              })
          : whole

      const withMin =
        options?.validation?.min !== undefined
          ? baseSchema.min(options.validation.min, {
              message: `${formatFieldName(fieldName)} must be at least ${options.validation.min}`,
            })
          : baseSchema

      const withMax =
        options?.validation?.max !== undefined
          ? withMin.max(options.validation.max, {
              message: `${formatFieldName(fieldName)} must be at most ${options.validation.max}`,
            })
          : withMin

      const isRequired = options?.validation?.isRequired
      if (isRequired && operation === 'update') return withMax.optional()
      if (isRequired) return withMax
      return (options?.db?.isNullable ?? !isRequired)
        ? withMax.optional().nullable()
        : withMax.optional()
    },
    getContractField: (fieldName: string, listKey: string) => {
      checkedDefault(
        options?.defaultValue,
        listKey,
        fieldName,
        'an integer within the 32-bit range',
        (value) =>
          typeof value === 'number' &&
          Number.isInteger(value) &&
          value >= -2147483648 &&
          value <= 2147483647,
      )
      return scalarColumn(fieldName, {
        type: pgType('int'),
        nullable: options?.db?.isNullable ?? !options?.validation?.isRequired,
        nativeType: options?.db?.nativeType,
        map: options?.db?.map,
        isIndexed: options?.isIndexed,
        default: literalDefault(options?.defaultValue, listKey, fieldName),
      })
    },
    // A non-integer token can't be interpreted, so it degrades to free text.
    getFilterSpec: (fieldName: string): FilterSpec => ({
      operators: COMPARISON_OPERATORS,
      toCondition: (operator, value) => {
        const trimmed = value.trim()
        if (!WHOLE_NUMBER_MATCH.test(trimmed)) return null
        const parsed = Number(trimmed)
        const bounds = integerFilterBounds(options?.db?.nativeType)
        if (parsed < bounds.min || parsed > bounds.max) return null
        return { [fieldName]: { [prismaComparisonKey(operator)]: parsed } }
      },
      empty: emptyWhenNullable(
        fieldName,
        options?.db?.isNullable ?? !options?.validation?.isRequired,
      ),
      suggestions: { valueSource: { kind: 'none' }, valueFormat: WHOLE_NUMBER },
    }),
  }
}

/**
 * Decimal field for precise numeric values (e.g., currency, measurements)
 *
 * **Features:**
 * - Stores decimal numbers with configurable precision and scale
 * - Read and write as a plain numeric-text string (e.g. `'19.99'`) — Prisma
 *   8's numeric codec is a branded `string`, never a `decimal.js` `Decimal`
 *   (ADR-0029's amendment), so full precision survives every boundary with
 *   no special handling
 * - Default precision: 18 digits, scale: 4 decimal places
 * - Validation for min/max values
 * - Optional database column mapping and nullability control
 * - Index support (boolean or 'unique')
 *
 * **Usage Example:**
 * ```typescript
 * // In opensaas.config.ts
 * fields: {
 *   price: decimal({
 *     precision: 10,
 *     scale: 2,
 *     validation: {
 *       isRequired: true,
 *       min: '0',
 *       max: '999999.99'
 *     }
 *   }),
 *   coordinates: decimal({
 *     precision: 18,
 *     scale: 8,
 *     db: { map: 'coord_value' }
 *   })
 * }
 *
 * // Creating with decimal values
 * const product = await context.db.Product.create({
 *   data: {
 *     price: '19.99', // Can use string
 *     // price: 19.99,  // or number
 *   }
 * })
 * ```
 *
 * @param options - Field configuration options
 * @returns Decimal field configuration
 */
export function decimal<
  TTypeInfo extends import('../config/types.js').TypeInfo = import('../config/types.js').TypeInfo,
  TKey extends import('../config/types.js').FieldKeys<TTypeInfo['fields']> =
    import('../config/types.js').FieldKeys<TTypeInfo['fields']>,
>(
  options?: Omit<DecimalField<TTypeInfo, TKey>, 'type' | 'nullable'>,
): DecimalField<TTypeInfo, TKey> {
  const precision = options?.precision ?? 18
  const scale = options?.scale ?? 4

  return {
    type: 'decimal',
    precision,
    scale,
    ...options,
    getZodSchema: (fieldName: string, operation: 'create' | 'update') => {
      const baseSchema = z.union(
        [
          z.string({
            message: `${formatFieldName(fieldName)} must be a decimal value (string or number)`,
          }),
          z.number({
            message: `${formatFieldName(fieldName)} must be a decimal value (string or number)`,
          }),
        ],
        {
          message: `${formatFieldName(fieldName)} must be a decimal value`,
        },
      )

      let schema = baseSchema.refine((val) => fitsDecimal(val, precision, scale), {
        message: `${formatFieldName(fieldName)} must be a finite number with at most ${precision - scale} integer digits`,
      })

      if (options?.validation?.min !== undefined) {
        const minValue = parseFloat(options.validation.min)
        schema = schema.refine(
          (val) => {
            const numVal = typeof val === 'string' ? parseFloat(val) : val
            return !isNaN(numVal) && numVal >= minValue
          },
          {
            message: `${formatFieldName(fieldName)} must be at least ${options.validation.min}`,
          },
        )
      }

      if (options?.validation?.max !== undefined) {
        const maxValue = parseFloat(options.validation.max)
        schema = schema.refine(
          (val) => {
            const numVal = typeof val === 'string' ? parseFloat(val) : val
            return !isNaN(numVal) && numVal <= maxValue
          },
          {
            message: `${formatFieldName(fieldName)} must be at most ${options.validation.max}`,
          },
        )
      }

      const isRequired = options?.validation?.isRequired
      if (isRequired && operation === 'update') return schema.optional()
      if (isRequired) return schema
      return (options?.db?.isNullable ?? !isRequired)
        ? schema.optional().nullable()
        : schema.optional()
    },
    getContractField: (fieldName: string, listKey: string) => {
      const size = checkedDecimalSize(
        options?.precision ?? 18,
        options?.scale ?? 4,
        listKey,
        fieldName,
      )
      checkedDefault(
        options?.defaultValue,
        listKey,
        fieldName,
        `a finite number or numeric string with at most ${size.precision - size.scale} integer digits`,
        (value) => fitsDecimal(value, size.precision, size.scale),
      )
      return scalarColumn(fieldName, {
        type: pgType('decimal', [size.precision, size.scale]),
        nullable: options?.db?.isNullable ?? !options?.validation?.isRequired,
        nativeType: options?.db?.nativeType,
        map: options?.db?.map,
        isIndexed: options?.isIndexed,
        default: decimalDefault(
          options?.defaultValue,
          listKey,
          fieldName,
          size.precision,
          size.scale,
        ),
      })
    },
    // Decimals compare like integers, but the value stays a string so full
    // precision survives the filter. A non-numeric value degrades to free text.
    getFilterSpec: (fieldName: string): FilterSpec => ({
      operators: COMPARISON_OPERATORS,
      toCondition: (operator, value) => {
        const trimmed = value.trim()
        if (!DECIMAL_VALUE_MATCH.test(trimmed)) return null
        return { [fieldName]: { [prismaComparisonKey(operator)]: trimmed } }
      },
      empty: emptyWhenNullable(
        fieldName,
        options?.db?.isNullable ?? !options?.validation?.isRequired,
      ),
      suggestions: { valueSource: { kind: 'none' }, valueFormat: DECIMAL_VALUE },
    }),
  }
}

/**
 * 64-bit integer field for values that overflow `integer()`'s 32-bit `Int`
 * (e.g. a millisecond epoch). Prisma `BigInt`, TypeScript `bigint`.
 *
 * Accepts `bigint`, an integer `number`, or a numeric `string` on write and
 * always coerces to `bigint`. A `number` above `Number.MAX_SAFE_INTEGER` is
 * rejected rather than coerced — it has already lost precision before this
 * field sees it, so accepting it would reintroduce the exact defect this
 * field exists to prevent. Pass a `bigint` or a string for values beyond that
 * range.
 *
 * Wire representation (ADR-0029): `bigint` in application code, a decimal
 * string over MCP.
 */
export function bigInt<
  TTypeInfo extends import('../config/types.js').TypeInfo = import('../config/types.js').TypeInfo,
  TKey extends import('../config/types.js').FieldKeys<TTypeInfo['fields']> =
    import('../config/types.js').FieldKeys<TTypeInfo['fields']>,
>(options?: Omit<BigIntField<TTypeInfo, TKey>, 'type' | 'nullable'>): BigIntField<TTypeInfo, TKey> {
  return {
    type: 'bigInt',
    ...options,
    getZodSchema: (fieldName: string, operation: 'create' | 'update') => {
      const validation = options?.validation
      const isRequired = validation?.isRequired

      const coerced = z
        .union([z.bigint(), z.number(), z.string()], {
          message: `${formatFieldName(fieldName)} must be a bigint, an integer number, or a numeric string`,
        })
        .transform((val, ctx) => {
          if (typeof val === 'bigint') return val

          if (typeof val === 'number') {
            if (!Number.isInteger(val)) {
              ctx.addIssue(`${formatFieldName(fieldName)} must be an integer`)
              return z.NEVER
            }
            if (!Number.isSafeInteger(val)) {
              ctx.addIssue(
                `${formatFieldName(fieldName)} exceeds Number.MAX_SAFE_INTEGER — pass a bigint or a numeric string instead`,
              )
              return z.NEVER
            }
            return BigInt(val)
          }

          const trimmed = val.trim()
          if (!/^-?\d+$/.test(trimmed)) {
            ctx.addIssue(`${formatFieldName(fieldName)} must be an integer`)
            return z.NEVER
          }
          return BigInt(trimmed)
        })

      let schema = coerced.refine((val) => val >= INT64_MIN && val <= INT64_MAX, {
        message: `${formatFieldName(fieldName)} is outside the 64-bit range`,
      })

      if (validation?.min !== undefined) {
        const min = validation.min
        schema = schema.refine((val) => val >= min, {
          message: `${formatFieldName(fieldName)} must be at least ${min}`,
        })
      }

      if (validation?.max !== undefined) {
        const max = validation.max
        schema = schema.refine((val) => val <= max, {
          message: `${formatFieldName(fieldName)} must be at most ${max}`,
        })
      }

      if (isRequired && operation === 'update') return schema.optional()
      if (isRequired) return schema
      return (options?.db?.isNullable ?? !isRequired)
        ? schema.optional().nullable()
        : schema.optional()
    },
    getContractField: (fieldName: string, listKey: string) => {
      const defaultValue = options?.defaultValue
      checkedDefault(
        defaultValue,
        listKey,
        fieldName,
        'an integer number, a bigint, or a string of base-10 integer digits',
        isBigIntDefault,
      )
      return scalarColumn(fieldName, {
        type: pgType('bigint'),
        nullable: options?.db?.isNullable ?? !options?.validation?.isRequired,
        nativeType: options?.db?.nativeType,
        map: options?.db?.map,
        isIndexed: options?.isIndexed,
        default: literalDefault(
          typeof defaultValue === 'bigint' || typeof defaultValue === 'number'
            ? defaultValue.toString()
            : defaultValue,
          listKey,
          fieldName,
        ),
      })
    },
    // A non-integer token degrades to free text.
    getFilterSpec: (fieldName: string): FilterSpec => ({
      operators: COMPARISON_OPERATORS,
      toCondition: (operator, value) => {
        const trimmed = value.trim()
        if (!WHOLE_NUMBER_MATCH.test(trimmed)) return null
        const parsed = BigInt(trimmed)
        if (parsed < INT64_MIN || parsed > INT64_MAX) return null
        return { [fieldName]: { [prismaComparisonKey(operator)]: parsed } }
      },
      empty: emptyWhenNullable(
        fieldName,
        options?.db?.isNullable ?? !options?.validation?.isRequired,
      ),
      suggestions: { valueSource: { kind: 'none' }, valueFormat: WHOLE_NUMBER },
    }),
  }
}

/**
 * Checkbox (boolean) field
 */
export function checkbox<
  TTypeInfo extends import('../config/types.js').TypeInfo = import('../config/types.js').TypeInfo,
  TKey extends import('../config/types.js').FieldKeys<TTypeInfo['fields']> =
    import('../config/types.js').FieldKeys<TTypeInfo['fields']>,
>(
  options?: Omit<CheckboxField<TTypeInfo, TKey>, 'type' | 'nullable'>,
): CheckboxField<TTypeInfo, TKey> {
  return {
    type: 'checkbox',
    ...options,
    defaultValue: options?.defaultValue ?? false,
    getZodSchema: (fieldName: string) => {
      const schema = z
        .boolean({ message: `${formatFieldName(fieldName)} must be true or false` })
        .optional()
      return options?.db?.isNullable === true ? schema.nullable() : schema
    },
    getContractField: (fieldName: string, listKey: string) => {
      checkedDefault(
        options?.defaultValue,
        listKey,
        fieldName,
        'a boolean',
        (value) => typeof value === 'boolean',
      )
      return scalarColumn(fieldName, {
        type: pgType('boolean'),
        nullable: options?.db?.isNullable === true,
        map: options?.db?.map,
        default: literalDefault(options?.defaultValue ?? false, listKey, fieldName),
      })
    },
    // Anything other than true/false degrades to free text.
    getFilterSpec: (fieldName: string): FilterSpec => ({
      operators: ['eq'],
      toCondition: (operator, value) => {
        if (operator !== 'eq') return null
        const normalized = value.trim().toLowerCase()
        if (normalized === 'true') return { [fieldName]: { equals: true } }
        if (normalized === 'false') return { [fieldName]: { equals: false } }
        return null
      },
      empty: emptyWhenNullable(fieldName, options?.db?.isNullable === true),
      suggestions: {
        valueSource: {
          kind: 'enum',
          options: [
            { value: 'true', label: 'True' },
            { value: 'false', label: 'False' },
          ],
        },
      },
    }),
  }
}

export function isZonelessNativeType(nativeType: string | undefined): boolean {
  return nativeType !== undefined && /^timestamp\s*(\(|$)/i.test(nativeType.trim())
}

/**
 * Timestamp (DateTime) field
 */
export function timestamp<
  TTypeInfo extends import('../config/types.js').TypeInfo = import('../config/types.js').TypeInfo,
  TKey extends import('../config/types.js').FieldKeys<TTypeInfo['fields']> =
    import('../config/types.js').FieldKeys<TTypeInfo['fields']>,
>(
  options?: Omit<TimestampField<TTypeInfo, TKey>, 'type' | 'nullable'>,
): TimestampField<TTypeInfo, TKey> {
  const defaultValue = options?.defaultValue
  const hasDefaultNow =
    typeof defaultValue === 'object' &&
    defaultValue !== null &&
    'kind' in defaultValue &&
    defaultValue.kind === 'now'
  const nullable = options?.db?.isNullable ?? !hasDefaultNow
  return {
    type: 'timestamp',
    ...options,
    getZodSchema: (_fieldName, _operation, defaults) => {
      const zoneless = isZonelessNativeType(
        options?.db?.nativeType ?? defaults?.timestampNativeType,
      )
      return z
        .union([z.date(), z.iso.datetime(zoneless ? { local: true } : { offset: true })])
        .optional()
        .nullable()
    },
    getContractField: (fieldName: string) => {
      return scalarColumn(fieldName, {
        type: pgType('dateTime'),
        nullable,
        nativeType: options?.db?.nativeType,
        map: options?.db?.map,
        isIndexed: options?.isIndexed,
        default: hasDefaultNow ? { kind: 'now' } : undefined,
      })
    },
    // An unparseable date degrades to free text. `eq` and `lte` on a date-only `YYYY-MM-DD` value cover that whole UTC day.
    getFilterSpec: (fieldName: string): FilterSpec => ({
      operators: COMPARISON_OPERATORS,
      toCondition: (operator, value) => {
        const typed = value.trim()
        const date = new Date(typed)
        if (Number.isNaN(date.getTime())) return null
        if (DATE_VALUE_MATCH.test(typed) && date.toISOString().startsWith(typed)) {
          const next = new Date(date.getTime() + 86_400_000)
          if (operator === 'eq') return { [fieldName]: { gte: date, lt: next } }
          if (operator === 'lte') return { [fieldName]: { lt: next } }
        }
        return { [fieldName]: { [prismaComparisonKey(operator)]: date } }
      },
      empty: emptyWhenNullable(fieldName, nullable),
      suggestions: { valueSource: { kind: 'none' }, datePicker: 'instant' },
    }),
  }
}

/**
 * Calendar Day field - date only (no time) in ISO8601 format
 *
 * Mirrors Keystone's `CalendarDay` scalar: the wire format through
 * `context.db.*` is a `YYYY-MM-DD` **string** in both directions (read and
 * write). The field's TypeScript type — entity, `CreateInput`, and
 * `UpdateInput` — is `string`, so passing a `Date` is a compile-time error.
 *
 * **Features:**
 * - Stores date values only (no time component)
 * - PostgreSQL: a native `date` column bound to a string codec, so the value
 *   in flight is a `YYYY-MM-DD` string on both sides of the driver
 * - **Writes:** pass a `YYYY-MM-DD` string (the declared type) straight
 *   through to the column. A malformed string is rejected at runtime by
 *   validation (a `ValidationError`). Genuine compile-time rejection of a
 *   `Date` at the `context.db` call site is tracked in #599.
 * - **Reads:** always return a `YYYY-MM-DD` string. A `resolveOutput`
 *   transform normalises the column's value — ordinarily already a string,
 *   but tolerant of a `Date` from a differently-configured column — using its
 *   UTC components so the result never drifts a day in a non-UTC timezone.
 * - Optional validation for required fields
 * - Database column mapping and nullability control
 * - Index support (boolean or 'unique')
 *
 * **Usage Example:**
 * ```typescript
 * // In opensaas.config.ts
 * fields: {
 *   birthDate: calendarDay({
 *     validation: { isRequired: true }
 *   }),
 *   startDate: calendarDay({
 *     defaultValue: '2025-01-01',
 *     db: { map: 'start_date' }
 *   }),
 *   endDate: calendarDay({
 *     isIndexed: true
 *   })
 * }
 *
 * // Creating with date values — pass YYYY-MM-DD strings (NOT Date objects)
 * const event = await context.db.Event.create({
 *   data: {
 *     startDate: '2025-01-15',
 *     endDate: '2025-01-20'
 *   }
 * })
 *
 * // Reading — values come back as YYYY-MM-DD strings
 * const e = await context.db.Event.where({ id }).first()
 * e?.startDate // => '2025-01-15' (a string, not a Date)
 * ```
 *
 * @param options - Field configuration options
 * @returns Calendar Day field configuration
 */
export function calendarDay<
  TTypeInfo extends import('../config/types.js').TypeInfo = import('../config/types.js').TypeInfo,
  TKey extends import('../config/types.js').FieldKeys<TTypeInfo['fields']> =
    import('../config/types.js').FieldKeys<TTypeInfo['fields']>,
>(
  options?: Omit<CalendarDayField<TTypeInfo, TKey>, 'type' | 'nullable'>,
): CalendarDayField<TTypeInfo, TKey> {
  return {
    type: 'calendarDay',
    outputType: 'string',
    inputType: 'string',
    ...options,
    hooks: {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Field builder hooks must be generic
      resolveOutput: ({ value }: { value: any }) => formatCalendarDay(value),
      ...options?.hooks,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Hook object needs type assertion for field builder
    } as any,
    getZodSchema: (fieldName: string, operation: 'create' | 'update') => {
      const validation = options?.validation
      const isRequired = validation?.isRequired

      const dateSchema = z
        .string({
          message: `${formatFieldName(fieldName)} must be a valid date in ISO8601 format (YYYY-MM-DD)`,
        })
        .regex(/^\d{4}-\d{2}-\d{2}$/, {
          message: `${formatFieldName(fieldName)} must be in YYYY-MM-DD format`,
        })
        .refine(isCalendarDate, {
          message: `${formatFieldName(fieldName)} must be a real calendar date in YYYY-MM-DD format`,
        })

      if (isRequired && operation === 'create') {
        return dateSchema
      } else if (isRequired && operation === 'update') {
        return dateSchema.optional()
      } else {
        return (options?.db?.isNullable ?? !isRequired)
          ? dateSchema.optional().nullable()
          : dateSchema.optional()
      }
    },
    getContractField: (fieldName: string, listKey: string) => {
      checkedDefault(
        options?.defaultValue,
        listKey,
        fieldName,
        'a valid YYYY-MM-DD calendar date',
        isCalendarDate,
      )
      return scalarColumn(fieldName, {
        type: pgType('dateTime'),
        nativeType: 'date',
        nullable: options?.db?.isNullable ?? !options?.validation?.isRequired,
        map: options?.db?.map,
        isIndexed: options?.isIndexed,
        default: literalDefault(options?.defaultValue, listKey, fieldName),
      })
    },
    // Calendar days compare on the `YYYY-MM-DD` value itself — the column's
    // string codec passes it straight to the driver, so a Date built here
    // would hit the same local-timezone drift the write path had (#1437). A
    // malformed value, including a day the month does not have (e.g.
    // '2025-02-31'), degrades to free text instead of
    // reaching Postgres as an invalid date literal.
    getFilterSpec: (fieldName: string): FilterSpec => ({
      operators: COMPARISON_OPERATORS,
      toCondition: (operator, value) => {
        const trimmed = value.trim()
        if (!DATE_VALUE_MATCH.test(trimmed) || !isCalendarDate(trimmed)) return null
        return { [fieldName]: { [prismaComparisonKey(operator)]: trimmed } }
      },
      empty: emptyWhenNullable(
        fieldName,
        options?.db?.isNullable ?? !options?.validation?.isRequired,
      ),
      suggestions: { valueSource: { kind: 'none' }, valueFormat: DATE_VALUE, datePicker: 'day' },
    }),
  }
}

/**
 * Format a stored calendar-day value to a `YYYY-MM-DD` string.
 *
 * Handles the value being a `Date` (Postgres/MySQL `@db.Date`), an already
 * formatted string (SQLite TEXT fallback), or null/undefined. Dates are
 * formatted from their UTC components so the result never drifts a day in
 * non-UTC timezones.
 */
function formatCalendarDay(value: unknown): string | null | undefined {
  if (value === null || value === undefined) {
    return value as null | undefined
  }

  if (value instanceof Date) {
    // toISOString() is UTC; the YYYY-MM-DD prefix is timezone-safe.
    return value.toISOString().slice(0, 10)
  }

  if (typeof value === 'string') {
    // SQLite stores DateTime as TEXT. The value may already be YYYY-MM-DD or a
    // full ISO timestamp — take the date-only prefix either way.
    return value.slice(0, 10)
  }

  // Any other shape is unexpected for a @db.Date column; surface it untouched
  // by returning undefined so callers see the field as absent rather than wrong.
  return undefined
}

/**
 * Password field (automatically hashed using bcrypt)
 *
 * **Security Features:**
 * - Passwords are automatically hashed during create/update operations
 * - Uses bcrypt with cost factor 10 (good balance of security and performance)
 * - Already-hashed passwords are not re-hashed (idempotent)
 * - Password values in query results include a `compare()` method for authentication
 *
 * **Usage Example:**
 * ```typescript
 * // In opensaas.config.ts
 * fields: {
 *   password: password({
 *     validation: { isRequired: true }
 *   })
 * }
 *
 * // Creating a user - password is automatically hashed
 * const user = await context.db.User.create({
 *   data: {
 *     email: 'user@example.com',
 *     password: 'plaintextPassword' // Automatically hashed before storage
 *   }
 * })
 *
 * // Authenticating - use the compare() method
 * const user = await context.db.User.where({ email: 'user@example.com' }).first()
 *
 * if (user && await user.password.compare('plaintextPassword')) {
 *   // Password is correct - login successful
 * }
 * ```
 *
 * **Important Notes:**
 * - Password field values are redacted to `{ isSet: boolean }` on serialization
 *   (`JSON.stringify`, the admin UI). Field-level `read` access is not denied by
 *   default — configure `access.field.read` if the raw value should never reach
 *   `context.db` callers at all.
 * - Always use the `compare()` method to verify passwords - never compare strings directly
 * - The password field value has type `HashedPassword` which extends string with compare()
 * - Empty strings and undefined values are skipped (not hashed) to allow partial updates
 *
 * **Implementation Details:**
 * - Uses field-level hooks (`resolveInput` and `resolveOutput`) for automatic transformations
 * - The hashing happens via `hooks.resolveInput` during create/update operations
 * - The wrapping happens via `hooks.resolveOutput` during read operations
 * - This pattern allows third-party field types to define their own transformations
 *
 * @param options - Field configuration options
 * @returns Password field configuration
 */
export function password<
  TTypeInfo extends import('../config/types.js').TypeInfo,
  TKey extends import('../config/types.js').FieldKeys<TTypeInfo['fields']> =
    import('../config/types.js').FieldKeys<TTypeInfo['fields']>,
>(
  options?: Omit<PasswordField<TTypeInfo, TKey>, 'type' | 'nullable'>,
): PasswordField<TTypeInfo, TKey> {
  return {
    type: 'password',
    outputType: "import('@opensaas/stack-core/internal').HashedPassword",
    ...options,
    isFilterable: false,
    ui: {
      ...options?.ui,
      // Excluded from default admin table columns (issue #1018) — declared
      // via the flag rather than matched by field type/name, so an app can
      // still opt a real password field back in with `ui.listView.defaultColumn: true`.
      listView: {
        defaultColumn: false,
        ...options?.ui?.listView,
      },
      valueForClientSerialization: ({ value }) => ({ isSet: !!value }),
    },
    hooks: {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Field builder hooks must be generic
      resolveInput: async ({ inputData, fieldKey }: { inputData: any; fieldKey: string }) => {
        const inputValue = inputData[fieldKey]
        if (inputValue === undefined || inputValue === null) {
          return inputValue
        }

        if (typeof inputValue !== 'string' || inputValue.length === 0) {
          return inputValue
        }

        // Idempotent: skip re-hashing a value that's already a hash.
        if (isHashedPassword(inputValue)) {
          return inputValue
        }

        return (await hashPassword(inputValue)).toString()
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Field builder hooks must be generic
      resolveOutput: ({ value }: { value: any }) => {
        if (typeof value === 'string' && value.length > 0) {
          return new HashedPassword(value)
        }
        return undefined
      },
      ...options?.hooks,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Hook object needs type assertion for field builder
    } as any,
    getZodSchema: (fieldName: string, operation: 'create' | 'update') => {
      const validation = options?.validation
      const isRequired = validation?.isRequired

      if (isRequired && operation === 'create') {
        return z
          .string({
            message: `${formatFieldName(fieldName)} is required`,
          })
          .min(1, {
            message: `${formatFieldName(fieldName)} is required`,
          })
      } else if (isRequired && operation === 'update') {
        return z
          .string()
          .min(1, {
            message: `${formatFieldName(fieldName)} is required`,
          })
          .optional()
      } else {
        return z
          .string({
            message: `${formatFieldName(fieldName)} must be text`,
          })
          .optional()
          .nullable()
      }
    },
    getContractField: (fieldName: string) =>
      scalarColumn(fieldName, {
        type: pgType('text'),
        nullable: options?.db?.isNullable ?? !options?.validation?.isRequired,
        nativeType: options?.db?.nativeType,
        map: options?.db?.map,
      }),
  }
}

/**
 * Valid Prisma enum value pattern: starts with a letter, followed by letters, digits, or underscores
 */
const PRISMA_ENUM_VALUE_PATTERN = /^[A-Za-z][A-Za-z0-9_]*$/

/**
 * Select field (enum-like)
 */
export function select<
  TTypeInfo extends import('../config/types.js').TypeInfo = import('../config/types.js').TypeInfo,
  TKey extends import('../config/types.js').FieldKeys<TTypeInfo['fields']> =
    import('../config/types.js').FieldKeys<TTypeInfo['fields']>,
>(options: Omit<SelectField<TTypeInfo, TKey>, 'type' | 'nullable'>): SelectField<TTypeInfo, TKey> {
  if (!options.options || options.options.length === 0) {
    throw new Error('Select field must have at least one option')
  }

  const isNativeEnum = options.db?.type === 'enum'

  if (isNativeEnum) {
    const invalidValues = options.options
      .map((opt) => opt.value)
      .filter((value) => !PRISMA_ENUM_VALUE_PATTERN.test(value))

    if (invalidValues.length > 0) {
      throw new Error(
        `Enum select field values must be valid Prisma identifiers (letters, numbers, and underscores, starting with a letter). Invalid values: ${invalidValues.join(', ')}`,
      )
    }
  }

  const unionType = options.options.map((opt) => quoteStringLiteral(opt.value)).join(' | ')
  const nullable =
    options.db?.isNullable ??
    (!options.validation?.isRequired && options.defaultValue === undefined)

  return {
    type: 'select',
    outputType: unionType,
    inputType: unionType,
    ...options,
    nullable,
    getZodSchema: (fieldName: string, operation: 'create' | 'update') => {
      const values = options.options.map((opt) => opt.value)
      let schema: z.ZodTypeAny = z.enum(values as [string, ...string[]], {
        message: `${formatFieldName(fieldName)} must be one of: ${values.join(', ')}`,
      })

      if (options.validation?.isRequired) {
        if (operation === 'update') schema = schema.optional()
      } else {
        schema = nullable ? schema.optional().nullable() : schema.optional()
      }

      return schema
    },
    getContractField: (fieldName: string, listName: string) => {
      if (!isNativeEnum) {
        return scalarColumn(fieldName, {
          type: pgType('text'),
          nullable,
          map: options.db?.map,
          isIndexed: options.isIndexed,
          default: literalDefault(options.defaultValue, listName, fieldName),
        })
      }
      const capitalizedField = fieldName.charAt(0).toUpperCase() + fieldName.slice(1)
      return scalarColumn(fieldName, {
        type: pgType('enum'),
        nullable,
        map: options.db?.map,
        isIndexed: options.isIndexed,
        default: literalDefault(options.defaultValue, listName, fieldName),
        enum: {
          name: options.db?.enumName ?? `${listName}${capitalizedField}`,
          values: options.options.map((opt) => opt.value),
        },
      })
    },
    // Selects filter by equality against their enumerated options. The token
    // value is matched (case-insensitively) against option value or label and
    // resolved to the canonical stored value; an unknown option degrades to
    // free text.
    getFilterSpec: (fieldName: string): FilterSpec => ({
      operators: ['eq'],
      toCondition: (operator, value) => {
        if (operator !== 'eq') return null
        const needle = value.trim().toLowerCase()
        const match = options.options.find(
          (opt) => opt.value.toLowerCase() === needle || opt.label.toLowerCase() === needle,
        )
        if (!match) return null
        return { [fieldName]: { equals: match.value } }
      },
      empty: emptyWhenNullable(fieldName, nullable),
      suggestions: {
        valueSource: {
          kind: 'enum',
          options: options.options.map((opt) => ({ value: opt.value, label: opt.label })),
        },
      },
    }),
  }
}

/**
 * Parse a relationship ref into its target list and optional target field.
 * Supports both 'ListName.fieldName' (bidirectional) and 'ListName' (list-only) formats.
 */
function parseRelationshipRef(ref: string): { list: string; field?: string } {
  const parts = ref.split('.')
  if (parts.length === 1) {
    const list = parts[0]
    if (!list) {
      throw new Error(`Invalid relationship ref: ${ref}`)
    }
    return { list }
  } else if (parts.length === 2) {
    const [list, field] = parts
    if (!list || !field) {
      throw new Error(`Invalid relationship ref: ${ref}`)
    }
    return { list, field }
  } else {
    throw new Error(`Invalid relationship ref: ${ref}`)
  }
}

/** Narrow a field config to the relationship variant. */
export function isRelationshipField(field: FieldConfig | undefined): field is RelationshipField {
  return field?.type === 'relationship'
}

/**
 * Whether a field is a to-many relationship — the only field kind that
 * carries a relationship count (a to-one relationship has at most one
 * related row).
 */
export function isToManyRelationshipField(field: FieldConfig | undefined): boolean {
  return (
    field?.type === 'relationship' &&
    'many' in field &&
    field.many === true &&
    'ref' in field &&
    typeof field.ref === 'string' &&
    field.ref.length > 0
  )
}

/**
 * Whether `field` declares one end of a one-to-one: a bidirectional ref with
 * `many: false` on both ends. A list-only ref is never one-to-one. Throws
 * when the ref's target list or field does not exist or is not a
 * relationship.
 */
export function isOneToOneRelationship<
  TTypeInfo extends import('../config/types.js').TypeInfo,
  TKey extends import('../config/types.js').FieldKeys<TTypeInfo['fields']> =
    import('../config/types.js').FieldKeys<TTypeInfo['fields']>,
>(fieldName: string, field: RelationshipField<TTypeInfo, TKey>, config: OpenSaasConfig): boolean {
  const { list: targetList, field: targetField } = parseRelationshipRef(field.ref)
  if (!targetField) {
    return false
  }

  if (field.many) {
    return false
  }

  const targetListConfig = config.lists[targetList]
  if (!targetListConfig) {
    throw new Error(`Referenced list "${targetList}" not found in config`)
  }

  const targetFieldConfig = targetListConfig.fields[targetField]
  if (!targetFieldConfig) {
    throw new Error(
      `Referenced field "${targetList}.${targetField}" not found. If you want a one-sided relationship, use ref: "${targetList}" instead of ref: "${targetList}.${targetField}"`,
    )
  }
  if (targetFieldConfig.type !== 'relationship') {
    throw new Error(`Referenced field "${targetList}.${targetField}" is not a relationship field`)
  }

  return !(targetFieldConfig as RelationshipField).many
}

/**
 * Whether `field` claims the foreign key column of its one-to-one with
 * `db.foreignKey: true`. The `{ map }` form renames the column without
 * claiming it.
 */
export function claimsForeignKey<
  TTypeInfo extends import('../config/types.js').TypeInfo,
  TKey extends import('../config/types.js').FieldKeys<TTypeInfo['fields']> =
    import('../config/types.js').FieldKeys<TTypeInfo['fields']>,
>(field: RelationshipField<TTypeInfo, TKey>): boolean {
  return field.db?.foreignKey === true
}

/**
 * Whether `field`'s side of its relationship owns the foreign key column: a
 * list-only ref or the to-one side of a one-to-many always does; the to-many
 * side never does; on a one-to-one the end that claims it with
 * `db.foreignKey: true` does, else the alphabetically smaller list name, else
 * (self-referential) the alphabetically smaller field name (ADR-0064).
 * Throws when both ends claim it.
 */
export function shouldHaveForeignKey<
  TTypeInfo extends import('../config/types.js').TypeInfo,
  TKey extends import('../config/types.js').FieldKeys<TTypeInfo['fields']> =
    import('../config/types.js').FieldKeys<TTypeInfo['fields']>,
>(
  listKey: string,
  fieldName: string,
  field: RelationshipField<TTypeInfo, TKey>,
  config: OpenSaasConfig,
): boolean {
  const { list: targetList, field: targetField } = parseRelationshipRef(field.ref)
  if (!targetField) {
    return true
  }

  if (field.many) {
    return false
  }

  const isOneToOne = isOneToOneRelationship(fieldName, field, config)
  if (!isOneToOne) {
    return true
  }

  const targetListConfig = config.lists[targetList]!
  const targetFieldConfig = targetListConfig.fields[targetField] as RelationshipField

  const thisSideClaims = claimsForeignKey(field)
  const otherSideClaims = claimsForeignKey(targetFieldConfig)

  if (thisSideClaims && otherSideClaims) {
    throw new Error(
      `Invalid one-to-one relationship: both "${listKey}.${fieldName}" and "${targetList}.${targetField}" have db.foreignKey set to true. Only one side can store the foreign key.`,
    )
  }

  if (thisSideClaims) {
    return true
  }

  if (otherSideClaims) {
    return false
  }

  // Default: the alphabetically "smaller" list name gets the foreign key
  const comparison = listKey.localeCompare(targetList)
  if (comparison !== 0) {
    return comparison < 0
  }

  // Self-referential: use field name ordering
  return fieldName.localeCompare(targetField) < 0
}

/**
 * The name Prisma generation synthesizes for the back-relation a list-only
 * `ref` (`ref: 'ListName'`, no target field) creates on its target model —
 * Prisma requires an opposite field, and the config never declares one.
 */
export function getSyntheticFieldName(listKey: string, fieldName: string): string {
  return `from_${listKey}_${fieldName}`
}

function nullableOnNonOwningSideMessage(
  listKey: string,
  fieldName: string,
  targetList: string,
  targetField: string | undefined,
): string {
  return (
    `db.isNullable can only be used on the foreign-key-owning side of a relationship. ` +
    `"${listKey}.${fieldName}" does not own the foreign key for this one-to-one relationship — ` +
    `set db.isNullable on "${targetList}.${targetField}" instead, or make this side own the ` +
    `foreign key via db.foreignKey.`
  )
}

function getContractRelation<
  TTypeInfo extends import('../config/types.js').TypeInfo,
  TKey extends import('../config/types.js').FieldKeys<TTypeInfo['fields']> =
    import('../config/types.js').FieldKeys<TTypeInfo['fields']>,
>(
  field: RelationshipField<TTypeInfo, TKey>,
  fieldName: string,
  listKey: string,
  config: OpenSaasConfig,
): ContractRelationDescriptor {
  const { list: target, field: targetField } = parseRelationshipRef(field.ref)
  const inverse = targetField
    ? { field: targetField, synthetic: false }
    : { field: getSyntheticFieldName(listKey, fieldName), synthetic: true }

  if (field.many) {
    return { kind: 'relation', target, inverse, many: true }
  }

  if (!shouldHaveForeignKey(listKey, fieldName, field, config)) {
    if (field.db?.isNullable === false) {
      throw new Error(nullableOnNonOwningSideMessage(listKey, fieldName, target, targetField))
    }
    return { kind: 'relation', target, inverse, many: false }
  }

  const explicitMap = typeof field.db?.foreignKey === 'object' ? field.db.foreignKey.map : undefined
  const foreignKey: ContractForeignKeyDescriptor = {
    name: `${fieldName}Id`,
    ...(explicitMap !== undefined ? { map: explicitMap } : {}),
    nullable: field.db?.isNullable ?? true,
    unique: field.isIndexed === 'unique' || isOneToOneRelationship(fieldName, field, config),
    index: field.isIndexed === undefined || field.isIndexed === true,
    references: { list: target, field: 'id' },
  }

  return { kind: 'relation', target, inverse, many: false, foreignKey }
}

/**
 * Relationship field
 */
export function relationship<
  TTypeInfo extends import('../config/types.js').TypeInfo = import('../config/types.js').TypeInfo,
  TKey extends import('../config/types.js').FieldKeys<TTypeInfo['fields']> =
    import('../config/types.js').FieldKeys<TTypeInfo['fields']>,
>(
  options: Omit<RelationshipField<TTypeInfo, TKey>, 'type' | 'nullable'>,
): RelationshipField<TTypeInfo, TKey> {
  if (!options.ref) {
    throw new Error('Relationship field must have a ref')
  }

  const refParts = options.ref.split('.')
  if (refParts.length !== 1 && refParts.length !== 2) {
    throw new Error(
      `Invalid relationship ref format: "${options.ref}". Expected format: "ListName.fieldName" or "ListName"`,
    )
  }

  if (options.db?.foreignKey !== undefined) {
    if (options.many) {
      throw new Error(
        'db.foreignKey can only be used on single relationships (many: false or undefined). ' +
          'Many-side of a relationship never stores the foreign key.',
      )
    }

    if (refParts.length === 1 && typeof options.db.foreignKey === 'boolean') {
      throw new Error(
        'db.foreignKey cannot be a boolean on list-only refs (ref: "ListName"). ' +
          'List-only refs always create foreign keys automatically, so the ownership sense of ' +
          'db.foreignKey is meaningless here. Use db.foreignKey: { map: "columnName" } to rename ' +
          'the foreign key column instead.',
      )
    }
  }

  if (options.db?.isNullable !== undefined && options.many) {
    throw new Error(
      'db.isNullable can only be used on single relationships (many: false or undefined). ' +
        'Many-side of a relationship has no foreign key column to make non-nullable.',
    )
  }

  const field: RelationshipField<TTypeInfo, TKey> = {
    type: 'relationship',
    ...options,
  }

  field.getContractField = (fieldName: string, listKey: string, config: OpenSaasConfig) =>
    getContractRelation(field, fieldName, listKey, config)

  // Relationships filter differently by cardinality (issue #732, ADR-0055):
  //  • to-one filters by the related Item's label — `author:"Ada Lovelace"`
  //    becomes a `some` over the target list's Label field. Prisma 8 has no
  //    to-one predicate form: every relation predicate is an EXISTS, and its
  //    accessor is the same for both cardinalities. `author:#id` matches the
  //    related record by its id, through the same relation predicate.
  //  • to-many filters by PRESENCE. Prisma 8 cannot compare a relation count
  //    in a `where`, so `orders:0` is `none`, `orders:>0`/`orders:>=1` are
  //    `some`, and any other comparison degrades to free text.
  // The mapper stays pure in both cases (no DB lookup); the engine ANDs the
  // related list's own `query` access inside the EXISTS when it lowers this.
  field.getFilterSpec = (
    _fieldName: string,
    _listKey: string,
    config: OpenSaasConfig,
  ): FilterSpec | undefined => {
    const { list: targetList } = parseRelationshipRef(field.ref)
    const relatedListConfig = config.lists[targetList]
    if (!relatedListConfig) return undefined

    if (field.many === true) {
      return {
        operators: ['eq', 'gt', 'gte'],
        toCondition: (operator, value) => {
          if (!PRESENCE_COUNT_MATCH(operator, value.trim())) return null
          if (operator === 'eq') return { [_fieldName]: { none: {} } }
          if (operator === 'gt' || operator === 'gte') return { [_fieldName]: { some: {} } }
          return null
        },
        negation: 'redundant',
        suggestions: { valueSource: { kind: 'none' }, valueFormat: PRESENCE_COUNT },
      }
    }

    const labelField = getLabelFieldName(relatedListConfig)
    const labelFieldConfig = relatedListConfig.fields[labelField]
    // `contains` only runs against a real text column (ADR-0055's `ilike`
    // accessor). That rules out: a list with no `name`/`title`/`ui.labelField`,
    // which resolves to `id` — a field absent from `fields` entirely, since
    // it's never user-declared; a virtual label field, which has no backing
    // column at all; and a non-text label (`ui.labelField` may point at an
    // integer, checkbox, select, etc.). None of these is filterable (#1359).
    if (labelFieldConfig?.type !== 'text' || labelFieldConfig.virtual === true) return undefined

    const canBeEmpty =
      !shouldHaveForeignKey(_listKey, _fieldName, field, config) || field.db?.isNullable !== false

    return {
      operators: ['eq'],
      toCondition: (operator, value) => {
        if (operator !== 'eq') return null
        return { [_fieldName]: { some: { [labelField]: { contains: value } } } }
      },
      toIdCondition: (id) => {
        const parsed = parseListId(config, targetList, id)
        return parsed.ok ? { [_fieldName]: { some: { id: { equals: parsed.value } } } } : null
      },
      empty: canBeEmpty ? { [_fieldName]: { none: {} } } : undefined,
      negation: 'includesEmpty',
      suggestions: { valueSource: { kind: 'relationship', listKey: targetList, many: false } },
    }
  }

  return field
}

/**
 * JSON field for storing arbitrary JSON data
 *
 * **Features:**
 * - Stores any valid JSON data (objects, arrays, primitives)
 * - Stored as JSON type in database (PostgreSQL/MySQL) or TEXT in SQLite
 * - Optional validation for required fields
 * - UI options for formatting and display
 *
 * **Usage Example:**
 * ```typescript
 * // In opensaas.config.ts
 * fields: {
 *   metadata: json({
 *     validation: { isRequired: false },
 *     ui: {
 *       placeholder: 'Enter JSON data...',
 *       rows: 10,
 *       formatted: true
 *     }
 *   }),
 *   settings: json({
 *     validation: { isRequired: true }
 *   })
 * }
 *
 * // Creating with JSON data
 * const item = await context.db.Item.create({
 *   data: {
 *     metadata: { key: 'value', nested: { data: [1, 2, 3] } }
 *   }
 * })
 *
 * // Querying returns parsed JSON
 * const item = await context.db.Item.where({ id: '...' }).first()
 * console.log(item.metadata.key) // 'value'
 * ```
 *
 * @param options - Field configuration options
 * @returns JSON field configuration
 */
export function json<
  TTypeInfo extends import('../config/types.js').TypeInfo = import('../config/types.js').TypeInfo,
  TKey extends import('../config/types.js').FieldKeys<TTypeInfo['fields']> =
    import('../config/types.js').FieldKeys<TTypeInfo['fields']>,
>(options?: Omit<JsonField<TTypeInfo, TKey>, 'type' | 'nullable'>): JsonField<TTypeInfo, TKey> {
  const nullable = options?.db?.isNullable ?? !options?.validation?.isRequired

  return {
    type: 'json',
    ...options,
    nullable,
    getZodSchema: (fieldName: string, operation: 'create' | 'update') => {
      const validation = options?.validation
      const isRequired = validation?.isRequired

      const baseSchema = z
        .unknown()
        .refine((value) => !exceedsDepth(value), {
          message: `${formatFieldName(fieldName)} must be nested at most ${JSON_MAX_DEPTH} levels deep`,
        })
        .refine((value) => !hasNul(value), {
          message: `${formatFieldName(fieldName)} must not contain NUL or lone surrogate characters`,
        })

      if (isRequired && operation === 'create') {
        // Required in create mode: a value must be provided and it must be
        // non-null (issue #604 — a required json field means non-null). A bare
        // z.unknown() is treated as optional inside z.object(), so an omitted
        // key would silently pass; the refinement makes the key genuinely
        // required by rejecting undefined (which also covers an absent key) and
        // rejecting a present null, while still accepting any other present
        // JSON value (object, array, primitive, including falsy 0/""/false).
        return baseSchema.refine((value) => value !== undefined && value !== null, {
          message: `${formatFieldName(fieldName)} is required`,
        })
      } else if (isRequired || !nullable) {
        // Omitted keys still pass (issue #570 — partial updates may leave the
        // field untouched, and a NOT NULL column may carry a default), but a
        // present null is rejected (issue #604 — required json means non-null).
        // The `.refine()` runs before `.optional()` short-circuits on undefined:
        // absent/undefined passes, a present null is rejected, and other present
        // values pass.
        return baseSchema
          .refine((value) => value !== null, {
            message: `${formatFieldName(fieldName)} is required`,
          })
          .optional()
      } else {
        return baseSchema.optional().nullable()
      }
    },
    getContractField: (fieldName: string, listKey: string) =>
      scalarColumn(fieldName, {
        type: pgType('jsonb'),
        nullable,
        nativeType: options?.db?.nativeType,
        map: options?.db?.map,
        default: literalDefault(options?.defaultValue, listKey, fieldName),
      }),
  }
}

/**
 * Convert a TypeDescriptor to a TypeScript type string
 * Handles three formats:
 * 1. Primitive string: 'string', 'number', 'boolean' -> returned as-is
 * 2. Import string: "import('decimal.js').Decimal" -> returned as-is
 * 3. Type object: { value: Decimal, from: 'decimal.js' } -> "import('decimal.js').Decimal"
 */
export function typeDescriptorToTypeString(
  descriptor: import('../config/types.js').TypeDescriptor,
): string {
  if (typeof descriptor === 'string') {
    return descriptor
  }

  const typeName = descriptor.name || descriptor.value.name

  const from = descriptor.from
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/[\n\r\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)
  return `import('${from}').${typeName}`
}

/**
 * Virtual field - not stored in database, computed via hooks
 *
 * **Features:**
 * - Does not create a column in the database
 * - Uses resolveOutput hook to compute value from other fields
 * - Optionally uses resolveInput hook for write side effects (e.g., sync to external API)
 * - Only computed when explicitly selected/included in queries
 * - Supports both read and write operations via hooks
 * - Supports custom scalar types (e.g., Decimal) for financial precision
 *
 * **Usage Examples:**
 * ```typescript
 * // Read-only computed field with primitive type
 * fields: {
 *   firstName: text(),
 *   lastName: text(),
 *   fullName: virtual({
 *     type: 'string',
 *     needs: ['firstName', 'lastName'],
 *     hooks: {
 *       resolveOutput: ({ item }) => `${item.firstName} ${item.lastName}`
 *     }
 *   })
 * }
 *
 * // Custom scalar type using import string
 * fields: {
 *   totalPrice: virtual({
 *     type: "import('decimal.js').Decimal",
 *     needs: ['price', 'quantity'],
 *     hooks: {
 *       resolveOutput: ({ item }) => new Decimal(item.price).times(item.quantity)
 *     }
 *   })
 * }
 *
 * // Custom scalar type using type descriptor (recommended)
 * import Decimal from 'decimal.js'
 *
 * fields: {
 *   totalPrice: virtual({
 *     type: { value: Decimal, from: 'decimal.js' },
 *     needs: ['price', 'quantity'],
 *     hooks: {
 *       resolveOutput: ({ item }) => new Decimal(item.price).times(item.quantity)
 *     }
 *   })
 * }
 *
 * // Write side effects (e.g., sync to external API)
 * fields: {
 *   externalSync: virtual({
 *     type: 'boolean',
 *     hooks: {
 *       resolveInput: async ({ item }) => {
 *         await syncToExternalAPI(item)
 *         return undefined // Don't store anything
 *       },
 *       resolveOutput: () => true
 *     }
 *   })
 * }
 * ```
 *
 * **Requirements:**
 * - Must provide `type` (TypeScript type string, import string, or type descriptor)
 * - Must provide `resolveOutput` hook (for reads)
 * - Optional `resolveInput` hook (for write side effects)
 *
 * @param options - Virtual field configuration
 * @returns Virtual field configuration
 */
export function virtual<
  TTypeInfo extends import('../config/types.js').TypeInfo,
  TKey extends import('../config/types.js').FieldKeys<TTypeInfo['fields']> =
    import('../config/types.js').FieldKeys<TTypeInfo['fields']>,
>(
  options: Omit<VirtualField<TTypeInfo, TKey>, 'virtual' | 'outputType' | 'type'> & {
    type: import('../config/types.js').TypeDescriptor
  },
): VirtualField<TTypeInfo, TKey> {
  if (!options.hooks?.resolveOutput) {
    throw new Error(
      'Virtual fields must provide a resolveOutput hook to compute their value. ' +
        'Example: hooks: { resolveOutput: ({ item }) => computeValue(item) }',
    )
  }

  const outputType = typeDescriptorToTypeString(options.type)

  const { type: _, ...rest } = options

  return {
    type: 'virtual',
    virtual: true,
    outputType,
    ...rest,
    getContractField: () => ({ kind: 'computed' }),
    // Virtual fields don't accept database input, so validation always fails.
    getZodSchema: () => {
      return z.never()
    },
  }
}
