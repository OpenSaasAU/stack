import type { ComponentType } from 'react'
import type { SerializableFieldConfig } from '../../lib/serializeFieldConfig.js'
import { TextCell } from './TextCell.js'
import { IntegerCell } from './IntegerCell.js'
import { CheckboxCell } from './CheckboxCell.js'
import { SelectCell } from './SelectCell.js'
import { TimestampCell } from './TimestampCell.js'
import { CalendarDayCell } from './CalendarDayCell.js'
import { RelationshipCell } from './RelationshipCell.js'
import { PasswordCell } from './PasswordCell.js'
import { JsonCell } from './JsonCell.js'
import { ImageCell } from './ImageCell.js'
import { FileCell } from './FileCell.js'

/**
 * A field's resolved value as a Cell renders it: a JSON-safe scalar, a
 * `bigint` (an integer/bigInt/decimal value survives the client JSON
 * round-trip as one), a plain object or array (a relationship's `{ id, label
 * }` ref, a `json()` payload, or a virtual field's own custom TypeScript type
 * — CLAUDE.md's "Virtual Fields with Custom Scalar Types" can return any class
 * instance an npm package exports, e.g. `Decimal`), or an absent value.
 */
export type CellValue = string | number | boolean | bigint | object | null | undefined

/**
 * Props every Cell component receives — the list-table rendering of one
 * field's value (see `CONTEXT.md` — "Cell"). Kept serialisable so Cells stay
 * drop-in for the server-driven list view.
 */
export type CellComponentProps = {
  /** The access-filtered field value for this row. */
  value: CellValue
  /** Serialised config for this column's field — drives options, ref, etc. */
  field: SerializableFieldConfig
  /** Raw field/column key. */
  fieldName: string
  /** Admin base path, used by relationship Cells to build links. */
  basePath?: string
  /**
   * Where the value links, when the list view resolves a link for it: a to-many
   * count's matching rows on the other list.
   */
  href?: string
}

/**
 * A Cell component. Unlike form-field components (which have per-type prop
 * shapes and so widen to `ComponentType<any>` in their registry), every Cell
 * shares one prop contract, so this stays strongly typed.
 */
export type CellComponent = ComponentType<CellComponentProps>

/**
 * Registry mapping field types to their default Cell components. Mirrors
 * `fieldComponentRegistry` for form fields; extend it with
 * {@link registerCellComponent} exactly the same way a third-party field
 * registers its form component.
 */
const cellComponentRegistry: Record<string, CellComponent> = {
  text: TextCell,
  integer: IntegerCell,
  // Renders identically to `integer` — `String(value)` needs no numeric-type
  // branching, and after the server/client JSON round-trip (`jsonSafeClone`)
  // the value here is a real `bigint`.
  bigInt: IntegerCell,
  // `decimal()`'s value is already a plain numeric-text string (Prisma 8's
  // `pg/numeric@1` codec, never a `decimal.js` `Decimal`), so `String(value)`
  // is a no-op and the same Cell applies unchanged.
  decimal: IntegerCell,
  checkbox: CheckboxCell,
  select: SelectCell,
  timestamp: TimestampCell,
  calendarDay: CalendarDayCell,
  relationship: RelationshipCell,
  password: PasswordCell,
  json: JsonCell,
  image: ImageCell,
  file: FileCell,
}

/**
 * The admin UI's own Cells that render no anchor of their own, so a row title
 * may wrap them in a link. {@link registerCellComponent} never adds to it.
 */
export const anchorFreeCellComponents: ReadonlySet<CellComponent> = Object.freeze(
  new Set<CellComponent>([
    TextCell,
    IntegerCell,
    CheckboxCell,
    SelectCell,
    TimestampCell,
    CalendarDayCell,
    PasswordCell,
    JsonCell,
    ImageCell,
    FileCell,
  ]),
)

/**
 * Register a default Cell component for a field type. A third-party field
 * package calls this to make its values render correctly in tables, exactly as
 * it calls `registerFieldComponent` for its form component.
 */
export function registerCellComponent(fieldType: string, component: CellComponent): void {
  cellComponentRegistry[fieldType] = component
}

/** Cell component registered for `fieldType`, or `undefined` (the caller falls back to plain text). */
export function getCellComponent(fieldType: string): CellComponent | undefined {
  return cellComponentRegistry[fieldType]
}

export { cellComponentRegistry }
