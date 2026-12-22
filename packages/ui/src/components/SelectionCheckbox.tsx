import * as React from 'react'
import * as CheckboxPrimitive from '@radix-ui/react-checkbox'
import { Check, Minus } from 'lucide-react'

/** A table's row-selection checkbox: a 16px box inside a 24px target (WCAG 2.5.8). */
export function SelectionCheckbox(props: React.ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className="group/checkbox relative -mx-1 inline-flex size-6 shrink-0 items-center justify-center align-middle outline-none disabled:cursor-not-allowed disabled:opacity-50 max-md:after:absolute max-md:after:-inset-[5px]"
      {...props}
    >
      <span className="flex size-4 items-center justify-center rounded-sm border border-primary ring-offset-background transition-[color,box-shadow] group-focus-visible/checkbox:ring-2 group-focus-visible/checkbox:ring-ring group-focus-visible/checkbox:ring-offset-2 group-data-[state=checked]/checkbox:bg-primary group-data-[state=checked]/checkbox:text-primary-foreground">
        <CheckboxPrimitive.Indicator data-slot="checkbox-indicator">
          {props.checked === 'indeterminate' ? (
            <Minus className="size-3.5" aria-hidden="true" />
          ) : (
            <Check className="size-3.5" aria-hidden="true" />
          )}
        </CheckboxPrimitive.Indicator>
      </span>
    </CheckboxPrimitive.Root>
  )
}
