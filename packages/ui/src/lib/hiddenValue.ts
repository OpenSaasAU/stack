/**
 * What the admin sends the browser in place of a value the session may not
 * read. It says nothing about whether the field holds anything.
 */
export interface HiddenValue {
  hiddenFromSession: true
}

export const HIDDEN_VALUE: HiddenValue = Object.freeze({ hiddenFromSession: true })

export const HIDDEN_VALUE_TEXT = "You can't view this value"

/**
 * Whether `value` stands for one the session may not read, as
 * `serializeItemForForm` sends it.
 */
export function isHiddenValue(value: unknown): value is HiddenValue {
  return (
    typeof value === 'object' &&
    value !== null &&
    'hiddenFromSession' in value &&
    value.hiddenFromSession === true &&
    Object.keys(value).length === 1
  )
}
