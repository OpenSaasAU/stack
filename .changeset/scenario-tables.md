---
'@opensaas/stack-core': minor
'@opensaas/stack-cli': minor
---

Add scenario tables: state a business rule as every combination of who acts and what is true, and run all of them on the app's real code

`defineScenarios` and `runScenarios` are in `@opensaas/stack-core/scenarios`. A combination that no row covers, or that two rows cover, fails and is named:

```typescript
export const cancelling = defineScenarios({
  name: 'Cancelling a booking',
  action: 'cancels the booking',
  people: ['member', 'signed out'],
  facts: { starts: ['today', 'tomorrow'] },
  outcomes: ['cancelled', 'refused'],
  rows: [
    { when: { person: 'member', starts: 'tomorrow' }, then: 'cancelled' },
    { when: { person: 'member', starts: 'today' }, then: 'refused' },
    { when: { person: 'signed out' }, then: 'refused' },
  ],
})

test('cancelling a booking', () =>
  runScenarios(cancelling, async ({ person, starts }) => {
    const after = await cancelAs(person, await bookingStarting(starts))
    return after === null ? 'refused' : 'cancelled'
  }))
```

Two commands work with a store that keeps the tables people accepted:

- `opensaas graph publish --scenarios '**/*.scenarios.ts' --scenario-results <folder>` sends the tables and how their cases went. Set `OPENSAAS_SCENARIO_RESULTS` to that folder when the tests run. Without the flag, the payload is unchanged.
- `opensaas scenarios check '**/*.scenarios.ts' --out comment.md --status status.json` asks whether a pull request changes an accepted table, and writes the old and new outcomes with a link to accept them. It reads `OPENSAAS_SCENARIOS_URL` and `OPENSAAS_SCENARIOS_TOKEN`.

See the [Scenario Tables guide](https://stack.opensaas.au/docs/how-to/scenarios).
