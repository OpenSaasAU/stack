export function untypedRule<TArgs>(
  rule: (args: TArgs) => boolean | null | undefined,
): (args: TArgs) => boolean
export function untypedRule<TArgs>(
  rule: (args: TArgs) => boolean | null | undefined,
): (args: TArgs) => boolean | null | undefined {
  return rule
}
