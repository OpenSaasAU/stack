# @opensaas/stack-cli

Command-line tools for OpenSaas Stack - code generation and development utilities.

## Installation

```bash
pnpm add -D @opensaas/stack-cli
```

## Commands

The CLI carries `generate`, `init`, `dev` and `migrate`, plus the command groups
`db`, `graph`, `scenarios` and `mcp`. `migrate` is a single command with options, not a group — it has
no subcommands.

### `opensaas generate`

Generate the schema contract and TypeScript types from your
`opensaas.config.ts`.

```bash
opensaas generate
```

**What it does:**

1. Reads `opensaas.config.ts` from the current directory
2. Writes `prisma/contract.ts`, the contract module
3. Shells to `prisma contract emit`, which writes `prisma/contract.json` and
   `prisma/contract.d.ts` — the artifacts the runtime executes
4. Writes the generated bundle: `.opensaas/types.ts`, `.opensaas/context.ts`,
   `.opensaas/lists.ts`, `.opensaas/tables.ts`, `.opensaas/plugin-types.ts`
5. Writes `prisma.config.ts` at the project root
6. Seeds an Extension contract space under `migrations/` for every extension
   pack the config declares

**Example package.json script:**

```json
{
  "scripts": {
    "generate": "opensaas generate"
  }
}
```

### `opensaas dev`

Start the Dev database, generate, reconcile the schema, and run the app. This is
the whole local loop in one process.

```bash
opensaas dev
```

Pass your own app command after `--` to run something other than `next dev`:

```bash
opensaas dev -- vite dev
```

The loop owns the Dev database's data directory, the staged generation and the
app child, so it is the only thing holding a connection. Leave it running while
you work.

### `opensaas db update`

Apply the staged schema change through the running `opensaas dev` loop — what
`pnpm db:update` points at.

```bash
opensaas db update
```

The command opens **no connection of its own**: it hands the request to the
running loop and exits non-zero when none is listening. A destructive change
needs consent: the loop prints the plan with a plan id, and `--plan` names it.
The loop applies it only if the plan it computes now still has that id, and
supplies Prisma's own consent for the database it is connected to:

```bash
opensaas db update --plan <id>
```

Renaming a field plans as a drop and an add, which loses its data. The loop
prints a command that keeps it, using the same `--rename` as `opensaas db plan`:

```bash
opensaas db update --plan <id> --rename Product.stock:Product.quantity
```

`db` carries `update` and `plan` (see "Preparing a production migration"
below). There is no `opensaas db migrate` — production applies committed
migrations with the Prisma CLI (`prisma db migrate`).

**What it does:**

1. Sends one reconcile request to the `opensaas dev` loop already running
2. Exits — non-zero if no loop is listening, or if the change needs a
   `--plan <id>` it was not given, or one that no longer matches

