import { config, list } from '@opensaas/stack-core'
import { select, text } from '@opensaas/stack-core/fields'

export const BOOKING_STATES = [
  { value: 'held', label: 'Held' },
  { value: 'confirmed', label: 'Confirmed' },
] as const

export default config({
  db: { provider: 'postgresql' },
  lists: {
    Booking: list({
      fields: {
        holder: text(),
        note: text(),
        state: select({ options: [...BOOKING_STATES] }),
      },
      access: {
        operation: {
          query: () => true,
          update: ({ session }) =>
            session ? { holder: { equals: session.userId }, state: { equals: 'held' } } : false,
        },
      },
    }),
  },
})
