# Scenario Tables

A **scenario table** states one business rule as every combination of who acts and what is true, with the outcome each must have. The stack runs all of them on your app's real code. A person who doesn't read code can agree to the table, and a case nobody thought of fails by name instead of staying untested.

## Write a table

Give a table a file of its own, so a tool can read it without running a test:

```typescript
// scenarios/cancelling.scenarios.ts
import { defineScenarios } from '@opensaas/stack-core/scenarios'

export const cancelling = defineScenarios({
  name: 'Cancelling a booking',
  action: 'cancels the booking',
  people: ['member', 'another member', 'signed out'],
  facts: { starts: ['today', 'tomorrow', 'next week'] },
  outcomes: ['cancelled', 'refused'],
  rows: [
    { when: { person: 'member', starts: ['tomorrow', 'next week'] }, then: 'cancelled' },
    { when: { person: 'member', starts: 'today' }, then: 'refused' },
    { when: { person: ['another member', 'signed out'] }, then: 'refused' },
  ],
})
```

- `facts` holds everything the outcome depends on besides the person, each with every value it can have.
- A row's `when` takes one value, several, or leaves a fact out to mean any. `person` is one of its keys.
- Every combination must match exactly one row. `defineScenarios` throws naming each combination that no row covers, or that several do.
- A misspelt person, fact, value or outcome doesn't compile.
- A person or value can be `{ value, label }`, so readers see other words than the code uses. A `select` field's own `options` fit: declare them `as const`, pass the same constant to the field and to the table, and a new option fails until a row covers it.
- `factLabels` gives a fact the name a reader sees when its key reads badly: `factLabels: { movedTo: 'New stage' }`. A fact left out keeps its key.
- A table holds at most 1,000 combinations. Split a larger rule into tables that each leave out the facts that don't matter to them.

## Run it

`runScenarios` calls your function once for each combination, one at a time. Set the case up, do the action the way the app does it, and return the outcome you saw:

```typescript
// scenarios/cancelling.test.ts
import { afterAll, beforeAll, test } from 'vitest'
import { runScenarios } from '@opensaas/stack-core/scenarios'
import { createTestDatabase, type TestDatabase } from '@opensaas/stack-core/testing'
import config from '../opensaas.config'
import { cancelling } from './cancelling.scenarios'
import { bookingStarting, sessions } from './setup'

let database: TestDatabase

beforeAll(async () => {
  database = await createTestDatabase(await config)
})
afterAll(() => database.close())

test('cancelling a booking', () =>
  runScenarios(cancelling, async ({ person, starts }) => {
    const booking = await bookingStarting(database, starts)
    const context = database.context(sessions[person])
    const after = await context.db.Booking.update({
      where: { id: booking.id },
      data: { status: 'cancelled' },
    })
    return after === null ? 'refused' : 'cancelled'
  }))
```

A denied write returns `null`, so read the result. The action can be anything the app does: a `context.db` call, a procedure or a server function. That is how one table can prove a rule that lives in a hook as well as one in list access.

The test fails listing every case that disagrees:

```text
Cancelling a booking: 1 of 9 cases disagree
- member, today: expected refused, but it was cancelled.
```

An error your function throws fails the test and names the case. It never counts as an outcome, so a broken setup can't pass as `refused`. When the app refuses by throwing, catch that one error class and return the outcome; `scenarios/posts.test.ts` in `examples/starter-auth` does so for a `validate` hook.

A table with many cases can outlast your test runner's timeout. Raise it for that test.

## What a table can't tell you

- **Whether the setup is right.** The function that sets up a case is ordinary code. If it builds the wrong booking for `today`, the case can still pass, so review that function as closely as the table.
- **What happens on another day.** A table should give the same answer whenever it runs. Pin the clock where a rule reads it.
- **How a person reaches a row.** A table says who may, not by which list. A rule that reads the database can declare that with `withRoutes`, and [`checkRoutes`](/docs/concepts/access-control#4-test-access-control) tests it.

## Agree to a table outside the code

`scenarioFingerprint(table)` is a hash of what the table says: its name, its action, and each combination with its outcome, labels included. Regrouping or reordering rows keeps it. Changing an outcome, a value, a label or the name of a fact changes it. A table that names no fact keeps the fingerprint it had before `factLabels` existed. A store can keep the fingerprint a person agreed to and notice when the code asks for something else.

The CLI has two commands for such a store. Its [README](https://github.com/OpenSaasAU/stack/blob/main/packages/cli/README.md) has the options and what each one sends:

- `opensaas graph publish --scenarios` sends your tables, and how their cases went, with your code graph.
- `opensaas scenarios check` asks whether a pull request changes a table someone agreed to, and writes a comment and a status saying so.

### What the check can't stop

`opensaas scenarios check` runs the pull request's own code: its table files, its dependencies and, on GitHub, its copy of the workflow. It catches a rule changed by mistake. It does not stop someone who means to get past it, because their pull request can change what the check does. Read these edits closely, whatever the status says:

- **The workflow that runs the check**, or another workflow that may write statuses. It can set the status itself, narrow the glob, or stop running the command.
- **A table file that does more than state a table.** Loading the file runs it, with the store's token in the environment.
- **`package.json`, the lockfile and install scripts.** They decide which CLI runs, and an install script runs before it.
- **The test that runs a table, and its setup.** The check runs no case. A test that is deleted, skipped or sets up the wrong case leaves the table unchanged and proves nothing.
- **The rule's own code.** An unchanged table says only that the agreed words are the same. Whether the app still follows them is for the tests to show.

On GitHub, a `CODEOWNERS` entry for the workflow folder, the `*.scenarios.ts` files and their tests asks the right person for that review, and a branch rule can require it. Give the store's token no more access than the check needs.