It is not a watcher and it does not stay resident: the watching, regenerating
and Ctrl+C-until-stopped behaviour all belong to [`opensaas dev`](#opensaas-dev),
which must already be running for this command to have anything to talk to.

**Example package.json scripts:**

```json
{
  "scripts": {
    "dev": "opensaas dev",
    "db:update": "opensaas db update"
  }
}
```

### `opensaas init`

Create a new OpenSaas Stack project.

**Note:** This command delegates to `create-opensaas-app` for scaffolding. It's kept for backwards compatibility.

```bash
npx @opensaas/stack-cli init my-project
```

**Recommended:** Use `npm create opensaas-app` instead:

```bash
npm create opensaas-app@latest my-project
```

**Options:**

- `project-name` - Name of your project (lowercase, numbers, hyphens only)
- `--with-auth` - Include Better-auth integration

**Examples:**

```bash
# Basic project
npx @opensaas/stack-cli init my-app

# With authentication
npx @opensaas/stack-cli init my-app --with-auth
```

**What happens:**

This command runs `npx create-opensaas-app@latest` with the provided arguments. See the [create-opensaas-app package](../create-opensaas-app) for full details.

**After init:**

```bash
cd my-project
pnpm install
pnpm dev
```

`pnpm dev` starts the Dev database, generates, reconciles the schema and runs
the app. Nothing needs creating first.

### `opensaas migrate`

Migrate an existing Prisma, KeystoneJS, or Next.js project to OpenSaas Stack.

```bash
opensaas migrate [options]
```

**Options:**

- `--with-ai` - Enable AI-guided migration with Claude Code
- `--type <type>` - Force project type detection (prisma, nextjs, keystone)

**What it does:**

1. Detects project type (Prisma, KeystoneJS, Next.js)
2. Analyzes schema and counts models
3. With `--with-ai`: Sets up Claude Code integration
4. Provides next steps for migration

**Examples:**

```bash
# Basic migration analysis
opensaas migrate

# AI-guided migration (recommended)
opensaas migrate --with-ai

# Force project type
opensaas migrate --type prisma --with-ai
```

**AI-Assisted Migration (with --with-ai):**

```
🚀 OpenSaas Stack Migration

✔ Detected: prisma, nextjs
✔ Found 8 models
   ├─ User (6 fields)
   ├─ Post (10 fields)
   ├─ Comment (5 fields)
   └─ ...
✔ Claude Code ready
   ├─ Created .claude directory
   ├─ Generated migration assistant
   └─ Registered MCP server

✅ Analysis complete!

🤖 Next Steps:

   1. Open this project in Claude Code
   2. Ask: "Help me migrate to OpenSaas Stack"
   3. Follow the interactive wizard
```

**After running:**

1. Open project in Claude Code
2. Ask: "Help me migrate to OpenSaas Stack"
3. Answer wizard questions about:
   - Database configuration
   - Authentication needs
   - Access control patterns
   - Admin UI preferences
4. Claude generates `opensaas.config.ts`
5. Install dependencies and run `opensaas generate`

**Manual Migration:**

Without `--with-ai`, the command provides project analysis and you create the config manually.

**See also:** [Migration Guide](https://stack.opensaas.au/docs/how-to/migrate-from-keystone)

### `opensaas graph index`

Write a repository's module and import graph as JSON: every source file, and an edge
for every import, re-export, `require` and dynamic `import()` between them.

```bash
opensaas graph index . --out graph.json
```

Each edge names what it imports in `names` and says in `typeOnly` whether the compiler
erases it. `import { a, type B } from './x'` gives two edges, a runtime one naming `a`
and a type-only one naming `B`. `import('./x').T` and JSDoc imports are not recorded.
A graph file written before `typeOnly` existed reads as all runtime.

### `opensaas graph run`

Run pattern modules over a graph written by `opensaas graph index`, and exit 1
when any pattern reports a violation.

```bash
opensaas graph index . --out graph.json
opensaas graph run graph.json patterns
```

Each violation is one line at column 0, so `grep '^VIOLATION'` finds every one:

```text
client-builtins: 1 exemplar, 1 violation
  A client module reaches no Node builtin
VIOLATION [client-builtins] apps/web/src/main.ts: reaches builtin node:fs
  -> libs/kit/src/index.ts
  -> node:fs
```

Every pattern's `query` gets the same frozen copy of the graph, so no pattern can
change what a later one sees. A pattern that tries to throws, and the error names
its file.

`graph.edges` and `graph.edgesFrom(file)` hold runtime imports only, so a boundary
pattern never reports an `import type`. A pattern that needs type-only imports too reads
`graph.allEdges` and `graph.allEdgesFrom(file)`, and tells them apart by `typeOnly`.

A `query` may also return `guards`: the modules the pattern guards, so a results
store can tell a file that imports one, or is about to, that the pattern applies.
A guard is `{ file }`, `{ under: 'dir/' }`, `{ package }` or `{ packageScope }`,
with optional `names` to count only imports of those names (a `*` import always
counts):

```ts
return { exemplars, violations, guards: [{ packageScope: '@sentry' }] }
```

### `opensaas graph diff`

Run one set of pattern modules over a base graph and a head graph, and print as
markdown only the violations the head adds, ready to post as a pull request
comment. Violations do not fail it.

```bash
opensaas graph index . --out head.json
git checkout --detach "$BASE_SHA"
opensaas graph index . --out base.json
opensaas graph diff base.json head.json patterns --out comment.md
```

Use the head's patterns for both graphs, so a pattern the change adds or edits
reports only what the change itself breaks. A violation is new when no violation
of the same pattern on the base has the same file and reason. The first line is
`<!-- opensaas-graph-diff -->`, so a workflow can find and update its own comment.

### `opensaas graph access`

Ask every access rule in `opensaas.config.ts` about each kind of person your app
has, and write the answers as JSON. It runs the rules, so it sees through helpers,
plugins and `ownedBy`, and it needs no database: a connection the config or a rule
tries to open is refused.

List the people in a module of your own. `session` is what your rules receive, so give
it every key they read, and `null` for someone signed out:

```typescript
import type { AccessPerson } from '@opensaas/stack-cli/graph'

const people: AccessPerson[] = [
  {
    name: 'Editor',
    description: 'Signed in and may publish',
    session: { userId: '<me>', role: 'editor' },
  },
  { name: 'Visitor', description: 'Signed out', session: null },
]

export default people
```

```bash
opensaas graph access access-people.ts --out access.json
```

Run it where `opensaas.config.ts` is. Without `--out` it prints to stdout, after anything the config itself logs there. The file is an
`AccessReport` from `@opensaas/stack-cli/graph`:

```json
{
  "version": 1,
  "people": [{ "name": "Editor", "description": "Signed in and may publish" }],
  "answers": [
    {
      "list": "Post",
      "field": null,
      "operation": "update",
      "person": "Editor",
      "answer": "filter",
      "filter": { "authorId": { "equals": "<me>" } },
      "routes": [{ "steps": [{ "list": "Post" }], "declared": false }]
    }
  ]
}
```

There is one entry for each list's `query`, `create`, `update` and `delete` and each
person, then one for each `read`, `create` and `update` rule a field declares.

| `answer`     | Meaning                                                                                      |
| ------------ | -------------------------------------------------------------------------------------------- |
| `yes`, `no`  | The rule answered for every row                                                              |
| `filter`     | Only the rows `filter` matches                                                               |
| `no rule`    | The list declares no rule for the operation, so it is denied                                 |
| `needs data` | The rule cannot be answered in general, or failed. `reason` says why, and nothing is guessed |

#### How a person gets there

`routes` says how the person reaches the rows, one entry for each way in. `steps` runs from the
person to the answer's own list. A comment you may read because you wrote its post is reached
through `Post`, and `through` names the field that points back to it:

```json
{
  "steps": [{ "list": "Post" }, { "list": "Comment", "through": "post" }],
  "declared": false
}
```

A route starts at the list whose filter compares a column with a value from the person's session.
Every value in the session counts, a role or a small number too, so a filter that compares a column
with one of those publishes a route. An empty `routes` means the rows are limited but tied to nobody, such as published ones. A
`filter` answer always has `routes`; a `yes`, a `no` and a `create` never do.

A rule that loads ids from the database is `needs data` and shows no route. Say how the person
gets in with `withRoutes` from `@opensaas/stack-core`, and the answer carries your routes with
`"declared": true`:

```typescript
query: withRoutes(
  async ({ session, context }) => ({ postId: { in: await myPostIds(session, context) } }),
  ({ session }) => (session ? [{ post: { some: { authorId: { equals: session.userId } } } }] : []),
)
```

A declared route never decides access. It gets the session alone, and one that reads anything else,
throws or holds a filter with no value stops the command and names the rule. Return `[]` for a
person it doesn't describe. Test it with
[`checkRoutes`](https://stack.opensaas.au/docs/concepts/access-control#4-test-access-control), which
fails when it and the real rule disagree.

Three limits to know when reading it:

- **A rule that looks at the row, the input or the database is `needs data`**, even if it
  catches the failure and answers anyway. So is one that throws, does not settle within a second,
  or returns something the stack refuses, such as a filter with an undefined value.
- **A `yes` on a list can still be narrowed by a field rule**, which is why field rules are
  listed. A field with no entry has no rule. Hooks are not run or reported.
- **The filter holds the session values the rule used.** Write placeholders such as `<me>`
  in the people file, not a real person's ids.

The same code gives the same bytes on any day and in any time zone. The command always runs in
UTC, whatever `TZ` says. Rules run under fixed clocks, and a date that
moves is written relative to the run: `now-14d`, or `today-14d` when it falls on a day or a
whole minute, counted from midnight UTC. A fixed date stays an ISO string. A rule whose
yes or no depends on the date is `needs data`.

A rule sees the `actor` you write in the session as it is. In a request, only a host such as
the MCP endpoint can set it.

### `opensaas graph publish`

Run pattern modules over a graph written by `opensaas graph index`, and POST the
results and the graph to a results store with `Authorization: Bearer <token>`.
Violations alone do not fail it.

```bash
opensaas graph index . --out graph.json
opensaas graph publish graph.json patterns
```

The URL comes from `--url`, else `OPENSAAS_GRAPH_PUBLISH_URL`, and the token from
`--token`, else `OPENSAAS_GRAPH_PUBLISH_TOKEN`. The repository comes from
`--repository owner/name`, else `GITHUB_REPOSITORY`, and the commit from
`GITHUB_SHA`, else `git rev-parse HEAD`.

The body is JSON sent with `Content-Encoding: gzip`, so the store must accept a
gzipped body. Its type is `GraphPublishPayload` from `@opensaas/stack-cli/graph`:

```json
{
  "repository": "owner/name",
  "commit": "<sha>",
  "patterns": [
    { "name": "…", "description": "…", "exemplars": [], "violations": [], "guards": [] }
  ],
  "graph": { "version": 1, "nodes": [], "edges": [] }
}
```

`graph` has the shape `graph index` writes, with every `builtin` edge left out, and
every `package` edge left out unless it is a runtime import that reaches some pattern's
guard. Each edge keeps its imported `names` and its `typeOnly`, so a store can list every
importer of a file or runtime importers alone.

With `--rules <file>`, a rule checked by `{ "eslint": "<rule id>" }` applies to the
indexed files ESLint checks with that id. The flat config comes from
`--eslint-config <file>`, else `eslint.config.js`, `.mjs` or `.cjs` in the working
directory, and is imported only when some rule has an ESLint check;
`eslint.config.ts` is not supported. Only a file ESLint lints at all counts: one
matched by ESLint's default `**/*.js`, `**/*.mjs` or `**/*.cjs`, or by a block's
own `files` (a pattern such as `**` or `src/**` that matches every file in a
directory does not count on its own), and outside every global-ignores block. Each
block enabling the id contributes the linted files matching its `files` (every
linted file when it has none), minus its own `ignores`. A block's `basePath` scopes it: only
files under that path count, and its globs match relative to it. A later block setting the id to `off`
takes its files away, and a still later one enabling it adds them back. An id no
block enables fails the publish. A rule's `appliesTo` is sorted, with a directory
written as `dir/` when every indexed file under it is covered; more than 2000
entries fails the publish naming the rule.

An ESLint check written `{ "eslint": "<rule id>", "appliesTo": "exempted" }` is an
allow-list ("only these files may …"): the rule applies to the linted files its
config exempts from the id, through an enabling block's own `ignores` or a later
block setting it to `off`, rather than the files the id checks. `"exceptFiles":
["**/*.test.ts"]` drops matching files, such as tests ignored alongside the allowed
sites. Its `checkedBy` reads `eslint:<rule id> exempted`.

A `{ "file": "<path>" }` check covers its subjects among the files it imports one
hop away through `local`, `alias` and `workspace` edges. The subjects are the
imports named after the check file, whatever follows the first dot
(`http.test.ts` and `http.realPostgres.test.ts` name `http.ts` and
`http/index.ts`); else the imports in its own folder, where a `__tests__`
folder counts as its parent; else every import. A helper a test imports from
another folder, such as an error module, is not what its rules are about. The
subjects are then held to the hub threshold: a file more than 90
indexed files import, such as a package barrel or a shared test helper, which
would otherwise match every rule whose test imports it. When every subject is a
hub, it covers them all, since nothing narrower names its subject.
Each hub left out prints, sorted by path, before `Published ...`:

```
Hub <file>: imported by <count> files, over the hub threshold of 90, so it is covered only by a file check that imports nothing but hubs
```

`--hub-threshold <count>` sets the number of importing files, default `90`. A
value that is not a whole number of at least 1 exits 1 before anything runs or
is posted.

A rule that applies to more than half the indexed files is sent with an empty
`appliesTo`, since a repo-wide rule would come back for every file. A store can
still find it by its text. The share is counted before collapsing, so a repo-wide
rule is never held to the 2000-entry limit. Each repo-wide rule prints, in
rules-file order, before `Published ...`:

```
No files listed for <adr> (<rule>): applies to <covered> of <indexed> indexed files, over the repo-wide threshold of 0.5
```

`--repo-wide-threshold <fraction>` sets the share, default `0.5`; `1` sends
every rule with its files. A value that is not a number greater than 0 and at most 1 exits 1
before anything runs or is posted.

With `--access <file>`, the body also carries the file `opensaas graph access` wrote, under
`access`. It describes who can do what in your app, so send it only to a store you trust
with that; it goes nowhere but the publish URL. Without the flag the body has no `access`
key. A file that is not access output exits 1 naming the file, and nothing is posted.

```bash
opensaas graph access access-people.ts --out access.json
opensaas graph publish graph.json patterns --access access.json
```

With `--scenarios <glob>`, the body also carries every
[scenario table](https://stack.opensaas.au/docs/how-to/scenarios) the matching files export,
under `scenarios`. The files are loaded and no case is run. Quote the glob, so the shell
doesn't expand it. Results come from your tests: set `OPENSAAS_SCENARIO_RESULTS` to a folder
when they run, and name the same folder with `--scenario-results`:

```bash
OPENSAAS_SCENARIO_RESULTS=scenario-results pnpm test
opensaas graph publish graph.json patterns \
  --scenarios '**/*.scenarios.ts' --scenario-results scenario-results
```

```json
{
  "scenarios": {
    "version": 1,
    "tables": [
      {
        "name": "Cancelling a booking",
        "action": "cancels the booking",
        "people": [{ "value": "member", "label": "member" }],
        "facts": { "starts": [{ "value": "today", "label": "today" }] },
        "factLabels": { "starts": "Start day" },
        "outcomes": ["cancelled", "refused"],
        "rows": [{ "when": { "starts": ["today"] }, "then": "refused" }],
        "fingerprint": "…",
        "result": {
          "cases": 1,
          "disagree": [
            {
              "person": "member",
              "given": { "starts": "today" },
              "expected": "refused",
              "actual": "cancelled",
              "sentence": "member, today: expected refused, but it was cancelled."
            }
          ]
        }
      }
    ]
  }
}
```

- `result` is `null` when the table has no result in the folder, or has one for another
  fingerprint. It means the table did not run as it now stands, never that it passed, and
  stderr names the table.
- Tables are sorted by name, and nothing in them depends on when they were published.
- Two tables with one name, or a matching file that exports no table, exits 1 and posts nothing.
- A glob that matches no file sends `tables: []`, with a warning on stderr.

A rules file of `[]` sends `rules: []`, which replaces the store's rules for the
repository with none. The publish prints `<file>: no rules; the store's rules for
this repository will be replaced with none` to stderr and carries on.

An edge's `names` are the exported names the importer uses. A dynamic import
records them when it is destructured (`const { a, b: c } = await import('x')`
gives `a`, `b`), read in a `.then` callback (`import('x').then(({ a }) => a)`),
or bound to a `const` whose every use is a member access. A namespace import
(`import * as ns from 'x'`) records the members read off it (`ns.a`) when every
use is a member access. Any other shape (passing the binding, spreading it,
computed access, a rest element, `require`) records `*`, so filtering edges by
name never misses an importer.

### `opensaas graph rules`

Build the rules file `graph publish --rules` reads from a rule-coverage markdown
table, so the file is generated rather than hand-edited.

```bash
opensaas graph rules docs/adr/rule-coverage.md                            # print it
opensaas graph rules docs/adr/rule-coverage.md --write docs/adr/rules.json
opensaas graph rules docs/adr/rule-coverage.md --check docs/adr/rules.json
```

The table sits under a `## Every rule and its check` heading with the header
`| ADR | Rule | Class | Checked by |`, and its totals under `## Totals by class`
with the header `| Class | Rules |` and the rows `pattern`, `lint-test`,
`uncovered`, `not code` and `**total**`. The ADR cell is a link such as
`[0028](0028-a-slug.md)` and becomes `ADR-0028`. For an ADR whose file you have
deleted, link an `https` URL ending in the same file name, such as a permalink to
its last version. A rule with no ADR links to the document that owns its area and
is named by that document's path from the repository root, such as
`[docs/topics/billing.md](../topics/billing.md)`. The document must exist. A
`Checked by` cell maps to checks by class:

| Class                   | `Checked by`                                           | Checks                                                                           |
| ----------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------------- |
| `lint-test`             | `` `path/a.test.ts`, `scripts/check-x.mjs` ``          | `{ "file": … }` for each                                                         |
| `lint-test`             | ``ESLint `local/no-comments` ``                        | `{ "eslint": "local/no-comments" }`                                              |
| `lint-test`             | ``ESLint allow-list `<id>` except `a/**` and `b/**` `` | `{ "eslint": "<id>", "appliesTo": "exempted", "exceptFiles": ["a/**", "b/**"] }` |
| `pattern`               | `` `client-server` ``                                  | none                                                                             |
| `uncovered`, `not code` | anything, or empty                                     | none                                                                             |

A lint-test cell mixes those forms, comma-separated, and `except …` is optional.
A pattern row needs no check, because `graph publish` publishes the pattern
itself from `patterns/`, but the pattern it names must have a module
`patterns/<name>.ts`. Every `{ file }` check and every such module must exist
under `--root`, else the working directory. A malformed row fails naming the file and its line, and every
entry is validated as `--rules` validates it.

`--write` writes the rules file and rewrites the totals table to what the rows add
up to. `--check` writes nothing and exits 1 when the rules file differs from what
the rows make or the totals do not add up.

### `opensaas rules check`

Fail a pull request that moves the stack's version until the app's own rules about the stack have
been reviewed. End each such rule, or the section that holds them, with the version you reviewed it
against:

```markdown
Guard a concurrent write with a row lock. Holds for stack 0.50.
```

```bash
opensaas rules check AGENTS.md docs/rules.md
```

It compares each marker with the installed `@opensaas/stack-*` packages by major and minor version,
so a patch release asks for nothing. When the version has moved it exits 1, lists each rule to
review, and prints the `opensaas rules changes` command to run. Keep, rewrite or delete each rule,
and only then change its version.

It also exits 1 when a file has no marker, a marker names no major and minor version, or the stack
packages are on different minor versions. Run it in CI after the install.

### `opensaas rules changes`

Print, as markdown, which of the stack's own rules were added, removed or reworded between the
version you name and the one installed:

```bash
opensaas rules changes --from 0.50
```

The package ships the history, so this needs no network and no project. To look before you upgrade,
run `npx @opensaas/stack-cli@latest rules changes --from 0.50`. The history starts at 0.44.0.

A rule counts as changed when its text before `Why:` changes. An old and a new text that share
enough words are listed together under `Reworded`, whether or not the meaning changed.

### `opensaas scenarios check`

Ask a store whether a pull request changes a scenario table someone accepted. It loads the
table files, runs no case, and posts the tables with the pull request's number and head commit:

```bash
opensaas scenarios check '**/*.scenarios.ts' --out comment.md --status status.json
```

| Setting                    | Meaning                                                                    |
| -------------------------- | -------------------------------------------------------------------------- |
| `OPENSAAS_SCENARIOS_URL`   | Where to post                                                              |
| `OPENSAAS_SCENARIOS_TOKEN` | The bearer token. There is no flag for it                                  |
| `GITHUB_REPOSITORY`        | The `owner/name` the tables belong to                                      |
| `--pull-request`           | The pull request, else the one in the GitHub event                         |
| `--commit`                 | The pull request's head commit, else the one in the GitHub event           |
| `--out <file>`             | Write a comment in Markdown                                                |
| `--status <file>`          | Write `{ state, description, link, changed }` as JSON                      |
| `--closed`                 | Tell the store the pull request closed. Takes no files, and writes neither |

**Give it a token that can only ask.** The code of the pull request runs in the same process,
so it must never see the token that publishes.

The body is a `ScenarioCheckRequest` and the answer a `ScenarioCheckResponse`, both from
`@opensaas/stack-cli/graph`. The store answers every table it was sent, and every accepted table
the pull request no longer has:

```json
{
  "version": 1,
  "tables": [
    {
      "name": "Cancelling a booking",
      "answer": "waiting",
      "link": "https://store.example/scenarios/7",
      "changes": [{ "case": "member, today", "before": "refused", "after": "cancelled" }]
    }
  ]
}
```

| `answer`    | Meaning                                                         | `state`   |
| ----------- | --------------------------------------------------------------- | --------- |
| `unchanged` | It matches the accepted table, or nobody has accepted it        | `success` |
| `accepted`  | It differs, and someone accepted the difference for this change | `success` |
| `waiting`   | It differs, and needs someone to accept it                      | `pending` |
| `refused`   | It differs, and someone said no. `note` says why                | `failure` |

The state is the worst of the answers. When the store can't be reached, answers with an error,
or leaves out a table it was sent, the state is `pending` and says so. It is never `success`.
The command exits 0 in every one of these cases, so read the state. It exits 1 when a setting is
missing or a table file doesn't load.

The comment lists each changed case with its old and new outcome side by side, and one link to
accept them. Text from the store is escaped. Its first line is
`<!-- opensaas-scenarios-check -->`, so a workflow can find and update its own comment, and
`changed` is false when there is nothing to say. A workflow for GitHub:

```yaml
name: Accepted scenarios

on:
  pull_request:
    types: [opened, reopened, synchronize]

permissions:
  contents: read
  pull-requests: write
  statuses: write

concurrency:
  group: accepted-scenarios-${{ github.event.pull_request.number }}
  cancel-in-progress: true

jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
        with:
          persist-credentials: false
      - uses: pnpm/action-setup@v6
      - uses: actions/setup-node@v6
        with:
          node-version: 24
          cache: pnpm
      - run: pnpm install --frozen-lockfile
      - name: Compare the scenario tables
        env:
          OPENSAAS_SCENARIOS_URL: ${{ secrets.OPENSAAS_SCENARIOS_URL }}
          OPENSAAS_SCENARIOS_TOKEN: ${{ secrets.OPENSAAS_SCENARIOS_TOKEN }}
        run: pnpm opensaas scenarios check '**/*.scenarios.ts' --out comment.md --status status.json
      - name: Set the status and the comment
        env:
          GH_TOKEN: ${{ github.token }}
          HEAD: ${{ github.event.pull_request.head.sha }}
          NUMBER: ${{ github.event.pull_request.number }}
        run: |
          jq '{ state, description, context: "Accepted scenarios" }
            + if .link then { target_url: .link } else {} end' status.json |
            gh api "repos/$GITHUB_REPOSITORY/statuses/$HEAD" --input -
          comment=$(gh api "repos/$GITHUB_REPOSITORY/issues/$NUMBER/comments?per_page=100" \
            --jq 'map(select(.body | startswith("<!-- opensaas-scenarios-check -->")))[0].id // empty')
          if [ -n "$comment" ]; then
            gh api -X PATCH "repos/$GITHUB_REPOSITORY/issues/comments/$comment" -F body=@comment.md
          elif [ "$(jq .changed status.json)" = true ]; then
            gh api "repos/$GITHUB_REPOSITORY/issues/$NUMBER/comments" -F body=@comment.md
          fi
```

To block a merge, make the `Accepted scenarios` status a required check. A `pending` status
stays until something asks again, so run the command again after someone accepts, for example
on a schedule with `--pull-request` and `--commit`.

The check runs the pull request's own code, so it catches mistakes and not a deliberate bypass.
[What the check can't stop](https://stack.opensaas.au/docs/how-to/scenarios#what-the-check-cant-stop)
lists the edits a reviewer should look for.

## Usage in Projects

### Quick Start (New Projects)

**Recommended:** Use `create-opensaas-app`:

```bash
npm create opensaas-app@latest my-project
cd my-project
pnpm install
pnpm dev
```

**Alternative:** Via CLI package:

```bash
npx @opensaas/stack-cli init my-project
cd my-project
pnpm install
pnpm dev
```

### Manual Setup (Existing Projects)

```bash
# Install CLI
pnpm add -D @opensaas/stack-cli

# Add scripts to package.json
{
  "scripts": {
    "generate": "opensaas generate",
    "dev": "opensaas dev",
    "db:update": "opensaas db update"
  }
}

# Generate code
pnpm generate

# Or run the whole dev loop
pnpm dev
```

### Development Workflow

`opensaas dev` runs the Dev database, the generator and the app together, so one
terminal is the normal case:

```bash
pnpm dev
```

When you change the config, the loop stages the new generation and tells you what
applying it would do. Accept it from a second terminal:

```bash
pnpm db:update
```

That command talks to the running loop, so `pnpm dev` has to be up for it to do
anything.

### CI/CD Integration

```yaml
# .github/workflows/test.yml
name: Test
on: [push]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: pnpm/action-setup@v2
      - run: pnpm install
      - run: pnpm generate
      - run: pnpm test
```

## Configuration

The CLI reads `opensaas.config.ts` from the current working directory.

**Example config:**

```typescript
// opensaas.config.ts
import { config, list } from '@opensaas/stack-core'
import { text } from '@opensaas/stack-core/fields'

export default config({
  db: { provider: 'postgresql' },
  lists: {
    Post: list({
      fields: {
        title: text(),
      },
    }),
  },
})
```

`postgresql` is the only provider. The connection is resolved at run time from
`DIRECT_DATABASE_URL`, then `DATABASE_URL`, then the Dev database `opensaas dev`
starts — there is no `db.url` key and no `prismaClientConstructor`. See the
[config API reference](https://stack.opensaas.au/docs/reference/config-api) for
the complete `db` key list.

## Output Files

### Contract module (`prisma/contract.ts`)

The schema, as a TypeScript module: one table per list, the columns each field
declares, the relations between them and the indexes. `prisma contract emit`
reads it and writes `prisma/contract.json` and `prisma/contract.d.ts` beside it —
those two are what the runtime executes.

### Generated bundle (`.opensaas/`)

- `types.ts` — row, create-input and update-input interfaces per list
- `context.ts` — `getContext`, `rawOpensaasContext` and `config`
- `lists.ts`, `tables.ts`, `plugin-types.ts`

**Example `types.ts` output:**

```typescript
export interface Post extends Stack$Row<Stack$Contract, Remainder, 'Post'> {}
export interface PostCreateInput extends Stack$CreateInput<Stack$Contract, Remainder, 'Post'> {}
export interface PostUpdateInput extends Stack$UpdateInput<Stack$Contract, Remainder, 'Post'> {}
```

Each interface is its own named symbol resolved lazily from the emitted
contract, so a list's shape follows the contract without being restated here.

### Migrations (`migrations/`)

`generate` seeds one Extension contract space per declared extension pack. These
files are committed — they are derived from `db.extensions` and the installed
pack version, and a stale copy is a wrong-version migration.

### `prisma.config.ts`

Written at the project root, for the Prisma CLI.

## Troubleshooting

### Config not found

```
Error: Could not find opensaas.config.ts
```

**Solution:** Ensure you're running the command from the directory containing `opensaas.config.ts`.

### TypeScript errors in config

```
Error: Failed to load configuration
```

**Solution:** Check your `opensaas.config.ts` for TypeScript errors. The CLI uses `tsx` to execute the config.

### Permission errors

```
Error: EACCES: permission denied
```

**Solution:** Ensure you have write permissions for `prisma/` and `.opensaas/` directories.

## Examples

### Changing the schema during development

With `pnpm dev` running, edit `opensaas.config.ts`. The loop regenerates,
stages the change and reports what applying it would do. Accept it from a second
terminal:

```bash
pnpm db:update
```

If the change would destroy data, pass the plan id the loop printed. If you renamed a field, add `--rename` to keep
its data:

```bash
pnpm db:update --plan <id>
pnpm db:update --plan <id> --rename Product.stock:Product.quantity
```

Until you do, or undo the edit, the app answers with an error naming these commands.

### Preparing a production migration

`opensaas db plan` (the starters' `pnpm migrate`) writes a migration package
for the app space. It plans from the state the latest package in
`migrations/app` leaves, passing that to Prisma as `--from`, so the committed
`db` ref never decides the origin. Planning is offline: it opens no connection
and needs no `DATABASE_URL`. Every other option goes to
`prisma migration plan`; `opensaas db plan --help` lists the common ones.

```bash
pnpm migrate
```

Commit the resulting `migrations/` directory. The release step applies it:

```bash
npx prisma db migrate
```

## Learn More

- [Core Package](../core/README.md) - Config and field types
- [OpenSaas Stack](../../README.md) - Stack overview
- [Examples](../../examples) - Working examples

## License

MIT
