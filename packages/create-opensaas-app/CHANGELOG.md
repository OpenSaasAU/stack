# create-opensaas-app

## 0.4.10

### Patch Changes

- [#3071](https://github.com/OpenSaasAU/stack/pull/3071) [`900a7dd`](https://github.com/OpenSaasAU/stack/commit/900a7dde93226ff92eb2ad538479eece18eb5d38) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

## 0.4.9

### Patch Changes

- [#3064](https://github.com/OpenSaasAU/stack/pull/3064) [`54bc190`](https://github.com/OpenSaasAU/stack/commit/54bc190492b4e38482d3bd17ac0a8eceeaa57013) Thanks [@borisno2](https://github.com/borisno2)! - Set up each list on `context.db` when it is first used, so a config with many lists reads and writes faster.

## 0.4.8

### Patch Changes

- [#3058](https://github.com/OpenSaasAU/stack/pull/3058) [`771501a`](https://github.com/OpenSaasAU/stack/commit/771501a7196e87d5f9c71bf8b42a5963f8d513ee) Thanks [@borisno2](https://github.com/borisno2)! - More tests for the Unsafe surface's proxy and for `comparePassword`. Nothing changes for apps.

- [#3062](https://github.com/OpenSaasAU/stack/pull/3062) [`1de6cb2`](https://github.com/OpenSaasAU/stack/commit/1de6cb2ee79cdb2f7ad85fc69811812349cbfc38) Thanks [@borisno2](https://github.com/borisno2)! - More tests for how the Unsafe surface recognises a lazy result. Nothing changes for apps.

- [#3061](https://github.com/OpenSaasAU/stack/pull/3061) [`2df6b31`](https://github.com/OpenSaasAU/stack/commit/2df6b31ce933c134763d7ebebdefc1527f902681) Thanks [@borisno2](https://github.com/borisno2)! - Scaffold apps on the stack release that types automatic timestamps correctly on a renamed table.

- [#3056](https://github.com/OpenSaasAU/stack/pull/3056) [`2e245b5`](https://github.com/OpenSaasAU/stack/commit/2e245b5ed05fb4b6f93f5d71c01db55cc456c637) Thanks [@borisno2](https://github.com/borisno2)! - The packages' own tests no longer run a second time from the compiled copy in `dist`. Nothing changes for apps.

## 0.4.7

### Patch Changes

- [#3054](https://github.com/OpenSaasAU/stack/pull/3054) [`586cc6f`](https://github.com/OpenSaasAU/stack/commit/586cc6f684cc8caa50f6fbbad29a6dbcf26fc592) Thanks [@borisno2](https://github.com/borisno2)! - New apps use the stack release that reports a `UsageError` thrown in a procedure.

- [#3048](https://github.com/OpenSaasAU/stack/pull/3048) [`9bb03f7`](https://github.com/OpenSaasAU/stack/commit/9bb03f785b219711ba631cfdd92bc2d18ea06040) Thanks [@borisno2](https://github.com/borisno2)! - New apps use the stack release whose `select()` takes options declared `as const`.

- [#3053](https://github.com/OpenSaasAU/stack/pull/3053) [`c3207b6`](https://github.com/OpenSaasAU/stack/commit/c3207b693861b7041ee93111d4a0206d69484dd3) Thanks [@borisno2](https://github.com/borisno2)! - Stop two `opensaas dev` runs that start together after a crash from opening the same Dev database files

- [#3051](https://github.com/OpenSaasAU/stack/pull/3051) [`632e2c5`](https://github.com/OpenSaasAU/stack/commit/632e2c5036977e1830e40054801813d086ee78db) Thanks [@borisno2](https://github.com/borisno2)! - New apps use the stack release with `db.suppliedByHook`.

- [#3046](https://github.com/OpenSaasAU/stack/pull/3046) [`7c81fc5`](https://github.com/OpenSaasAU/stack/commit/7c81fc51b33e6d0e2bb811c40d3bdf1d6cd5639b) Thanks [@borisno2](https://github.com/borisno2)! - Scaffolded apps install the stack packages of this release

- [#3049](https://github.com/OpenSaasAU/stack/pull/3049) [`42be665`](https://github.com/OpenSaasAU/stack/commit/42be665b62841830d64bc9edc8958a54f19b0c49) Thanks [@borisno2](https://github.com/borisno2)! - New apps use the stack release whose `socialProviders` takes every Better Auth provider option.

- [#3050](https://github.com/OpenSaasAU/stack/pull/3050) [`d44be55`](https://github.com/OpenSaasAU/stack/commit/d44be55625547af7a1c874e8af6039770f4a7cca) Thanks [@borisno2](https://github.com/borisno2)! - New apps use the stack release that throws `UsageError` for a mistake in the calling code.

- [#3052](https://github.com/OpenSaasAU/stack/pull/3052) [`3c3985e`](https://github.com/OpenSaasAU/stack/commit/3c3985e5d6ce40e90397b3f202b33f4770acec69) Thanks [@borisno2](https://github.com/borisno2)! - New apps use the stack release whose `context.transaction` takes an isolation level.

## 0.4.6

### Patch Changes

- [#3034](https://github.com/OpenSaasAU/stack/pull/3034) [`fc7243c`](https://github.com/OpenSaasAU/stack/commit/fc7243c9ec91d1753bade0b8675118826fadfe55) Thanks [@borisno2](https://github.com/borisno2)! - Errors about a plugin changing a list's MCP settings no longer cite a decision record that has been retired

- [#3039](https://github.com/OpenSaasAU/stack/pull/3039) [`90e52d5`](https://github.com/OpenSaasAU/stack/commit/90e52d5062d9cd580e73714e40d974fc89518b7e) Thanks [@borisno2](https://github.com/borisno2)! - Drop internal record numbers from three database configuration error messages

- [#3032](https://github.com/OpenSaasAU/stack/pull/3032) [`b9980df`](https://github.com/OpenSaasAU/stack/commit/b9980dfdc46b566e171006aebe187e0f78bb69e8) Thanks [@borisno2](https://github.com/borisno2)! - Password reset in the starter app is now rate limited, and auth error messages no longer cite decision records that have been retired

  `resetPasswordAction` called better-auth's API directly, which skips its rate limiter. It now posts with `postAuthEndpoint`, like sign-in and sign-up. An app scaffolded earlier keeps its own copy, so change `resetPasswordAction` in `lib/actions/auth.ts` there:

  ```ts
  return postToAuth('/reset-password', { newPassword: input.password, token: input.token })
  ```

- [#3033](https://github.com/OpenSaasAU/stack/pull/3033) [`0e394fe`](https://github.com/OpenSaasAU/stack/commit/0e394feb98db5f72bb4ccf62344ab6bcdbb1cfdd) Thanks [@borisno2](https://github.com/borisno2)! - The generated MCP tools refuse an argument they do not declare instead of ignoring it

  `list_<list>_query`, `_create`, `_update` and `_delete` now answer an unknown argument with an `isError` result that names it and lists the arguments the tool takes. Before, `limit` in place of `take` returned the default 10 rows with no sign that it was ignored.

  The `where` of the update and delete tools takes `id` alone. Any other key was dropped, so this call updated the row whatever its status. It is now refused and changes nothing:

  ```json
  { "where": { "id": "post-123", "status": "draft" }, "data": { "title": "New" } }
  ```

  **What to check when you upgrade:** a client, script or saved prompt that sends an extra argument to one of these tools now gets an error. Remove the argument, or use the declared one. The advertised input schemas carry `additionalProperties: false`, so a client that caches `tools/list` should fetch it again. Custom tools, plugin tools and procedures are unchanged.

- [#3030](https://github.com/OpenSaasAU/stack/pull/3030) [`1fd0612`](https://github.com/OpenSaasAU/stack/commit/1fd0612abf3a9651ef5730650bdd23ef5a3b1568) Thanks [@borisno2](https://github.com/borisno2)! - Error messages from `opensaas generate` no longer cite decision records that have been retired, and the generators guide lists every file generate writes

## 0.4.5

### Patch Changes

- [#3019](https://github.com/OpenSaasAU/stack/pull/3019) [`ef6fb1d`](https://github.com/OpenSaasAU/stack/commit/ef6fb1d17d43725cbad95fcc30914db8d0f227fd) Thanks [@borisno2](https://github.com/borisno2)! - Correct the access control guide: a field's `read` rule can ask past the session with `elevate(context)`, so it may safely grant when a related row is absent

- [#3003](https://github.com/OpenSaasAU/stack/pull/3003) [`8e74439`](https://github.com/OpenSaasAU/stack/commit/8e744393840fb829fea19ea4614b47218a94931b) Thanks [@borisno2](https://github.com/borisno2)! - Document that removing a row across a junction list deletes the junction row by default, and test seven admin behaviours that had no test

- [#3015](https://github.com/OpenSaasAU/stack/pull/3015) [`59dc97f`](https://github.com/OpenSaasAU/stack/commit/59dc97f961dcb21a9c999c46ba830d4c47cbbf3a) Thanks [@borisno2](https://github.com/borisno2)! - Correct the hooks guide: transaction-boundary hooks run for the one list a write names, since nested writes no longer exist, and a field the caller may not write throws a `ValidationError` instead of answering `null`

- [#3014](https://github.com/OpenSaasAU/stack/pull/3014) [`9ee71c0`](https://github.com/OpenSaasAU/stack/commit/9ee71c076d27333d8fb5b686060dde3ebd6fd22d) Thanks [@borisno2](https://github.com/borisno2)! - Correct the row lock documentation: a row read with `.forUpdate()` carries its current values, so a capacity check can use the locked row

- [#3020](https://github.com/OpenSaasAU/stack/pull/3020) [`a390dba`](https://github.com/OpenSaasAU/stack/commit/a390dba41bbc6a5e0ad9e5a9840bec8d52e09c8d) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

## 0.4.4

### Patch Changes

- [#3001](https://github.com/OpenSaasAU/stack/pull/3001) [`c1dc93f`](https://github.com/OpenSaasAU/stack/commit/c1dc93f2652fea9535305730f64e92ce8d6dec17) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

## 0.4.3

### Patch Changes

- [#2998](https://github.com/OpenSaasAU/stack/pull/2998) [`6c33784`](https://github.com/OpenSaasAU/stack/commit/6c33784814d8d180bd56b6a790d1d57cd508bb77) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release. The auth template has a `pnpm test` that tries who may read and rename a post.

## 0.4.2

### Patch Changes

- [#2990](https://github.com/OpenSaasAU/stack/pull/2990) [`dc8511c`](https://github.com/OpenSaasAU/stack/commit/dc8511cd757c941df2ff1e5022146fa878dff446) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

- [#2991](https://github.com/OpenSaasAU/stack/pull/2991) [`70878c5`](https://github.com/OpenSaasAU/stack/commit/70878c545fa461eb9e0ea29428c655b66914c074) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

## 0.4.1

### Patch Changes

- [#2982](https://github.com/OpenSaasAU/stack/pull/2982) [`c3bb3c7`](https://github.com/OpenSaasAU/stack/commit/c3bb3c74b5ae0da67fdb7a6fc1305ffd92380720) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

## 0.4.0

### Minor Changes

- [#2841](https://github.com/OpenSaasAU/stack/pull/2841) [`28ff927`](https://github.com/OpenSaasAU/stack/commit/28ff9277f97110193d389d62eeb29111a272838c) Thanks [@borisno2](https://github.com/borisno2)! - Scaffolds 0.44 projects: the Prisma 8 contract, the Dev database loop and, in the auth template, procedures. See [Upgrading from 0.43](https://stack.opensaas.au/docs/how-to/migrate#upgrading-from-043).

  - The auth template writes its post actions as procedures, and `pnpm lint` stops other modules from building a context of their own.
  - Projects are ES modules and need Node.js 22.18 or later.

## 0.4.0-rc.27

### Patch Changes

- [#2978](https://github.com/OpenSaasAU/stack/pull/2978) [`046b18f`](https://github.com/OpenSaasAU/stack/commit/046b18fb9f3f5c6929bf228ce6eec2cdaf5ed6e4) Thanks [@borisno2](https://github.com/borisno2)! - Editing a cell in place in a relationship table no longer overwrites a change someone made since the cell was opened. The table shows both values and asks which to keep, as the item form does.

  A `serverAction` call can opt in too: send what the cell held as `opened`.

  ```typescript
  await context.serverAction({
    listKey: 'Post',
    action: 'updateRelated',
    id,
    field: 'title',
    value: 'New title',
    opened: 'Old title',
  })
  ```

  When the stored value differs, nothing is written and the answer is `{ updated: false, error, changed }`.

- [#2973](https://github.com/OpenSaasAU/stack/pull/2973) [`71534ae`](https://github.com/OpenSaasAU/stack/commit/71534ae3360b26838ef1c61b5a69a23c35d7b7e1) Thanks [@borisno2](https://github.com/borisno2)! - Point the package guides at the docs instead of retired decision records

- [#2976](https://github.com/OpenSaasAU/stack/pull/2976) [`1beb553`](https://github.com/OpenSaasAU/stack/commit/1beb553092252a6fb5c1a11eee56d2097e17d869) Thanks [@borisno2](https://github.com/borisno2)! - Fix sign-in failing on the second attempt in a production Next.js build with a database-backed rate limit

## 0.4.0-rc.26

### Patch Changes

- [#2468](https://github.com/OpenSaasAU/stack/pull/2468) [`94e8358`](https://github.com/OpenSaasAU/stack/commit/94e8358c069e34b96ee2f75e9581029572abbe59) Thanks [@borisno2](https://github.com/borisno2)! - First release candidate of 0.44

## 0.4.0-alpha.25

### Patch Changes

- [#2968](https://github.com/OpenSaasAU/stack/pull/2968) [`c9aa1cb`](https://github.com/OpenSaasAU/stack/commit/c9aa1cb32c04d433b18c9ca74d5de96433cd0fde) Thanks [@borisno2](https://github.com/borisno2)! - Scaffold new apps on Prisma 8.0.1

## 0.4.0-alpha.24

### Patch Changes

- [#2956](https://github.com/OpenSaasAU/stack/pull/2956) [`9aa1ebf`](https://github.com/OpenSaasAU/stack/commit/9aa1ebfdb5c75a3e2f84cb9a1024db143312eebb) Thanks [@borisno2](https://github.com/borisno2)! - Pick up the stack release that publishes type-only imports

- [#2967](https://github.com/OpenSaasAU/stack/pull/2967) [`c3d393e`](https://github.com/OpenSaasAU/stack/commit/c3d393ef8a6dfe71ac48626ad782d9aebc193879) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

## 0.4.0-alpha.23

### Patch Changes

- [#2931](https://github.com/OpenSaasAU/stack/pull/2931) [`48b5674`](https://github.com/OpenSaasAU/stack/commit/48b5674d6fe21987a810f56d7cf3866af90d6fd2) Thanks [@borisno2](https://github.com/borisno2)! - Scaffolded apps ship an `AGENTS.md` with the rules for building on the stack, so any coding agent reads them. `CLAUDE.md` imports it.

- [#2957](https://github.com/OpenSaasAU/stack/pull/2957) [`f79a850`](https://github.com/OpenSaasAU/stack/commit/f79a8505462edba58cfafbe24097e4c9bb62d083) Thanks [@borisno2](https://github.com/borisno2)! - The starters set a title on every admin page, and the auth starter shows a post's author read-only instead of offering a choice.

- [#2930](https://github.com/OpenSaasAU/stack/pull/2930) [`cb35ddb`](https://github.com/OpenSaasAU/stack/commit/cb35ddb7273e467b19453e447d8c92448e49be3b) Thanks [@borisno2](https://github.com/borisno2)! - Scaffolded apps' admin forms warn before overwriting someone else's change

- [#2950](https://github.com/OpenSaasAU/stack/pull/2950) [`b2843c6`](https://github.com/OpenSaasAU/stack/commit/b2843c6f93f1dc482e49bd3e3405c8ce92d683c2) Thanks [@borisno2](https://github.com/borisno2)! - Scaffolded apps give rows created in one transaction increasing `createdAt` times

- [#2951](https://github.com/OpenSaasAU/stack/pull/2951) [`62d20ac`](https://github.com/OpenSaasAU/stack/commit/62d20ac6a270a19dd6ff397cef34086ba6889827) Thanks [@borisno2](https://github.com/borisno2)! - Scaffold against the stack release that adds `elevate` and `hookContext`

- [#2952](https://github.com/OpenSaasAU/stack/pull/2952) [`59aee91`](https://github.com/OpenSaasAU/stack/commit/59aee91962d009bda1e997a62722589ca0047115) Thanks [@borisno2](https://github.com/borisno2)! - Ship the stack release that keeps embeddings out of default MCP results

- [#2928](https://github.com/OpenSaasAU/stack/pull/2928) [`623ddbc`](https://github.com/OpenSaasAU/stack/commit/623ddbccbb0bf6207386b1c09483fa1a5593536b) Thanks [@borisno2](https://github.com/borisno2)! - Scaffolded apps say `ownedBy` instead of hand-written ownership rules

- [#2954](https://github.com/OpenSaasAU/stack/pull/2954) [`76ab8c1`](https://github.com/OpenSaasAU/stack/commit/76ab8c1a4d7dfef5456245a665ade83b01ac0baa) Thanks [@borisno2](https://github.com/borisno2)! - Stop the auth starter printing sign-in and sign-up passwords in the dev terminal

- [#2961](https://github.com/OpenSaasAU/stack/pull/2961) [`b084c54`](https://github.com/OpenSaasAU/stack/commit/b084c543215556f4a30ff148bd17bad939ff2c3a) Thanks [@borisno2](https://github.com/borisno2)! - Scaffold new apps on Prisma ORM 8.0.0-rc.30

- [#2955](https://github.com/OpenSaasAU/stack/pull/2955) [`c6cc0f4`](https://github.com/OpenSaasAU/stack/commit/c6cc0f4da7e09eaaac5275762120af343db03a8e) Thanks [@borisno2](https://github.com/borisno2)! - Pick up the stack release whose module graph records type-only imports

- [#2938](https://github.com/OpenSaasAU/stack/pull/2938) [`1d5c5d2`](https://github.com/OpenSaasAU/stack/commit/1d5c5d275ebb0324a9e3c11970e5b9b0fcd5ef00) Thanks [@borisno2](https://github.com/borisno2)! - A new project commits its `AGENTS.md`. The scaffold's `.gitignore` left it out, so a clone lost the stack's rules.

- [#2953](https://github.com/OpenSaasAU/stack/pull/2953) [`e2dad4e`](https://github.com/OpenSaasAU/stack/commit/e2dad4e4c1420a680cfae097b47f8bb46db25539) Thanks [@borisno2](https://github.com/borisno2)! - Ship the stack release that encodes stored filenames in URLs

- [#2959](https://github.com/OpenSaasAU/stack/pull/2959) [`6c82858`](https://github.com/OpenSaasAU/stack/commit/6c8285811c0accdbc3102c23dc53cfbe902ce480) Thanks [@borisno2](https://github.com/borisno2)! - Use the updated OpenSaaS packages

- [#2929](https://github.com/OpenSaasAU/stack/pull/2929) [`5f9cf79`](https://github.com/OpenSaasAU/stack/commit/5f9cf7978bdc63464762c91948ecda427ee70c04) Thanks [@borisno2](https://github.com/borisno2)! - Generating a scaffolded app now stops on a field whose access rule was left out where one was needed

## 0.4.0-alpha.22

### Patch Changes

- [#2916](https://github.com/OpenSaasAU/stack/pull/2916) [`fb16506`](https://github.com/OpenSaasAU/stack/commit/fb165061643859a69b8a623f12609e9c4f944ece) Thanks [@borisno2](https://github.com/borisno2)! - Templates pick up the admin change that marks a value the session may not read as hidden instead of empty.

- [#2915](https://github.com/OpenSaasAU/stack/pull/2915) [`994c6c6`](https://github.com/OpenSaasAU/stack/commit/994c6c6a5d91af5e5089a7557b40869da3f15f11) Thanks [@borisno2](https://github.com/borisno2)! - Pick up the adopted text id fix in `@opensaas/stack-core`.

- [#2911](https://github.com/OpenSaasAU/stack/pull/2911) [`9d1c8f6`](https://github.com/OpenSaasAU/stack/commit/9d1c8f6637e8708e6130038bce749daff275a52f) Thanks [@borisno2](https://github.com/borisno2)! - Scaffolded guidance covers `pnpm db:update --rename` and what the app shows while a schema change is held back ([#2879](https://github.com/OpenSaasAU/stack/issues/2879), [#2880](https://github.com/OpenSaasAU/stack/issues/2880))

- [#2863](https://github.com/OpenSaasAU/stack/pull/2863) [`b122540`](https://github.com/OpenSaasAU/stack/commit/b12254052117ba51c5519643d44dc829849904a1) Thanks [@borisno2](https://github.com/borisno2)! - Templates pick up the admin list view's keyboard focus fixes.

- [#2878](https://github.com/OpenSaasAU/stack/pull/2878) [`3f6c69b`](https://github.com/OpenSaasAU/stack/commit/3f6c69bd081734bb907eb992d312a317d2b0327f) Thanks [@borisno2](https://github.com/borisno2)! - Templates pick up the corrected nullability and expression-default types.

- [#2906](https://github.com/OpenSaasAU/stack/pull/2906) [`0c5ab54`](https://github.com/OpenSaasAU/stack/commit/0c5ab54dd79d5c4717a98d1242a258106386c3af) Thanks [@borisno2](https://github.com/borisno2)! - Templates pick up the core fix that lets the admin save an empty optional number.

- [#2920](https://github.com/OpenSaasAU/stack/pull/2920) [`8ef8de1`](https://github.com/OpenSaasAU/stack/commit/8ef8de1b202d4e45369c5e35f3dcaed916749415) Thanks [@borisno2](https://github.com/borisno2)! - New apps get the fix that keeps password hashes out of logged rows.

- [#2907](https://github.com/OpenSaasAU/stack/pull/2907) [`ee4256f`](https://github.com/OpenSaasAU/stack/commit/ee4256f5dd2c4a46ad7c892ad6cdea8132c59044) Thanks [@borisno2](https://github.com/borisno2)! - Scaffolded projects get the CLI whose MCP server serves tested recipes in place of the feature wizard ([#2882](https://github.com/OpenSaasAU/stack/issues/2882))

- [#2907](https://github.com/OpenSaasAU/stack/pull/2907) [`ee4256f`](https://github.com/OpenSaasAU/stack/commit/ee4256f5dd2c4a46ad7c892ad6cdea8132c59044) Thanks [@borisno2](https://github.com/borisno2)! - The auth starter shows a signed-in person their own user row, and published posts plus their own drafts, instead of every user and every draft ([#2904](https://github.com/OpenSaasAU/stack/issues/2904))

- [#2912](https://github.com/OpenSaasAU/stack/pull/2912) [`37879ae`](https://github.com/OpenSaasAU/stack/commit/37879ae5913a116f231393e4d573d7df5c1df849) Thanks [@borisno2](https://github.com/borisno2)! - New projects carry a `.mcp.json` that runs the stack's MCP server from their own installed CLI, and the scaffolder no longer registers one for the parent folder ([#2881](https://github.com/OpenSaasAU/stack/issues/2881))

- [#2917](https://github.com/OpenSaasAU/stack/pull/2917) [`d644aab`](https://github.com/OpenSaasAU/stack/commit/d644aab9343074b4249a61511a23866561184c1c) Thanks [@borisno2](https://github.com/borisno2)! - New apps get the storage fix for slow file deletes on large lists.

- [#2921](https://github.com/OpenSaasAU/stack/pull/2921) [`3dc1d5c`](https://github.com/OpenSaasAU/stack/commit/3dc1d5c0c2da61c1a9939233b629cd6cebb99dda) Thanks [@borisno2](https://github.com/borisno2)! - New apps can write `OR`, `AND` and `NOT` access rules inline on a typed list.

- [#2862](https://github.com/OpenSaasAU/stack/pull/2862) [`29117cd`](https://github.com/OpenSaasAU/stack/commit/29117cd17812a208d5e8dbfad344098d5061cfb7) Thanks [@borisno2](https://github.com/borisno2)! - Templates pick up the core fix that stops validate hooks telling denied fields from unknown ones.

## 0.4.0-alpha.21

### Patch Changes

- [#2854](https://github.com/OpenSaasAU/stack/pull/2854) [`d1b9388`](https://github.com/OpenSaasAU/stack/commit/d1b9388a743de280d8dbde637e47f7e1ad24d9d0) Thanks [@borisno2](https://github.com/borisno2)! - Templates pick up the core fix for admin actions that told denied fields from unknown ones.

- [#2846](https://github.com/OpenSaasAU/stack/pull/2846) [`1ba766a`](https://github.com/OpenSaasAU/stack/commit/1ba766ab578e6a134c68e9b73df041b47f7c9e56) Thanks [@borisno2](https://github.com/borisno2)! - Templates pick up the 0.44 admin list view usability fixes

- [#2843](https://github.com/OpenSaasAU/stack/pull/2843) [`14a355a`](https://github.com/OpenSaasAU/stack/commit/14a355a8778bfa0b54169e2bbbfc2f5eaebea7d2) Thanks [@borisno2](https://github.com/borisno2)! - Templates pick up the 0.44 admin accessibility and disclosure fixes

- [#2842](https://github.com/OpenSaasAU/stack/pull/2842) [`d5ae6a5`](https://github.com/OpenSaasAU/stack/commit/d5ae6a54d254163f2c2a3ee2b325a2a12b251ce7) Thanks [@borisno2](https://github.com/borisno2)! - Scaffolds against the updated stack packages.

- [#1522](https://github.com/OpenSaasAU/stack/pull/1522) [`c322241`](https://github.com/OpenSaasAU/stack/commit/c322241a7a8a293ce6824df13dcb9765cd9479a2) Thanks [@borisno2](https://github.com/borisno2)! - Published tarballs drop source maps and test fixtures and include `CHANGELOG.md`, and the storage packages declare their MIT license.

- [#2836](https://github.com/OpenSaasAU/stack/pull/2836) [`bd06c2d`](https://github.com/OpenSaasAU/stack/commit/bd06c2d98b3e01d51138bfcabda08903589ea491) Thanks [@borisno2](https://github.com/borisno2)! - Track the stack version that adds `opensaas graph rules`

- [#2834](https://github.com/OpenSaasAU/stack/pull/2834) [`3e21207`](https://github.com/OpenSaasAU/stack/commit/3e212071e7ec90ea2076f9a1dc45aa1c31d8d5d8) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

- [#2838](https://github.com/OpenSaasAU/stack/pull/2838) [`4d8832a`](https://github.com/OpenSaasAU/stack/commit/4d8832a1705a6799a49f3da9f29976b5917e3244) Thanks [@borisno2](https://github.com/borisno2)! - Scaffolds against the core release that adds `evaluateCreateWhenOmitted` and the MCP junction and negation fixes.

- [#2835](https://github.com/OpenSaasAU/stack/pull/2835) [`fca3837`](https://github.com/OpenSaasAU/stack/commit/fca3837a2e6527d4fb7d0722642e3162387f64c0) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

- [#2853](https://github.com/OpenSaasAU/stack/pull/2853) [`5ed1a88`](https://github.com/OpenSaasAU/stack/commit/5ed1a8852b7951d54356f9add16971b6ba9382de) Thanks [@borisno2](https://github.com/borisno2)! - Refresh the templates for the admin UI's foreign-key ownership change ([#2850](https://github.com/OpenSaasAU/stack/issues/2850))

- [#2837](https://github.com/OpenSaasAU/stack/pull/2837) [`e79f276`](https://github.com/OpenSaasAU/stack/commit/e79f276d2a5ea8a49e70c018a84cd8af5fd5c231) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

## 0.4.0-alpha.20

### Patch Changes

- [#2826](https://github.com/OpenSaasAU/stack/pull/2826) [`33c1093`](https://github.com/OpenSaasAU/stack/commit/33c1093acb5ca098d840c72a607070864b310927) Thanks [@borisno2](https://github.com/borisno2)! - Scaffold projects on Prisma ORM 8.0.0-rc.29 and the `prisma` CLI 8.0.0-rc.45.

## 0.4.0-alpha.19

### Patch Changes

- [#2816](https://github.com/OpenSaasAU/stack/pull/2816) [`8fab29b`](https://github.com/OpenSaasAU/stack/commit/8fab29b54390c7d7feb55fc8995aea8ff7f6d705) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

- [#2794](https://github.com/OpenSaasAU/stack/pull/2794) [`c0f98a3`](https://github.com/OpenSaasAU/stack/commit/c0f98a3a10026b2970abee79074cec7230f535f3) Thanks [@dependabot](https://github.com/apps/dependabot)! - Scaffold projects on the `prisma` CLI 8.0.0-rc.43.

## 0.4.0-alpha.18

### Patch Changes

- [#2810](https://github.com/OpenSaasAU/stack/pull/2810) [`9c98a63`](https://github.com/OpenSaasAU/stack/commit/9c98a63d9ac2d5e4a944681a7382e19c40d9d57c) Thanks [@borisno2](https://github.com/borisno2)! - Add `opensaas graph diff <base> <head> <patterns>`, which runs one set of patterns over two graphs and prints, as markdown for a pull request comment, only the violations the head adds. Violations do not fail it.

  ```bash
  opensaas graph index . --out head.json
  git checkout --detach "$BASE_SHA" && opensaas graph index . --out base.json
  opensaas graph diff base.json head.json patterns/ --out comment.md
  ```

  The first line is `<!-- opensaas-graph-diff -->`, so a workflow can find and update its own comment. A violation counts as new when no violation of the same pattern on the base has the same file and reason.

## 0.4.0-alpha.17

### Patch Changes

- [#2800](https://github.com/OpenSaasAU/stack/pull/2800) [`5e6d099`](https://github.com/OpenSaasAU/stack/commit/5e6d099b2b659fed7c221197d8663e44933da842) Thanks [@borisno2](https://github.com/borisno2)! - `opensaas generate` no longer writes narration comments into generated files; each keeps its DO NOT EDIT header and the TSDoc on its exports.

## 0.4.0-alpha.16

### Patch Changes

- [#2798](https://github.com/OpenSaasAU/stack/pull/2798) [`834dfa1`](https://github.com/OpenSaasAU/stack/commit/834dfa11780412655d0ec1add7e770798de9c4a9) Thanks [@borisno2](https://github.com/borisno2)! - Pick up the stack-cli hub-file change in graph publish

## 0.4.0-alpha.15

### Patch Changes

- [#2722](https://github.com/OpenSaasAU/stack/pull/2722) [`aec9776`](https://github.com/OpenSaasAU/stack/commit/aec9776bc911c48e82f1392ce1a3a58b7b4acd78) Thanks [@dependabot](https://github.com/apps/dependabot)! - Refresh templates for the latest stack release.

## 0.4.0-alpha.14

### Patch Changes

- [#2729](https://github.com/OpenSaasAU/stack/pull/2729) [`44c4411`](https://github.com/OpenSaasAU/stack/commit/44c4411bf4401b422f191fff8792ad4a3a3d7ad6) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

- [#2766](https://github.com/OpenSaasAU/stack/pull/2766) [`865f18b`](https://github.com/OpenSaasAU/stack/commit/865f18bfc20af6621ce08175b7a366ab6e4847b8) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

## 0.4.0-alpha.13

### Patch Changes

- [#2752](https://github.com/OpenSaasAU/stack/pull/2752) [`b2aae65`](https://github.com/OpenSaasAU/stack/commit/b2aae652f937eab5cccf33153275ccc0fe0f49b0) Thanks [@borisno2](https://github.com/borisno2)! - Pick up the `@opensaas/stack-core` MCP custom tool snapshot fix.

- [#2728](https://github.com/OpenSaasAU/stack/pull/2728) [`778bbad`](https://github.com/OpenSaasAU/stack/commit/778bbad77fb79791992a17ba03569f0fe7489470) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

- [#2727](https://github.com/OpenSaasAU/stack/pull/2727) [`075866f`](https://github.com/OpenSaasAU/stack/commit/075866fea981164feef7f436e4f4fdf0223ec832) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

- [#2747](https://github.com/OpenSaasAU/stack/pull/2747) [`8a706d0`](https://github.com/OpenSaasAU/stack/commit/8a706d0c6ab28c19c9f4c4121fe2fbde457dbdda) Thanks [@borisno2](https://github.com/borisno2)! - Templates pick up the procedure host and client fixes in `@opensaas/stack-core`.

- [#2745](https://github.com/OpenSaasAU/stack/pull/2745) [`63d8d90`](https://github.com/OpenSaasAU/stack/commit/63d8d909261f72cd2963bcfe25bdd1565c592a6f) Thanks [@borisno2](https://github.com/borisno2)! - Templates pick up the `@opensaas/stack-core` fix for plugins extending a list's MCP settings.

- [#2746](https://github.com/OpenSaasAU/stack/pull/2746) [`f194b5d`](https://github.com/OpenSaasAU/stack/commit/f194b5db0f47da501e1323beb680628083b6d131) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

- [#2749](https://github.com/OpenSaasAU/stack/pull/2749) [`9d2bbea`](https://github.com/OpenSaasAU/stack/commit/9d2bbea702e54f45e547189be13a616e503c65d6) Thanks [@borisno2](https://github.com/borisno2)! - Scaffold against the stack release that adds opt-in CORS to the procedure host.

- [#2726](https://github.com/OpenSaasAU/stack/pull/2726) [`d134af5`](https://github.com/OpenSaasAU/stack/commit/d134af56b45ba7154b372c90142a95fea3f04bc0) Thanks [@borisno2](https://github.com/borisno2)! - Refresh the with-auth template: `next build` now warns when `BETTER_AUTH_URL` is unset.

- [#2740](https://github.com/OpenSaasAU/stack/pull/2740) [`2cc040a`](https://github.com/OpenSaasAU/stack/commit/2cc040a08c769a7ff4df3eee132d6b6138df8c31) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

- [#2755](https://github.com/OpenSaasAU/stack/pull/2755) [`fca75e2`](https://github.com/OpenSaasAU/stack/commit/fca75e2a8bd2e0262500540336cd815c3c8f5acf) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

## 0.4.0-alpha.12

### Patch Changes

- [#2701](https://github.com/OpenSaasAU/stack/pull/2701) [`4689429`](https://github.com/OpenSaasAU/stack/commit/468942978af8cff1465b80032ee6b66968ca60de) Thanks [@borisno2](https://github.com/borisno2)! - Starter templates drop `item!` in field access rules.

- [#2702](https://github.com/OpenSaasAU/stack/pull/2702) [`49c4c52`](https://github.com/OpenSaasAU/stack/commit/49c4c52d7cb0767785ba38e90db24cdb5324fd0b) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

- [#2700](https://github.com/OpenSaasAU/stack/pull/2700) [`1ed7a39`](https://github.com/OpenSaasAU/stack/commit/1ed7a39aabda4975647d8f4e1547188d3c47bd9b) Thanks [@borisno2](https://github.com/borisno2)! - A self-referential relationship picker no longer offers the row being edited as its own target. `ui.labelField` is now documented for lists without a `name` or `title` field.

## 0.4.0-alpha.11

### Patch Changes

- [#2695](https://github.com/OpenSaasAU/stack/pull/2695) [`125850b`](https://github.com/OpenSaasAU/stack/commit/125850b5fdd22b491d43ee3f3a75d68c2d805632) Thanks [@borisno2](https://github.com/borisno2)! - Templates pick up `@opensaas/stack-cli`'s graph import-name inference.

## 0.4.0-alpha.10

### Patch Changes

- [#2691](https://github.com/OpenSaasAU/stack/pull/2691) [`c685815`](https://github.com/OpenSaasAU/stack/commit/c6858153583ae94a2345059efd72d10d013e5ec8) Thanks [@borisno2](https://github.com/borisno2)! - `opensaas graph publish` now sends the graph it was given, and gzips the body.

  `GraphPublishPayload` gains `graph: { version: 1, nodes, edges }`, in the shape `opensaas graph index` writes, with every edge whose `resolution` is `package` or `builtin` left out. Each edge keeps its imported `names`. The body is sent with `Content-Encoding: gzip`, so the results store must accept a gzipped body before you upgrade:

  ```json
  {
    "repository": "owner/name",
    "commit": "<sha>",
    "patterns": [],
    "graph": { "version": 1, "nodes": [], "edges": [] }
  }
  ```

## 0.4.0-alpha.9

### Patch Changes

- [#2682](https://github.com/OpenSaasAU/stack/pull/2682) [`724abf7`](https://github.com/OpenSaasAU/stack/commit/724abf71eb59407230b18f1b7f8a4c7388a188aa) Thanks [@borisno2](https://github.com/borisno2)! - Remove the unused `session.getSession` stub from the starter template config.

- [#2687](https://github.com/OpenSaasAU/stack/pull/2687) [`57bcc66`](https://github.com/OpenSaasAU/stack/commit/57bcc6624ce310fe0e89d69d61023ea515301681) Thanks [@borisno2](https://github.com/borisno2)! - Add `opensaas graph publish <graph> <patterns>`, which runs the patterns like `graph run` and POSTs the results as JSON to a results store with `Authorization: Bearer <token>`. Violations alone do not fail it; a missing URL or token, a failed request or a non-2xx answer exits 1 with the status and body.

  The URL comes from `--url`, else `OPENSAAS_GRAPH_PUBLISH_URL`, and the token from `--token`, else `OPENSAAS_GRAPH_PUBLISH_TOKEN`; a flag wins over its variable. Prefer the variable for the token in CI, since a flag can show in logs and process lists. The repository comes from `--repository owner/name`, else `GITHUB_REPOSITORY`, and the commit from `GITHUB_SHA`, else `git rev-parse HEAD`.

  ```yaml
  - run: pnpm dlx @opensaas/stack-cli graph index . --out graph.json
  - run: pnpm dlx @opensaas/stack-cli graph publish graph.json patterns
    env:
      OPENSAAS_GRAPH_PUBLISH_URL: ${{ vars.OPENSAAS_GRAPH_PUBLISH_URL }}
      OPENSAAS_GRAPH_PUBLISH_TOKEN: ${{ secrets.OPENSAAS_GRAPH_PUBLISH_TOKEN }}
  ```

  The payload type, `GraphPublishPayload`, is exported from `@opensaas/stack-cli/graph`:

  ```json
  {
    "repository": "owner/name",
    "commit": "<sha>",
    "patterns": [
      {
        "name": "client-server",
        "description": "…",
        "exemplars": ["path/a.ts"],
        "violations": [{ "file": "path/b.ts", "chain": ["path/b.ts", "path/c.ts"], "reason": "…" }]
      }
    ]
  }
  ```

## 0.4.0-alpha.8

### Patch Changes

- [#2609](https://github.com/OpenSaasAU/stack/pull/2609) [`8e35ee2`](https://github.com/OpenSaasAU/stack/commit/8e35ee219a00c975f7b014a5de106e8bd29a30cf) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

- [#2555](https://github.com/OpenSaasAU/stack/pull/2555) [`a420d28`](https://github.com/OpenSaasAU/stack/commit/a420d28916d32a52e489b862d87de76fc95fe6ac) Thanks [@dependabot](https://github.com/apps/dependabot)! - Scaffold projects on Prisma ORM 8.0.0-rc.28 and the `prisma` CLI 8.0.0-rc.40, with the platform packages and `pg` listed.

## 0.4.0-alpha.7

### Patch Changes

- [#2651](https://github.com/OpenSaasAU/stack/pull/2651) [`871dbd7`](https://github.com/OpenSaasAU/stack/commit/871dbd7ba8ff2e70d85aef6b763ff01d5c799e18) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

- [#2648](https://github.com/OpenSaasAU/stack/pull/2648) [`0398307`](https://github.com/OpenSaasAU/stack/commit/039830752db3bcff8f69c341815091df9a3abcb6) Thanks [@borisno2](https://github.com/borisno2)! - `validateProjectName` now returns the validated name, removing an unreachable exit branch in the CLI.

- [#2654](https://github.com/OpenSaasAU/stack/pull/2654) [`d18ed78`](https://github.com/OpenSaasAU/stack/commit/d18ed789e1ae3442335ca43dbd30b061a2bbe87c) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

- [#2650](https://github.com/OpenSaasAU/stack/pull/2650) [`765ec69`](https://github.com/OpenSaasAU/stack/commit/765ec69899f562f846846ded842d3ba583107b66) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

## 0.4.0-alpha.6

### Patch Changes

- [#2582](https://github.com/OpenSaasAU/stack/pull/2582) [`ca879cc`](https://github.com/OpenSaasAU/stack/commit/ca879ccfcb19336f9f2fb377537310ffc1df6a0b) Thanks [@borisno2](https://github.com/borisno2)! - Procedure host refusals: a described `z.json()` is reported at its own path, a recursive union with an enum-keyed record is no longer mistaken for `z.json()`, and a null list in `config` is a `ProcedureHostError`.

- [#2581](https://github.com/OpenSaasAU/stack/pull/2581) [`8890a28`](https://github.com/OpenSaasAU/stack/commit/8890a28578c32504c51897462cf672051076290e) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

- [#2632](https://github.com/OpenSaasAU/stack/pull/2632) [`1156e6e`](https://github.com/OpenSaasAU/stack/commit/1156e6ea933573dcf0265281273e46e16b6c779c) Thanks [@borisno2](https://github.com/borisno2)! - Remove non-API source comments; behaviour is unchanged. Scaffolded starter templates no longer carry explanatory comments.

## 0.4.0-alpha.5

### Minor Changes

- [#2568](https://github.com/OpenSaasAU/stack/pull/2568) [`339d7ba`](https://github.com/OpenSaasAU/stack/commit/339d7ba9de66b9248a0112735106dd4b61570485) Thanks [@borisno2](https://github.com/borisno2)! - The `with-auth` template now writes its post mutations as procedures and ships lint guardrails.

  A scaffolded auth app gets:

  - `lib/procedures.ts`: `createPost`, `updatePost`, `publishPost` and `deletePost`, each with Zod input and output, declared failures, `access: ({ session }) => session?.actor?.kind === 'human'` and `expose: ['web']`
  - `lib/server.ts`: the one module that imports `getContext`, exporting `callProcedure`, `getServerContext()` and the HTTP host served at `app/api/procedures/[name]/route.ts`
  - a `/posts` page that reads through `getServerContext()`, creates through a server action that only calls a procedure and redirects, and updates, publishes and deletes through the typed browser client
  - `eslint.config.js`, run by `pnpm lint`, which refuses any other import of the context factory and allows `'use server'` only in `lib/actions/*.ts` and the admin page, and refuses `withSession` and `sudo` calls there, over TypeScript and JavaScript files alike

  ```typescript
  // lib/actions/posts.ts
  'use server'

  import { redirect } from 'next/navigation'
  import { callProcedure } from '@/lib/server'

  export async function publishPostAction(id: string) {
    const result = await callProcedure('publishPost', { id })
    if (!result.success) return { error: result.error.message }
    redirect('/posts')
  }
  ```

  The lint rules are a guardrail, not a security boundary: list access control is what protects the data. The unused `lib/actions/users.ts` is removed.

### Patch Changes

- [#2559](https://github.com/OpenSaasAU/stack/pull/2559) [`9ead1d9`](https://github.com/OpenSaasAU/stack/commit/9ead1d9233bde5ce9c5396fd56b43227cbeabd7a) Thanks [@borisno2](https://github.com/borisno2)! - Scaffolded apps pick up `session.actor` on host-built sessions.

- [#2549](https://github.com/OpenSaasAU/stack/pull/2549) [`d7d8b10`](https://github.com/OpenSaasAU/stack/commit/d7d8b1039447305165ffbd1e302f6a320fa93b1a) Thanks [@borisno2](https://github.com/borisno2)! - Fix admin UI behaviour agreed in the expectations review: unknown list URLs and trailing segments 404, a failed Dashboard count says "Count unavailable", a list page past the end moves to the last page, a filter chip notes "no field called …", the Filter builder reads "at least"/"greater than" when typed, the item page is titled with its label, delete names the item and confirms "Item deleted" on the list, an unreachable server says the save may or may not have happened, creating shows "Creating…", an image field shows the file its value holds and drops a stale preview, and a date-time picker opens on its current value.

- [#2553](https://github.com/OpenSaasAU/stack/pull/2553) [`299fd83`](https://github.com/OpenSaasAU/stack/commit/299fd83a50593f4e8eee0265253b750964fd2327) Thanks [@borisno2](https://github.com/borisno2)! - A procedure can run several operations atomically and throw a named failure that rolls them back.

  `run` opens no transaction of its own. Wrap the writes that must succeed together in `context.transaction`; its context is narrowed like the procedure's own (no `sudo`, `unsafe`, `withSession` or `serverAction`, at runtime as well as in the type) and keeps `.forUpdate()` and `advisoryLock`. Declare the outcomes a caller should handle in `failures`, and throw what `fail` constructs:

  ```typescript
  import * as z from 'zod'
  import { procedure } from '@/.opensaas/procedures'

  export const bookSlot = procedure({
    description: 'Book a place in a slot',
    input: z.object({ slotId: z.string() }),
    output: z.object({ bookingId: z.string() }),
    failures: { SLOT_FULL: 'The slot has no places left', NO_SLOT: 'No such slot' },
    access: ({ session }) => session !== null,
    expose: ['web'],
    run: async ({ input, context, fail }) =>
      context.transaction(async (tx) => {
        const held = await tx.db.Slot.where({ id: { equals: input.slotId } })
          .forUpdate()
          .first()
        if (held === null) throw fail('NO_SLOT')

        const booking = await tx.db.Booking.create({ data: { slotId: input.slotId } })
        const slot = await tx.db.Slot.where({ id: { equals: input.slotId } }).first()
        const { taken } = await tx.db.Booking.where({ slotId: { equals: input.slotId } }).aggregate(
          (aggregate) => ({ taken: aggregate.count() }),
        )
        // Thrown after the write: the booking is rolled back.
        if (booking === null || slot === null || taken > slot.capacity) throw fail('SLOT_FULL')
        return { bookingId: booking.id }
      }),
  })
  ```

  `fail` accepts only the codes the procedure declares, so an undeclared code is a compile error, and `ProcedureResultOf<typeof bookSlot>` exposes the declared codes beside the reserved ones. Over HTTP a declared failure answers 200 with `{ success: false, error: { code, message } }`; `VALIDATION` stays 400 with field errors and `RETRY` and `CONFLICT` stay 409. Nothing retries a `RETRY` automatically: it reports that the transaction rolled back, not that work outside it was undone.

  Things to know:

  - `throw` a failure. One returned from `run` or from a transaction callback is treated as thrown, so it still rolls the transaction back and answers its code.
  - A code is upper-case letters, digits and `_`. Declaring a reserved code (`UNAUTHENTICATED`, `DENIED`, `INVALID_INPUT`, `VALIDATION`, `RETRY`, `CONFLICT`, `INTERNAL`) is a compile error and is refused when the procedure is defined.
  - Output is parsed after `run` returns, so output that fails its schema is `INTERNAL` and does not undo a transaction that already committed.
  - A defined procedure's `access` and `run` now take the application context (`{ context }` and `{ input, context }`) and narrow it themselves. This only matters to code that called them directly instead of going through a host.

  See ADR-0086.

- [#2493](https://github.com/OpenSaasAU/stack/pull/2493) [`f4975cd`](https://github.com/OpenSaasAU/stack/commit/f4975cdac9645c4732fb2a70440d6bc17e7315b9) Thanks [@borisno2](https://github.com/borisno2)! - The auth template ignores `DISABLE_RATE_LIMITING` under `NODE_ENV=production`, ships a commented `advanced.ipAddress` block, and no longer ships the variable active in `.env.example`.

- [#2471](https://github.com/OpenSaasAU/stack/pull/2471) [`4b768f2`](https://github.com/OpenSaasAU/stack/commit/4b768f232d8fed6af88b292e469e05ffb5203983) Thanks [@borisno2](https://github.com/borisno2)! - Internal restructuring: every write return now goes through Field Visibility's read funnel and carries the visible-row brand.

- [#2451](https://github.com/OpenSaasAU/stack/pull/2451) [`28ff344`](https://github.com/OpenSaasAU/stack/commit/28ff34407741a466cafd21048a8e385b7800652e) Thanks [@borisno2](https://github.com/borisno2)! - Contract derivation, the constraint map and generate-time field-name validation read names and foreign-key ownership from the List member table; the contract is unchanged.
  A `db.indexes`/`db.foreignKeys` entry naming a field with a `computed` descriptor is now refused by name at generate.

- [#2549](https://github.com/OpenSaasAU/stack/pull/2549) [`d7d8b10`](https://github.com/OpenSaasAU/stack/commit/d7d8b1039447305165ffbd1e302f6a320fa93b1a) Thanks [@borisno2](https://github.com/borisno2)! - Bulk actions run in one transaction, and the selection bar behaves like Row actions

  A Bulk action's handler now runs inside one transaction, with its `context` bound
  to it, so a handler that throws part way rolls back every write it made. Keep slow
  external calls out of the handler, since they hold the transaction open.

  In the list view, a Bulk action that cannot reach the server says the result is
  unknown and refreshes. The selection bar is disabled while one runs, and the table
  stays on the current page afterwards. The status line can be dismissed. A refused
  row delete says it may already be gone, or the session may not have access.

  Confirmations now pluralise by English rules ("Delete 2 categories"). A list with
  an irregular plural sets `ui.plural`:

  ```typescript
  const Person = list({ fields: { name: text() }, ui: { plural: 'People' } })
  ```

- [#2549](https://github.com/OpenSaasAU/stack/pull/2549) [`d7d8b10`](https://github.com/OpenSaasAU/stack/commit/d7d8b1039447305165ffbd1e302f6a320fa93b1a) Thanks [@borisno2](https://github.com/borisno2)! - Brand the admin, name lists in the plural, and theme under a strict CSP

  `ui.brand` sets the name, and an optional logo, that the admin shows in place of
  "OpenSaas Admin":

  ```typescript
  export default config({
    db: { provider: 'postgresql' },
    lists: {},
    ui: { brand: { name: 'Acme Console', logo: '/acme.svg' } },
  })
  ```

  Lists are now named in the plural in the sidebar, on list pages, on the
  dashboard and in "Back to …" links, using `ui.plural` when a list sets one.

  `AdminUI` takes a `nonce` for the inline style that carries `ui.theme`. The sidebar
  no longer marks a list active on another list whose URL starts with its own
  (`/post` on `/post-tag`).

- [#2431](https://github.com/OpenSaasAU/stack/pull/2431) [`6422e97`](https://github.com/OpenSaasAU/stack/commit/6422e97c0a5e22a3ae19c5cb2fbe9a076feee34e) Thanks [@borisno2](https://github.com/borisno2)! - Add client-safe entry points so `next build --webpack` builds the admin

  A `'use client'` module that imported from `@opensaas/stack-core` or `@opensaas/stack-ui` pulled the
  server graph into the browser bundle, and webpack refused it (`UnhandledSchemeError: node:async_hooks`).
  Turbopack tolerated the same graph, so only `next build --webpack` failed. The admin's own client
  components now import from two new entries that reach nothing server-side:

  - `@opensaas/stack-core/client-safe` — `getUrlKey`, `getListKeyFromUrl`, `resolveListKeyFromUrl` and the
    filter-query helpers (`parseFilterQuery`, `serializeFilterQuery`, `recordIdFilterToken`, …). The root
    entry still exports the same bindings.
  - `@opensaas/stack-ui/cells` — the cell components and `registerCellComponent`.

  A field-registration module in your app should import from these, never from a package root:

  ```ts
  // lib/register-fields.ts
  'use client'

  // Before: pulled AdminUI and the server graph into the client bundle
  // import { registerFieldComponent } from '@opensaas/stack-ui'
  import { registerFieldComponent } from '@opensaas/stack-ui/fields'
  import { registerCellComponent } from '@opensaas/stack-ui/cells'
  import { getUrlKey } from '@opensaas/stack-core/client-safe'
  ```

  The rag and tiptap registration modules now do the same.

- [#2480](https://github.com/OpenSaasAU/stack/pull/2480) [`846f622`](https://github.com/OpenSaasAU/stack/commit/846f622c7e2f080c1d746f7ccd284fba214f5b6a) Thanks [@borisno2](https://github.com/borisno2)! - Fix part columns of a multi-column field without `assembleColumns` reaching a session the field's own `read` rule denies.

- [#2562](https://github.com/OpenSaasAU/stack/pull/2562) [`76fce00`](https://github.com/OpenSaasAU/stack/commit/76fce00b7ea85b0ac2af8d4f979757d1600912e9) Thanks [@borisno2](https://github.com/borisno2)! - Scaffolded apps can call procedures in-process with `createServerCaller`.

- [#2549](https://github.com/OpenSaasAU/stack/pull/2549) [`d7d8b10`](https://github.com/OpenSaasAU/stack/commit/d7d8b1039447305165ffbd1e302f6a320fa93b1a) Thanks [@borisno2](https://github.com/borisno2)! - Save on an admin edit page now stays on the item

  **Save** writes the changed fields and stays on the item, showing "Saved." in the admin's notice. A new **Save and close** button keeps the old behaviour of returning to the list with "Changes saved". Pressing Enter in a field saves and stays. Creating a new item and saving a singleton are unchanged.

  `ItemFormClient` also takes `itemLabel`, which names the item in its delete confirmation:

  ```tsx
  <ItemFormClient listKey="Post" urlKey="post" mode="edit" itemLabel="Hello world" {...props} />
  ```

- [#2425](https://github.com/OpenSaasAU/stack/pull/2425) [`bc97369`](https://github.com/OpenSaasAU/stack/commit/bc973693857be40587c0c6903557cf32fe118ce5) Thanks [@borisno2](https://github.com/borisno2)! - Resolve Session vocabulary answers lazily, one question at a time

  A list's Session vocabulary no longer resolves every rule of the list on the first ask. Each answer (an operation, a field's `read`/`create`/`update`, `filterable`, `sortable`) is asked only when a consumer needs it, and is memoised on its own for the context's life, so asking a related list's `query` and one field's `filterable` asks only those two rules. The whole vocabulary is assembled from the same answers, so no rule is asked twice per context.

  The admin's list view filter labels, Relationship table column labels and link controls, item form relationship options and operation gates ask a related list only the questions they need.

  `resolveNavCounts` behaviour changes:

  - A list whose vocabulary read fails is now omitted and logged instead of rejecting the whole call.
  - A framework's control flow (`redirect()`, `notFound()`) raised by a list's count call (`aggregate`) was previously caught, logged and the badge dropped; it now propagates out of `resolveNavCounts`, as control flow from the vocabulary read already did.

- [#2474](https://github.com/OpenSaasAU/stack/pull/2474) [`9774d08`](https://github.com/OpenSaasAU/stack/commit/9774d082befd990e392748487bab65fbd916c27c) Thanks [@borisno2](https://github.com/borisno2)! - Internal restructuring: Field Visibility gains a single traversal for reads and write returns with no relation nodes, behind an internal switch that defaults to the existing walks.

- [#2547](https://github.com/OpenSaasAU/stack/pull/2547) [`878c2ca`](https://github.com/OpenSaasAU/stack/commit/878c2ca8c30b0f7862ce71d639af00bacca7fa6d) Thanks [@borisno2](https://github.com/borisno2)! - Define an application action once as a procedure and call it over HTTP.

  `opensaas generate` now writes `.opensaas/procedures.ts`, a `procedure` builder typed to your own `Context`. Keep procedures in a registry module of your own (never in `opensaas.config.ts`) and serve it with `createProcedureHandler` from `@opensaas/stack-core/procedures`:

  ```typescript
  // lib/procedures.ts
  import * as z from 'zod'
  import { procedure } from '@/.opensaas/procedures'

  export const procedures = {
    createPost: procedure({
      description: 'Create a draft post authored by the caller',
      input: z.object({ title: z.string().min(1) }),
      output: z.object({ id: z.string(), title: z.string() }),
      access: ({ session }) => session !== null,
      expose: ['web'],
      run: async ({ input, context }) => {
        const post = await context.db.Post.create({ data: { title: input.title } })
        if (post === null) throw new Error('Post was not created')
        return post
      },
    }),
  }

  // app/api/procedures/[name]/route.ts
  import { createProcedureHandler } from '@opensaas/stack-core/procedures'
  import { getContext } from '@/.opensaas/context'
  import { procedures } from '@/lib/procedures'
  import { auth } from '@/lib/auth'

  export const POST = createProcedureHandler({
    procedures,
    getContext,
    getSession: async (request) => {
      const result = await auth.api.getSession({ headers: request.headers })
      return result ? { userId: result.user.id } : null
    },
    allowedOrigins: ['http://localhost:3000'],
  })
  ```

  A caller POSTs JSON to `/api/procedures/<name>`. A call that reaches the procedure pipeline gets `{ success: true, data }` or `{ success: false, error: { code, message, fieldErrors? } }`. Transport failures do not use that envelope: 404 (unknown or unexposed name), 405 (not `POST`), 413 (body too large) and 415 (not `application/json`) answer `{ error: "<message>" }` with `error` as a string, so branch on the status first. Description, input, output, access and a non-empty `expose` are required. `run` receives `db`, `session`, `storage` and `plugins` only. A cookie request must come from an allowed origin, any `Authorization` header is refused, and unknown and unexposed names both answer 404. A default `z.object` output schema removes keys it does not declare and a strict one refuses them; a schema that does neither returns whatever `run` returned, and refusing such schemas when the host is created is [#2535](https://github.com/OpenSaasAU/stack/issues/2535). See ADR-0086.

- [#2420](https://github.com/OpenSaasAU/stack/pull/2420) [`4374e65`](https://github.com/OpenSaasAU/stack/commit/4374e651496547cafd7094fbd8330620b088a2ff) Thanks [@borisno2](https://github.com/borisno2)! - `checkFieldAccess` and `isListQueryStaticallyDenied` are gone from core's entry points, nav counts read the Session vocabulary, and the vocabulary rethrows only real framework control flow

  The admin reads the Session vocabulary instead of evaluating access rules itself, so the field-access evaluator leaves `@opensaas/stack-core/internal`, and `isListQueryStaticallyDenied` leaves the root entry point.

  `resolveNavCounts` counts a list only where the session's vocabulary does not deny `query`. A `query` rule returning `null` or `undefined` now shows no nav count instead of a `0`, and a context that resolves no vocabulary counts nothing.

  A rule that throws while the vocabulary or MCP decides what to advertise is rethrown only when it is framework control flow: a string `digest` starting with one of Next.js's control-flow prefixes (`NEXT_REDIRECT`, `NEXT_HTTP_ERROR_FALLBACK`, `NEXT_NOT_FOUND`, `DYNAMIC_SERVER_USAGE`, `BAILOUT_TO_CLIENT_SIDE_RENDERING`, `HANGING_PROMISE_REJECTION`, `NEXT_PRERENDER_INTERRUPTED`), or React's postpone. As Next's `unstable_rethrow` does, an `Error` whose `cause` chain reaches one of those has that cause rethrown, so a rule wrapping `redirect()` in `new Error(message, { cause })` still redirects. Any other throw, including one carrying an unrelated `digest` or an unrelated `cause`, denies that answer and logs a warning.

  `isHookOnlyField(field)` is added to `@opensaas/stack-core/internal`, so the admin marks a Hook-only field without reading its `access` itself.

- [#2516](https://github.com/OpenSaasAU/stack/pull/2516) [`9f17366`](https://github.com/OpenSaasAU/stack/commit/9f17366402cb263793d2a38c8ca52791ed79be1b) Thanks [@borisno2](https://github.com/borisno2)! - Scaffolded apps pick up the object form of `needs`.

- [#2412](https://github.com/OpenSaasAU/stack/pull/2412) [`ad85f09`](https://github.com/OpenSaasAU/stack/commit/ad85f095916eae5500e6e6b7e77e1ccbff24fa36) Thanks [@borisno2](https://github.com/borisno2)! - Track the stack's Session vocabulary release

- [#2475](https://github.com/OpenSaasAU/stack/pull/2475) [`756558e`](https://github.com/OpenSaasAU/stack/commit/756558eee7b8723827ff8770f0b346b43b4bd895) Thanks [@borisno2](https://github.com/borisno2)! - Internal restructuring: Field Visibility's single traversal now also handles reads with plain includes, behind the same internal switch, which still defaults to the existing walks.

- [#2470](https://github.com/OpenSaasAU/stack/pull/2470) [`df46667`](https://github.com/OpenSaasAU/stack/commit/df466677dd0d9a1b3de7cda12cd3901e656b8b3a) Thanks [@borisno2](https://github.com/borisno2)! - Internal restructuring: Field Visibility's tests now run through the secured surface, and its field-strip step drops an unused depth parameter.

- [#2549](https://github.com/OpenSaasAU/stack/pull/2549) [`d7d8b10`](https://github.com/OpenSaasAU/stack/commit/d7d8b1039447305165ffbd1e302f6a320fa93b1a) Thanks [@borisno2](https://github.com/borisno2)! - A Preset view's plain dates on timestamp fields now mean the viewer's local day

  The admin records the browser's time zone in an `opensaas-tz` cookie, and `ListView` reads a preset's plain `YYYY-MM-DD` days on timestamp fields as that day in the zone, so "Published today" is today wherever the admin is:

  ```ts
  presets: [{ key: 'launch-day', label: 'Launch day', search: 'publishedAt:2026-08-04' }]
  ```

  Opened in Sydney, this covers 4 August from 00:00 to 23:59 Sydney time instead of the UTC day. A plain date typed into a URL stays the UTC day. A host that knows the zone another way can pass it:

  ```tsx
  <ListView
    context={context}
    config={config}
    listKey="Post"
    preset="launch-day"
    timeZone="Australia/Sydney"
  />
  ```

- [#2566](https://github.com/OpenSaasAU/stack/pull/2566) [`e06f639`](https://github.com/OpenSaasAU/stack/commit/e06f639fb3099b71586771008bdf0be5f9a5f93d) Thanks [@borisno2](https://github.com/borisno2)! - Scaffolded apps can serve their procedures as MCP tools.

- [#2546](https://github.com/OpenSaasAU/stack/pull/2546) [`a2598d5`](https://github.com/OpenSaasAU/stack/commit/a2598d5613274027b3c9500ad99f4b352547cecf) Thanks [@borisno2](https://github.com/borisno2)! - MCP write tools are now opt-in per list. This changes a default.

  Enabling MCP gives each list its `list_<list>_query` tool and no generated `create`, `update` or `delete` tool. A list enables each write tool deliberately in its own `mcp.tools`; a write tool it has not enabled is neither listed nor callable (`Unknown tool`). An enabled tool still runs the list's access control, hooks and scopes. Custom and plugin tools are unchanged.

  ```typescript
  Post: list({
    fields: { title: text() },
    mcp: { tools: { create: true, update: true } }, // delete stays off
  })
  ```

  `mcp.defaultTools` now takes `read` only. A config setting `create`, `update` or `delete` there, even to `false`, is refused by `config()` and `createMcpHandlers` with an error naming `lists.<List>.mcp.tools.<operation>`. `config()` refuses it even when `mcp.enabled` is not `true`, so an app with MCP switched off and the old `defaultTools` shape must remove those keys too.

  To keep a list's write tools, move them onto the list:

  ```typescript
  // Before
  mcp: { enabled: true, defaultTools: { read: true, create: true, update: true, delete: true } }

  // After
  mcp: { enabled: true, defaultTools: { read: true } }
  // and on each list agents may write to:
  Post: list({ fields: { /* ... */ }, mcp: { tools: { create: true, update: true, delete: true } } })
  ```

- [#2468](https://github.com/OpenSaasAU/stack/pull/2468) [`94e8358`](https://github.com/OpenSaasAU/stack/commit/94e8358c069e34b96ee2f75e9581029572abbe59) Thanks [@borisno2](https://github.com/borisno2)! - Cover the delete path's Session vocabulary clear with a test.

- [#2444](https://github.com/OpenSaasAU/stack/pull/2444) [`6840f89`](https://github.com/OpenSaasAU/stack/commit/6840f89e366f6e52bbe0612628169db6f83fd566) Thanks [@borisno2](https://github.com/borisno2)! - Add an internal List member resolver that answers, once per list, what each usable name on a list is. No call site uses it yet.

- [#2426](https://github.com/OpenSaasAU/stack/pull/2426) [`a4dcb7e`](https://github.com/OpenSaasAU/stack/commit/a4dcb7e45a3aadab0251121d566520cee027b654) Thanks [@borisno2](https://github.com/borisno2)! - Fix the session vocabulary keeping stale answers: a successful write or committed transaction clears it, `rawOpensaasContext` keeps nothing, and a `resolveOutput` hook no longer waits on its own pending answer.

- [#2428](https://github.com/OpenSaasAU/stack/pull/2428) [`21bce38`](https://github.com/OpenSaasAU/stack/commit/21bce381ec8a4459bd591c3651962c4d6b21f646) Thanks [@borisno2](https://github.com/borisno2)! - Track the stack release that makes the framework control-flow predicate injectable.

- [#2447](https://github.com/OpenSaasAU/stack/pull/2447) [`dff4310`](https://github.com/OpenSaasAU/stack/commit/dff4310b1cbf901f9ba401b85f33b0200fd81179) Thanks [@borisno2](https://github.com/borisno2)! - MCP asks the List member resolver which names a `where`, `orderBy`, write `data` and singleton read accept, and refuses a config `generate` refuses when its handlers are created.

- [#2466](https://github.com/OpenSaasAU/stack/pull/2466) [`5bd3fc6`](https://github.com/OpenSaasAU/stack/commit/5bd3fc6cd474acc1fea2cffa94d85209ddc913a6) Thanks [@borisno2](https://github.com/borisno2)! - A failed declared-rows fetch for a caller-shaped include now poisons its transaction owner, as every other engine read does.

- [#2482](https://github.com/OpenSaasAU/stack/pull/2482) [`bab30df`](https://github.com/OpenSaasAU/stack/commit/bab30dfe01663f03ba49717d5c3d688ef0792f42) Thanks [@borisno2](https://github.com/borisno2)! - Scaffold against the stack release that requires `assembleColumns` on a multi-column field.

- [#2424](https://github.com/OpenSaasAU/stack/pull/2424) [`565c4ca`](https://github.com/OpenSaasAU/stack/commit/565c4ca5de288b8c54cf2e3b5c811b44e913bf47) Thanks [@borisno2](https://github.com/borisno2)! - The engine context answers whether a singleton's row is stored, so `serializeItemForForm` can read a singleton without triggering `get()`'s auto-create.

- [#2420](https://github.com/OpenSaasAU/stack/pull/2420) [`4374e65`](https://github.com/OpenSaasAU/stack/commit/4374e651496547cafd7094fbd8330620b088a2ff) Thanks [@borisno2](https://github.com/borisno2)! - The singleton view and every Create and Delete affordance now read the Session vocabulary

  `SingletonView` shows its editor only when the session's vocabulary for the singleton allows `query`, and offers its create-on-first-save form only where `create` is not denied. An operation rule returning `null` or `undefined` now hides the editor, as the engine already denied the read ([#2382](https://github.com/OpenSaasAU/stack/issues/2382)), and a sudo context on a singleton with no operation rules sees the editor. A query-denied singleton renders the same unavailable state the list view does (`data-slot="singleton-view-unavailable"`), and `get()` is not called for it. If reading the vocabulary throws, the singleton view logs the error and shows a load-failure state for that view (`data-slot="singleton-view-error"`) instead of failing the whole admin page. Framework control flow such as `redirect()` still propagates.

  Create and Delete are offered only where the vocabulary does not deny `create` or `delete`, on top of `ui.hideCreate` and `ui.hideDelete`. This covers the list view's Create link and table Delete, the dashboard's Quick Actions Create links, and the item page's Delete. The `/create` route renders an unavailable state (`data-slot="item-create-unavailable"`) instead of a form where `create` is denied.

  The admin package's own access classification (`isOperationPotentiallyAllowed`, `isFieldPotentiallyWritable`, `markWriteDeniedFields`) is deleted. Nothing in the admin calls an access rule, reads one off a config or calls the field-access evaluator: every affordance reads the vocabulary core resolves, so a write rule that optional-chains `item` is answered as row-dependent rather than as a static deny ([#2383](https://github.com/OpenSaasAU/stack/issues/2383)).

- [#2416](https://github.com/OpenSaasAU/stack/pull/2416) [`495ad87`](https://github.com/OpenSaasAU/stack/commit/495ad87b024a41a1eae4320256ce5106b2d102a1) Thanks [@borisno2](https://github.com/borisno2)! - Relationship tables and item-form relationship lookups read the Session vocabulary

  What a Relationship table tells the browser about its related list now comes from that list's own Session vocabulary rather than from the admin evaluating access rules itself:

  - A related column the session can never read is left out of the columns, field configs, rows, sums and editable columns the client receives.
  - Inline cell edit is offered wherever the related list's vocabulary does not deny the write. A field update rule written as `item?.ownerId === session?.userId` is row-dependent, so owners can edit their own rows inline; the secured commit still decides each row.
  - Remove, disconnect, create and link controls appear only where the related list's (or junction list's) operation is not denied. An operation rule returning `null` or `undefined` now hides them, as the engine denies it.
  - Disconnect and the foreign-key link also need the back-reference field's own `update`; "+ Add" needs its `create`; a junction link needs `create` on both of the junction's foreign keys.
  - A related list the session may not query renders as unavailable, with no columns, rows, count or write controls. A related list the context cannot resolve does the same instead of failing the page.
  - A relationship column's labels, and an item form's relationship options, are looked up only when the session may query the related list.

  ```ts
  // Task.status is inline-editable for the row's assignee
  status: text({
    access: { update: ({ session, item }) => item?.assignee === session?.userId },
  }),
  ```

- [#2478](https://github.com/OpenSaasAU/stack/pull/2478) [`1b45d87`](https://github.com/OpenSaasAU/stack/commit/1b45d877684393fb2dd61ac53ac3e4176fb5b322) Thanks [@borisno2](https://github.com/borisno2)! - Internal restructuring: Field Visibility has one implementation, its single traversal; the old walks, the switch between them and the comparison harness are deleted.

- [#2549](https://github.com/OpenSaasAU/stack/pull/2549) [`d7d8b10`](https://github.com/OpenSaasAU/stack/commit/d7d8b1039447305165ffbd1e302f6a320fa93b1a) Thanks [@borisno2](https://github.com/borisno2)! - Relationship tables page in place, link only unlinked records, and can undo an unlink

  A to-many table on the item page now pages through its rows: the footer reads
  "Showing 11–20 of 42 rows" with Previous and Next, driven by a `<field>Page`
  URL parameter, so each table keeps its own page. `ui.itemView.take` is the page size.

  ```typescript
  posts: relationship({ ref: 'Post.author', many: true, ui: { itemView: { take: 20 } } })
  ```

  "Link" now offers only records not already linked to this one. The
  `relationshipOptions` server action takes `linkableFor`, the parent row's id,
  and leaves out records already linked to that row, through a foreign key or a
  junction list:

  ```typescript
  await context.serverAction({
    listKey: 'Author',
    action: 'relationshipOptions',
    field: 'posts',
    linkableFor: authorId,
  })
  ```

  Each row's label cell links to the related record, so rows open from the
  keyboard. Each ✕ is named for its row ("Unlink “Hello world”"). Unlinking shows
  Undo, and the delete confirmation names the row it deletes.

- [#2424](https://github.com/OpenSaasAU/stack/pull/2424) [`565c4ca`](https://github.com/OpenSaasAU/stack/commit/565c4ca5de288b8c54cf2e3b5c811b44e913bf47) Thanks [@borisno2](https://github.com/borisno2)! - `serializeItemForForm` takes the record's id and reads the row itself

  `serializeItemForForm(context, listKey, id, purpose?)` on `@opensaas/stack-ui/server` now reads the row through the session's own secured surface, so Field Visibility applies every `read` rule, one that depends on the row included. It no longer takes a row, so a row from `context.unsafe`, a `sudo()` read or a hand-built object cannot reach a `'use client'` form: passing one is a compile error.

  The id is parsed against the list's `db.idField`, as an admin URL segment is, so a string route param works for an `int autoincrement` list. The result is `null` when the session may not read the row, when no row has that id, and when the id is not one the list's key type can hold. A to-one relationship comes back as its related id. A to-many relationship is not prefilled. On a singleton list the row is read through `get()` and never auto-created, so a singleton with no stored row answers `null`. The access that applies is that of the context you pass: `context.sudo()` reads as sudo.

  Migration:

  ```tsx
  // Before
  const post = await context.db.Post.where({ id: { equals: params.id } }).first()
  if (post === null) notFound()
  const initialData = await serializeItemForForm(context, 'Post', {
    id: post.id,
    title: post.title,
    status: post.status,
  })

  // After
  const initialData = await serializeItemForForm(context, 'Post', params.id)
  if (initialData === null) notFound()
  ```

- [#2472](https://github.com/OpenSaasAU/stack/pull/2472) [`5850dd6`](https://github.com/OpenSaasAU/stack/commit/5850dd64bbbda381027f344044ebc803cac76958) Thanks [@borisno2](https://github.com/borisno2)! - Internal restructuring: Field Visibility is one module, driven by the resolved read plan alone, and no longer imports the context module.

- [#2549](https://github.com/OpenSaasAU/stack/pull/2549) [`d7d8b10`](https://github.com/OpenSaasAU/stack/commit/d7d8b1039447305165ffbd1e302f6a320fa93b1a) Thanks [@borisno2](https://github.com/borisno2)! - Standalone components report their outcome, and behave like the admin

  `ItemCreateForm` clears and says "Created." after a successful create.
  `ItemEditForm` says "Saved." after a save. Save with nothing changed now says
  "No changes to save." and calls `onUnchanged` only. It no longer falls back to
  `onCancel`, so pass `onUnchanged` to keep leaving the form:

  ```tsx
  <ItemEditForm
    fields={fields}
    initialData={initialData}
    onSubmit={save}
    onCancel={close}
    onUnchanged={close}
  />
  ```

  When a handler throws, the forms and `DeleteButton` now say the outcome is
  unknown instead of showing the browser's raw error. `DeleteButton`'s error is
  now announced to screen readers.

  `ListTable` sorts numbers by value and dates by time, with empty values last.
  Rows with `onRowClick` can be opened with the keyboard.

  `SearchBar`'s ✕ clears the search as well as the box. Its own navigation keeps
  the page's other parameters and starts at page 1.

- [#2415](https://github.com/OpenSaasAU/stack/pull/2415) [`59e8d70`](https://github.com/OpenSaasAU/stack/commit/59e8d70029aa90c01373aa8600a665bc538523ce) Thanks [@borisno2](https://github.com/borisno2)! - `serializeFieldConfigs` now takes the context and the list key, and applies the session's Session vocabulary

  Field configs can no longer reach a client without the session applied. The serialiser on `@opensaas/stack-ui/server` reads the vocabulary itself: a field the session can never read is withheld, and a field it can never write for the form's operation is marked read-only. A rule that reads the row keeps its field editable when there is no row to answer it for, so a create rule written as `item?.ownerId === session.userId` no longer locks the field on a create form ([#2383](https://github.com/OpenSaasAU/stack/issues/2383)).

  ```tsx
  // app/posts/new/page.tsx (server)
  import { serializeFieldConfigs } from '@opensaas/stack-ui/server'
  import { getContext } from '@/.opensaas/context'

  const context = await getContext(session)
  const fields = await serializeFieldConfigs(context, 'Post', 'create') // or 'update', or 'display' (default)
  ```

  An edit form's values come from `serializeItemForForm`, also on `@opensaas/stack-ui/server`. It applies each field's `ui.valueForClientSerialization` (a `password()` field becomes `{ isSet }`) and leaves out every field the serialiser withholds:

  ```tsx
  const editFields = await serializeFieldConfigs(context, 'Post', 'update', post) // answers row-dependent rules for `post`
  const initialData = await serializeItemForForm(context, 'Post', post.id)
  if (initialData === null) notFound()
  ```

  ```tsx
  // a 'use client' component
  <ItemCreateForm fields={fields} onSubmit={createPost} />
  <ItemEditForm fields={editFields} initialData={initialData} onSubmit={updatePost} />
  ```

  `ItemCreateForm` and `ItemEditForm` take the serialised result and no longer serialise on the client: their `fields` prop is `Record<string, SerializableFieldConfig>`, and the `listKey` and `config` props are gone (the serialiser marks the non-owning end of a one-to-one itself). `serializeFieldConfig` (singular) is no longer exported. `ItemEditForm` no longer applies a field's `ui.valueForClientSerialization` to `initialData`; pass it `serializeItemForForm`'s result. Its `TData` type parameter now extends `Record<string, unknown>`.

  The admin's item forms read the same vocabulary, so a field whose write rule throws is now read-only rather than editable, a field on a list whose `update` operation the session is denied is read-only on the edit form, and per-row edit gating is preserved: on the edit form, a field whose update rule reads the row is answered through core against the row being edited as stored, as the update decides it, and is read-only on a row the rule denies ([#1402](https://github.com/OpenSaasAU/stack/issues/1402)). A rule that reaches for a relation off `item` is read-only, because the update itself rejects it: the stored row carries no relation. A field whose `read` rule depends on the row stays on the edit form, and its value is whatever the form's own secured read returned, Field Visibility applied. On a list the session may create but not query, an editable relationship field keeps its options on the create form.

- [#2463](https://github.com/OpenSaasAU/stack/pull/2463) [`a66e95e`](https://github.com/OpenSaasAU/stack/commit/a66e95e1fdbf6fe902b70b3ecd346084647e70cf) Thanks [@borisno2](https://github.com/borisno2)! - The dependency table, synthetic back-relation lookup, multi-column read assembly and singleton checks read from the List member table, so generated contracts and tables are unchanged.
  A multi-column field is now assembled from its `columns` descriptor even without `getColumnNames`, and Field Visibility always resolves the list it reads, so a denied multi-column field's raw part columns never pass through.

- [#2448](https://github.com/OpenSaasAU/stack/pull/2448) [`b3120a1`](https://github.com/OpenSaasAU/stack/commit/b3120a1d6cc843ae53a7865a5d7e8696a3b3c935) Thanks [@borisno2](https://github.com/borisno2)! - Fix `select()` silently dropping a foreign key the list does not own ([#2388](https://github.com/OpenSaasAU/stack/issues/2388)), `distinct`/`distinctOn` refusing one it does own ([#2389](https://github.com/OpenSaasAU/stack/issues/2389)), and an undeclared `createdAt`/`updatedAt` on a list without timestamps being treated as a system field instead of an unknown name ([#2390](https://github.com/OpenSaasAU/stack/issues/2390)).

- [#2449](https://github.com/OpenSaasAU/stack/pull/2449) [`e2e18be`](https://github.com/OpenSaasAU/stack/commit/e2e18be4812600f83c924e62d1ece0b05ee0f180) Thanks [@borisno2](https://github.com/borisno2)! - The Write Pipeline's ownership, singleton and part-column checks ask the List member resolver instead of re-deriving them from the config.

  - Writes on a config whose list or member names `opensaas generate` refuses now throw generate's own error.
  - Under sudo, a Synthetic back-relation key whose value is `undefined` is now refused as undeclared, like any other unknown key.
  - `RelationTargetMissingError` is removed from `@opensaas/stack-core`: a `connect` to an undeclared list now fails with generate's refusal, so the error could no longer be thrown.

  **Migrating:** remove any `instanceof RelationTargetMissingError` checks. The same mistake (a relationship whose `ref` names a list that does not exist) is now refused by `pnpm generate`, with a message naming the list and field, before any context is built.

- [#2469](https://github.com/OpenSaasAU/stack/pull/2469) [`2f48eab`](https://github.com/OpenSaasAU/stack/commit/2f48eab7d64911588624fe7e66741c0c0ba540a9) Thanks [@borisno2](https://github.com/borisno2)! - Add `@opensaas/stack-core/db-client`, the server-only subpath for `resolveRuntimeConnection`, and deprecate `@opensaas/stack-core/client`

  `/client` sat beside `/client-safe` and read as browser-safe, but it reaches `pg`. `opensaas generate` now emits the new subpath in `.opensaas/context.ts`. `/client` still resolves to the same bindings, marked `@deprecated`, and is removed at the next major.

  Migration — regenerate (`pnpm generate`) and update any hand-written import:

  ```typescript
  // Before
  import { resolveRuntimeConnection } from '@opensaas/stack-core/client'

  // After
  import { resolveRuntimeConnection } from '@opensaas/stack-core/db-client'
  ```

- [#2476](https://github.com/OpenSaasAU/stack/pull/2476) [`d417e3a`](https://github.com/OpenSaasAU/stack/commit/d417e3a4a1fef505587b6f83edcc6568e9db82e7) Thanks [@borisno2](https://github.com/borisno2)! - refactor(core): the single Field Visibility traversal handles reductions, caller-shaped declared relations and row-lock re-reads, with no hand-off to the old walks ([#2410](https://github.com/OpenSaasAU/stack/issues/2410))

- [#2462](https://github.com/OpenSaasAU/stack/pull/2462) [`5621a97`](https://github.com/OpenSaasAU/stack/commit/5621a977d4d13104c72d5166301ab8a3d2c535e7) Thanks [@relationship({](https://github.com/relationship({), [@relationship({](https://github.com/relationship({)! - `opensaas generate` refuses a computed (virtual) or multi-column field keyed like another field's foreign-key or part column

  Such a field used to be accepted and then win every name lookup, so the foreign-key or part column it shadowed could not be named in `where`, `orderBy` or `select`. Generate, `deriveContract` and the List member resolver now refuse it with the same message, naming the list, both fields and the fix. A stored field keyed like another field's part column, already refused, now gets the same named message (reason `part-column-collision`):

  ```
  List "Post": fields.authorId collides with the foreign-key column "authorId" that fields.author derives for its relationship. Rename fields.authorId, or remove it and read the key through fields.author.
  ```

  Migration: rename the virtual or multi-column field.

  ```ts
  // Before: refused by generate
  Post: list({
    fields: {
   ref: 'Author' }),
      authorId: virtual({ type: 'string', hooks: { resolveOutput: () => '' } }),
    },
  })

  // After
  Post: list({
    fields: {
   ref: 'Author' }),
      authorLabel: virtual({ type: 'string', hooks: { resolveOutput: () => '' } }),
    },
  })
  ```

- [#2510](https://github.com/OpenSaasAU/stack/pull/2510) [`9890c12`](https://github.com/OpenSaasAU/stack/commit/9890c128bf4baf45bd143f8da19d0dc5b583818f) Thanks [@borisno2](https://github.com/borisno2)! - Template `build` script runs `opensaas generate` instead of `pnpm generate`, so `npm run build` works without pnpm; the `starter` example (basic template) now sets a new post's author to the signed-in user.

- [#2561](https://github.com/OpenSaasAU/stack/pull/2561) [`df9191f`](https://github.com/OpenSaasAU/stack/commit/df9191f4b8f9810cc25280a822b8786d03cca3cd) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

- [#2552](https://github.com/OpenSaasAU/stack/pull/2552) [`6e9c64f`](https://github.com/OpenSaasAU/stack/commit/6e9c64f6afa74705ac5f5a34a5d13829ff4ba4ac) Thanks [@borisno2](https://github.com/borisno2)! - Refuse unsafe procedure definitions when the host is created.

  `createProcedureHandler` now throws `ProcedureHostError`, naming the procedure, the offending part and the fix, for:

  - an `input` or `output` schema that does not convert to JSON Schema on its own side (dates, bigints, output transforms, `z.undefined()`, `z.void()`)
  - the open-ended shapes Zod provides, at any depth: `z.any()`, `z.unknown()`, `z.json()`, a loose object, a `z.looseRecord` or a `z.record` of `any`/`unknown`; and an output object with a `.catchall()`. A hand-written schema that accepts as much is not recognised
  - `z.file()`, which a JSON body cannot carry
  - a `config` option that is not a resolved config, such as an un-awaited promise
  - a name matching the reserved `list_<list>_<operation>` pattern of generated MCP tools
  - a name a list custom tool or a plugin-registered MCP tool already carries, when the host is given the config

  ```typescript
  // app/api/procedures/[name]/route.ts
  import { createProcedureHandler } from '@opensaas/stack-core/procedures'
  import config from '@/opensaas.config'
  import { getContext } from '@/.opensaas/context'
  import { procedures } from '@/lib/procedures'
  import { getSession } from '@/lib/auth'

  export const POST = createProcedureHandler({
    procedures,
    config: await config, // optional: adds the custom and plugin tool name check
    getContext,
    getSession: (request) => getSession(request.headers),
    allowedOrigins: ['http://localhost:3000'],
  })
  ```

  A procedure that takes no input uses `z.object({}).optional()`, one that returns nothing uses `z.null()`, and a date travels as `z.iso.datetime()`. The checks are also exported for other hosts: `assertProcedureRegistry`, `assertProcedureSchemas` and `assertProcedureNamesAvailable`.

## 0.4.0-alpha.4

### Patch Changes

- [#2381](https://github.com/OpenSaasAU/stack/pull/2381) [`8f30988`](https://github.com/OpenSaasAU/stack/commit/8f309883b9072c435bfd3e92bf2f0db51e116f8c) Thanks [@dependabot](https://github.com/apps/dependabot)! - Align better-auth dev dependencies on ^1.7.18 so a single `@better-auth/core` copy is installed alongside `@better-auth/mcp` 1.7.18

- [#2393](https://github.com/OpenSaasAU/stack/pull/2393) [`bf9aac3`](https://github.com/OpenSaasAU/stack/commit/bf9aac34f50453ad250f09415f97eff031b4e928) Thanks [@borisno2](https://github.com/borisno2)! - Bump Prisma to 8.0.0-rc.23 (CLI 8.0.0-rc.33); decimal columns use the renamed `numericStringColumn` helper.

- [#2144](https://github.com/OpenSaasAU/stack/pull/2144) [`8bbaeae`](https://github.com/OpenSaasAU/stack/commit/8bbaeaef7e544c69cb17756ca67813521e0ef490) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

- [#2217](https://github.com/OpenSaasAU/stack/pull/2217) [`eaeee36`](https://github.com/OpenSaasAU/stack/commit/eaeee363778e5717371720deec7c4518dfaa80e1) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

- [#2201](https://github.com/OpenSaasAU/stack/pull/2201) [`0933b4b`](https://github.com/OpenSaasAU/stack/commit/0933b4bb6e19f56a2629623c3e5facb28fe8af73) Thanks [@dependabot](https://github.com/apps/dependabot)! - Scaffold projects on Prisma ORM 8.0.0-rc.22 and the `prisma` CLI 8.0.0-rc.30.

- [#2196](https://github.com/OpenSaasAU/stack/pull/2196) [`80c9ac0`](https://github.com/OpenSaasAU/stack/commit/80c9ac0f721058b566dc93dea1caf97d39c1cc94) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

- [#2143](https://github.com/OpenSaasAU/stack/pull/2143) [`a854243`](https://github.com/OpenSaasAU/stack/commit/a85424322701f3db9682b0f54acdc51bee404912) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

- [#2141](https://github.com/OpenSaasAU/stack/pull/2141) [`2f287d5`](https://github.com/OpenSaasAU/stack/commit/2f287d5624fdcf107dddf68d52843d3d43c49f6e) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

- [#2270](https://github.com/OpenSaasAU/stack/pull/2270) [`e5ab353`](https://github.com/OpenSaasAU/stack/commit/e5ab353d7ec1d13c3cc73042deb8744ed95caeb2) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

- [#2218](https://github.com/OpenSaasAU/stack/pull/2218) [`357f9bb`](https://github.com/OpenSaasAU/stack/commit/357f9bbf16499fd1d7da1a02e5c9370d60ae661a) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

- [#2266](https://github.com/OpenSaasAU/stack/pull/2266) [`245ed13`](https://github.com/OpenSaasAU/stack/commit/245ed137dc768fafd83eb777bdc602af29ae0889) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

- [#2230](https://github.com/OpenSaasAU/stack/pull/2230) [`ad45bd0`](https://github.com/OpenSaasAU/stack/commit/ad45bd0bf8dcaf63f023344f9de7d376205be697) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

- [#2195](https://github.com/OpenSaasAU/stack/pull/2195) [`ddb9e8c`](https://github.com/OpenSaasAU/stack/commit/ddb9e8cdbf67e42467ec3fec98f22c037f2a5de2) Thanks [@borisno2](https://github.com/borisno2)! - Scaffold against the stack release with the root update lock fix.

- [#2205](https://github.com/OpenSaasAU/stack/pull/2205) [`dec240b`](https://github.com/OpenSaasAU/stack/commit/dec240b2e1596cb7edfa4da21cb7c2e146d05ab4) Thanks [@borisno2](https://github.com/borisno2)! - The with-auth template wires a real sign-out into the admin UI.

- [#2291](https://github.com/OpenSaasAU/stack/pull/2291) [`9776d3f`](https://github.com/OpenSaasAU/stack/commit/9776d3f45abc83db10ecacf0712657b8b0ad7c44) Thanks [@borisno2](https://github.com/borisno2)! - The admin list view no longer sends a field whose `read` rule denies the session for every row to the browser: its name, type, UI config, relationship ref, foreign key and label column are withheld.

- [#2202](https://github.com/OpenSaasAU/stack/pull/2202) [`bd03766`](https://github.com/OpenSaasAU/stack/commit/bd03766d61aff8c72423bd9255f0b5b9d736ff50) Thanks [@dependabot](https://github.com/apps/dependabot)! - Refresh templates for the latest stack release.

- [#2219](https://github.com/OpenSaasAU/stack/pull/2219) [`9a87cfa`](https://github.com/OpenSaasAU/stack/commit/9a87cfa75c464b1940908d20c0fe16c2a30ebf60) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

- [#2208](https://github.com/OpenSaasAU/stack/pull/2208) [`0dd7eb4`](https://github.com/OpenSaasAU/stack/commit/0dd7eb4b4a9e5b3ec338b39f8ca83e135de36480) Thanks [@borisno2](https://github.com/borisno2)! - Stamp the stack version carrying the `combine()` read-rule fix into new projects.

- [#2378](https://github.com/OpenSaasAU/stack/pull/2378) [`7d5f540`](https://github.com/OpenSaasAU/stack/commit/7d5f540d8837b298186c6837f559bf388ad8aead) Thanks [@borisno2](https://github.com/borisno2)! - `opensaas` and `create-opensaas-app` now exit 1 naming Node.js 22.18 when run on an older Node (fixes [#2318](https://github.com/OpenSaasAU/stack/issues/2318)).

- [#2209](https://github.com/OpenSaasAU/stack/pull/2209) [`4a8b631`](https://github.com/OpenSaasAU/stack/commit/4a8b631e7dcfb3bf5e3eb118193722b2e31d842e) Thanks [@borisno2](https://github.com/borisno2)! - Fix `opensaas generate` failing with "gen is not defined" when a config uses the `cuid` id strategy and no list uses `uuid7`, `cuid2` or `updatedAt`

- [#2232](https://github.com/OpenSaasAU/stack/pull/2232) [`fa03c43`](https://github.com/OpenSaasAU/stack/commit/fa03c4313851a5f2caf016190843bb8a21f15f41) Thanks [@borisno2](https://github.com/borisno2)! - Templates pick up the read-rule fix for withheld relations.

- [#2289](https://github.com/OpenSaasAU/stack/pull/2289) [`cb7e21d`](https://github.com/OpenSaasAU/stack/commit/cb7e21d153d26ee5edb9c4566c9f393891e3e62b) Thanks [@borisno2](https://github.com/borisno2)! - The admin list's column picker, `?columns=` and default columns omit a field whose `read` rule denies the session for every row, matching the MCP vocabulary.

- [#2348](https://github.com/OpenSaasAU/stack/pull/2348) [`78e8fba`](https://github.com/OpenSaasAU/stack/commit/78e8fba88c2d40b3a5fa9ad5de4e05988e7ab496) Thanks [@borisno2](https://github.com/borisno2)! - Add `signOutAndConfirm(auth, headers)` to `@opensaas/stack-auth/server`. It throws when better-auth swallowed a failed session delete, and returns the identity provider's logout URL for the action to redirect to. The example and generated `signOutAction` use it: `redirect((await signOutAndConfirm(auth, await headers())) ?? '/sign-in')`.

- [#2258](https://github.com/OpenSaasAU/stack/pull/2258) [`fb1a7a6`](https://github.com/OpenSaasAU/stack/commit/fb1a7a63429586f3ead4fbd9ab506e9aa9b50847) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

- [#2142](https://github.com/OpenSaasAU/stack/pull/2142) [`bb87f3b`](https://github.com/OpenSaasAU/stack/commit/bb87f3bf253f31c9aee6b91338f54057ee923ffe) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

- [#2362](https://github.com/OpenSaasAU/stack/pull/2362) [`40ad8ba`](https://github.com/OpenSaasAU/stack/commit/40ad8babdef2afd79e93100af63d979a0f6069ba) Thanks [@borisno2](https://github.com/borisno2)! - Fix `npm install` on the with-auth template: scaffold npm `overrides` for better-auth's `prisma` peer and pnpm `peerDependencyRules`.

- [#2236](https://github.com/OpenSaasAU/stack/pull/2236) [`384e007`](https://github.com/OpenSaasAU/stack/commit/384e0074f26f05f50cd279fcc0bea81c4aa24c7e) Thanks [@borisno2](https://github.com/borisno2)! - Scaffolds write an allowed-builds `pnpm-workspace.yaml`, and ignored build scripts no longer abort setup on current pnpm.

- [#2265](https://github.com/OpenSaasAU/stack/pull/2265) [`d348bba`](https://github.com/OpenSaasAU/stack/commit/d348bba8c21c466b1d0fa4645b12ca757be7c02f) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

- [#2212](https://github.com/OpenSaasAU/stack/pull/2212) [`bea32ad`](https://github.com/OpenSaasAU/stack/commit/bea32adade0c2aa73ab4a923692656929165d020) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

- [#2211](https://github.com/OpenSaasAU/stack/pull/2211) [`af04b65`](https://github.com/OpenSaasAU/stack/commit/af04b65745d55e0e174c2b95b04f0577651f0861) Thanks [@borisno2](https://github.com/borisno2)! - Fix admin lists emptying on a sort the column cannot take: sorting now follows the ORM's own `order` answer per column, and `orderBy` refuses a virtual or multi-column field as a `ValidationError`.
  A failed list read now shows an error state rather than the first-run empty state.

- [#2222](https://github.com/OpenSaasAU/stack/pull/2222) [`97a9e88`](https://github.com/OpenSaasAU/stack/commit/97a9e882a52733d3a8217fdf15b045a6a73220f8) Thanks [@borisno2](https://github.com/borisno2)! - Templates pick up the admin's keyboard and labelling fixes.

- [#2231](https://github.com/OpenSaasAU/stack/pull/2231) [`5177197`](https://github.com/OpenSaasAU/stack/commit/517719783862d3e6034611c9c5889f47e3575546) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

- [#2277](https://github.com/OpenSaasAU/stack/pull/2277) [`94ea1ee`](https://github.com/OpenSaasAU/stack/commit/94ea1ee342effcecb0b639ab0b2e1d686514b402) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

- [#2198](https://github.com/OpenSaasAU/stack/pull/2198) [`1a6333f`](https://github.com/OpenSaasAU/stack/commit/1a6333f188b51d240048c7255fd28321d8a429f9) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

- [#2264](https://github.com/OpenSaasAU/stack/pull/2264) [`00ffa44`](https://github.com/OpenSaasAU/stack/commit/00ffa44bc8143783cb073ecb807f710028ae553d) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the new Filter builder bar.

- [#2326](https://github.com/OpenSaasAU/stack/pull/2326) [`239591d`](https://github.com/OpenSaasAU/stack/commit/239591db67089c6681c9786e9c5af55b3cd08812) Thanks [@dependabot](https://github.com/apps/dependabot)! - Bump `@modelcontextprotocol/sdk` to ^1.32.2

- [#2269](https://github.com/OpenSaasAU/stack/pull/2269) [`3b25a56`](https://github.com/OpenSaasAU/stack/commit/3b25a567086b032cad28c50bd6eb1713d445c63d) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

- [#2260](https://github.com/OpenSaasAU/stack/pull/2260) [`93fd6c9`](https://github.com/OpenSaasAU/stack/commit/93fd6c9f4fe136b0a987ffdf436566de9f50b1ba) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

- [#2259](https://github.com/OpenSaasAU/stack/pull/2259) [`f2af7cb`](https://github.com/OpenSaasAU/stack/commit/f2af7cb048f4c0000c44bbae209d4cc987037834) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

- [#2268](https://github.com/OpenSaasAU/stack/pull/2268) [`4bf2987`](https://github.com/OpenSaasAU/stack/commit/4bf2987f8cf6ffcf3626a41c5953bbadfbc256c4) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

- [#2267](https://github.com/OpenSaasAU/stack/pull/2267) [`202f957`](https://github.com/OpenSaasAU/stack/commit/202f95732d7a639ef1e9a4b77c222720b3c0a158) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

## 0.4.0-alpha.3

### Patch Changes

- [#2139](https://github.com/OpenSaasAU/stack/pull/2139) [`e165820`](https://github.com/OpenSaasAU/stack/commit/e165820f6e3cd01bd7fd23aba046b7bf8321bd0c) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

- [#2136](https://github.com/OpenSaasAU/stack/pull/2136) [`d4ae4d3`](https://github.com/OpenSaasAU/stack/commit/d4ae4d39411da1ffc7e4463a1d3246f73bef5dc2) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

## 0.4.0-alpha.2

### Patch Changes

- [#2131](https://github.com/OpenSaasAU/stack/pull/2131) [`3658488`](https://github.com/OpenSaasAU/stack/commit/36584881fa1e2aad5697bd3aa699876c9799f5cb) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

- [#2132](https://github.com/OpenSaasAU/stack/pull/2132) [`d0a0bbf`](https://github.com/OpenSaasAU/stack/commit/d0a0bbf360512e8b4670eb51a0d95c5bdc378fe4) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

- [#2133](https://github.com/OpenSaasAU/stack/pull/2133) [`79c7d2b`](https://github.com/OpenSaasAU/stack/commit/79c7d2b4698d54bde92c69353da8d22f1678d8ee) Thanks [@borisno2](https://github.com/borisno2)! - Refresh templates for the latest stack release.

## 0.4.0-alpha.1

### Patch Changes

- [#2121](https://github.com/OpenSaasAU/stack/pull/2121) [`aaa3c4d`](https://github.com/OpenSaasAU/stack/commit/aaa3c4d151c2865ea9d8f6e46ea859392564a864) Thanks [@borisno2](https://github.com/borisno2)! - Scaffolded with-auth template no longer logs password reset URLs in production; the placeholder sender throws instead until a real email transport is configured.

- [#2116](https://github.com/OpenSaasAU/stack/pull/2116) [`b2fcdea`](https://github.com/OpenSaasAU/stack/commit/b2fcdea15201fccab0f50f7fa3d6f0ef66dcb8e8) Thanks [@borisno2](https://github.com/borisno2)! - Republish the scaffolder so its templates stamp the current stack version.

## 0.4.0-alpha.0

### Minor Changes

- [#1420](https://github.com/OpenSaasAU/stack/pull/1420) [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03) Thanks [@borisno2](https://github.com/borisno2)! - Delete the Node build; the Generated bundle loads under plain Node from the committed contract

  The `.opensaas/` bundle is erasable TypeScript by contract and loads natively under Node 22.18+, so the compiled twin that existed to serve bundler-less consumers is gone (ADR-0054, withdrawing ADR-0011). Removed:

  - `output.buildTarget` from the config surface. A config that sets it is now a compile error; delete the `output` block (or the key) — nothing replaces it, because `.opensaas/context.ts` is the one specifier both a bundler and plain Node load.

    ```typescript
    // Before
    export default config({
      output: { buildTarget: 'node' },
      // ...
    })

    // After
    export default config({
      // ...
    })
    ```

    A plain-Node consumer imports the bundle entry directly:

    ```typescript
    const { rawOpensaasContext } = await import('./.opensaas/context.ts')
    ```

  - The CLI's Node build step, its `.opensaas/dist/` layout, and `@typescript/native` as a runtime dependency of `@opensaas/stack-cli` (it stays a devDependency, the compiler the package builds and type-checks its own tests with).

  The CLI's tests now run the real `node` binary over a generated bundle with no flags and no loader, and type-check generator output under `erasableSyntaxOnly` and `verbatimModuleSyntax` so a non-erasable construct fails a CLI test before it fails a user's Node.

  `create-opensaas-app` no longer accepts `--db`, and its SQLite-to-PostgreSQL transform is deleted. The scaffolded project uses the database its template declares; change it by editing `db` in the generated `opensaas.config.ts`. The scaffolded `tsconfig.json` now carries `erasableSyntaxOnly` and `verbatimModuleSyntax`, so the type-checker reports a non-erasable config before Node does.

- [#1420](https://github.com/OpenSaasAU/stack/pull/1420) [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03) Thanks [@borisno2](https://github.com/borisno2)! - Scaffolding needs no database

  The post-scaffold step is now `install` → `generate`. There is no schema-apply
  step, and the `.env` the scaffolder writes sets no `DATABASE_URL` — the first
  `pnpm dev` starts the Dev database for the project and reconciles it.

  ```bash
  npm create opensaas-app@latest my-app
  cd my-app
  pnpm dev   # starts the Dev database, generates, reconciles, runs the app
  ```

  Set `DATABASE_URL` (the commented line in the generated `.env`) to develop
  against a Postgres of your own; no Dev database starts when it is set.

- [#1420](https://github.com/OpenSaasAU/stack/pull/1420) [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03) Thanks [@borisno2](https://github.com/borisno2)! - Rewrite each package README against the Prisma 8 surface

  The READMEs now document the API the packages actually ship, replacing the
  Prisma 7 spellings that no longer resolve.

  Reads compose on `context.db` keyed by the list's PascalCase config key and end
  in a terminal, rather than calling a Prisma delegate:

  ```ts
  const posts = await context.db.Post.where({ status: { equals: 'published' } })
    .orderBy({ createdAt: 'desc' })
    .limit(20)
    .all()

  const post = await context.db.Post.where({ id }).first()
  if (!post) return null
  ```

  `findMany`, `findUnique`, `findFirst` and `count()` are gone; the terminals are
  `all()`, `first()`, `aggregate()` and `nearest()`. A denied read is silent, so
  every `first()` result is a null check.

  Writes take an args object with an identity-only `where`, and a relationship is
  set with `connect` or cleared with `null`:

  ```ts
  const updated = await context.db.Post.update({
    where: { id },
    data: { title, author: { connect: { id: authorId } } },
  })
  ```

  The database config documented in each README is the one `DatabaseConfig`
  carries — `provider: 'postgresql'`, `idField`, `timestamps`, `schemas`,
  `extensions` and `client`. `prismaClientConstructor`, `db.url` and
  `extendPrismaSchema` are gone, and the connection is resolved from the
  environment rather than named in the config.

  Review round two swept each README against the built `.d.ts` rather than against
  another doc, and corrected what the grep-shaped sweep had missed:

  - The UI README's theming block documented bare `--background`/`--primary` HSL
    triplets under a `.dark` class. The shipped contract is `--color-*` tokens in
    `oklch()`, resolved through `light-dark()` and switched by `data-theme` — the
    stylesheet's own header says the design exists "without a duplicated `.dark`
    block". Its primitives list also omitted eight real exports (`Textarea`,
    `Popover`, `Calendar`, `TimePicker`, `DateTimePicker`, `Combobox`, `Badge`,
    `Avatar`), and two samples read `config.lists` without awaiting `config`.
  - The tiptap README reused a filter-returning `AccessControl` rule as
    **field-level** `access.update`. `FieldAccess` types those slots as
    boolean-returning, so that is a type error and a runtime
    `InvalidFieldAccessResultError`, not a scoped update.
  - The storage README's upload route was the last copy still casting
    `formData.get(...) as string` / `as 'file' | 'image'` off a
    `FormDataEntryValue | null`.
  - The auth README's Account shape named `providerId: 'credentials'`; better-auth
    1.7 uses `'credential'` for email/password, and the model carries `issuer`.
  - The Vercel Blob README passed `cacheControl` to `vercelBlobStorage()`. The
    provider option is `cacheControlMaxAge` (a number of seconds);
    `VercelBlobStorageConfig` carries an index signature, so the wrong spelling
    type-checked and was silently ignored.

  Round three corrected what round two's sweeps could not see, each having keyed
  on where a construct sat rather than on what it was:

  - The Vercel Blob README's **options listing** still named `cacheControl` 112
    lines above the call site round two fixed, so the page contradicted itself and
    the half a reader consults first was the wrong half.
  - Sixteen hook samples across the docs and the core, cli and example READMEs
    destructured a member the `delete` branch of its args union does not carry, so
    the destructure failed before any in-body `operation` guard could narrow. Three
    more named an argument on no branch at all: `value` and `inputValue` on
    `resolveInput`/`afterOperation`, and `session` on `ResolveInputHookArgs`.
  - The core README carried a third instance of the field-access class — a bare
    `text({ access: … })` excerpt with no enclosing `fields: {` — plus
    `query: true` where `OperationAccess.query` takes a function, a
    `ValidationError` built from a string where the constructor takes `string[]`,
    and a stale claim that `password()` is excluded from reads.
  - The cli README's "What it does" block under `opensaas db update` described
    `opensaas dev`, and called `migrate` a command group when it has no
    subcommands.

- [#1420](https://github.com/OpenSaasAU/stack/pull/1420) [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03) Thanks [@borisno2](https://github.com/borisno2)! - Scaffolded apps no longer read another user's drafts as an anonymous caller

  `lib/actions/posts.ts` in both templates built its context as
  `getContext({ userId })` from a `getPost(postId, userId?)` whose id is optional.
  `getContext` stores what it is handed as `session ?? null`, so `{ userId: undefined }`
  is a _signed-in_ session with no user: `Post`'s query rule took its `return true`
  branch instead of the published-only filter, and an anonymous caller read drafts.

  The session is now derived from the optional id in one place, so the shape cannot
  be written wrongly at a call site:

  ```typescript
  function sessionFor(userId?: string) {
    return userId ? { userId } : undefined
  }

  export async function getPost(postId: string, userId?: string) {
    const context = await getContext(sessionFor(userId))

    return context.db.Post.where({ id: { equals: postId } }).first()
  }
  ```

  The templates are copied from `examples/starter` and `examples/starter-auth` at
  build time, which is where the fix lives.

- [#1672](https://github.com/OpenSaasAU/stack/pull/1672) [`00c3760`](https://github.com/OpenSaasAU/stack/commit/00c3760449f890f5d365798f5b3b3e1367333762) Thanks [@borisno2](https://github.com/borisno2)! - The `with-auth` template (generated from `examples/starter-auth`) now denies self-update of `User.email` via `authPlugin({ fieldAccess })`, matching `@opensaas/stack-auth`'s new write-deny behavior (issue [#1618](https://github.com/OpenSaasAU/stack/issues/1618)): the template's whole-row owner-update rule on `User` no longer implies every column is writable. Changing an email address must go through better-auth's own verified change-email flow, never a direct `context.db` write.

- [#1420](https://github.com/OpenSaasAU/stack/pull/1420) [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03) Thanks [@borisno2](https://github.com/borisno2)! - Templates are the Prisma 8 starters: Postgres under `opensaas dev`, PascalCase `context.db` keys, and no generated artifacts in the copy

  The scaffolder copies `examples/starter` and `examples/starter-auth`, both now on `db: { provider: 'postgresql' }` with every `context.db` call on the query-value surface. The template copy strips `prisma.config.ts`, `prisma/contract.*` and `migrations/` (ADR-0067): the post-scaffold `generate` recreates the first three and the first `pnpm dev` writes `migrations/` for the new project's own database.

  What a template leaves out is decided per whole path segment, against each entry's path relative to the example — so a checkout under a directory named after one of those patterns (`…/prisma-8/…`) no longer excludes the entire tree, and a source file such as `lib/prisma-helpers.ts` is kept. A copy that produces no files, or no `package.json`, now fails the build instead of publishing an empty template.

  ```bash
  npm create opensaas-app@latest my-app
  cd my-app
  pnpm dev   # starts the Dev database, reconciles it, serves the app and /admin
  ```

### Patch Changes

- [#1862](https://github.com/OpenSaasAU/stack/pull/1862) [`8e0168d`](https://github.com/OpenSaasAU/stack/commit/8e0168d4e8ed01e2b7bde369746f882318326629) Thanks [@borisno2](https://github.com/borisno2)! - The `with-auth` template pins `Post.author` and `Note.owner` to the signed-in user, so a user can no longer create, reassign or plant content under another user's name.

- [#1838](https://github.com/OpenSaasAU/stack/pull/1838) [`d8763ee`](https://github.com/OpenSaasAU/stack/commit/d8763eefb30c868b544c9b9d667bfaf2255df081) Thanks [@borisno2](https://github.com/borisno2)! - Scaffolded apps pin `@electric-sql/pglite` and `pglite-socket` to the versions stack-core expects, so `createTestContext` connects.

- [#1777](https://github.com/OpenSaasAU/stack/pull/1777) [`e27eb08`](https://github.com/OpenSaasAU/stack/commit/e27eb08524c84ce18725893d4446f8140823cc4c) Thanks [@borisno2](https://github.com/borisno2)! - `opensaas db update` takes `--plan <id>` instead of `--confirm`: the loop prints a destructive plan with its id and applies it only if the plan it re-computes still has that id.

- [#1687](https://github.com/OpenSaasAU/stack/pull/1687) [`604a1dd`](https://github.com/OpenSaasAU/stack/commit/604a1dd9b1229321b8ed85a2eabbb7b1fdb86fbb) Thanks [@borisno2](https://github.com/borisno2)! - Scaffolded server actions derive the session on the server instead of taking a caller-supplied `userId`, which any client could forge.

  Examples without an auth provider (`starter`, `blog`, `custom-field`, `composable-dashboard`) use a demo session that acts as the first user; it is a stand-in for a real auth session, not an access boundary.

- [#1522](https://github.com/OpenSaasAU/stack/pull/1522) [`c322241`](https://github.com/OpenSaasAU/stack/commit/c322241a7a8a293ce6824df13dcb9765cd9479a2) Thanks [@borisno2](https://github.com/borisno2)! - Add a `typecheck` script to every package, covering `tests/**/*` alongside `src/**/*` (not just what `build` compiles), and fix the type errors it surfaced in existing test files.

- [#1420](https://github.com/OpenSaasAU/stack/pull/1420) [`7ebd6ee`](https://github.com/OpenSaasAU/stack/commit/7ebd6ee5f78f5773b566dc6cac66d73b640c3c03) Thanks [@borisno2](https://github.com/borisno2)! - Declare the Node >=22.18.0 floor in `engines`.

- [#1837](https://github.com/OpenSaasAU/stack/pull/1837) [`eb1ed04`](https://github.com/OpenSaasAU/stack/commit/eb1ed04cf257d12c5ed24875469d38a5b6be845a) Thanks [@borisno2](https://github.com/borisno2)! - Exit non-zero when a prompt is cancelled, and fail fast naming the missing flags when stdin is not a TTY.

- [#2008](https://github.com/OpenSaasAU/stack/pull/2008) [`ecff0a5`](https://github.com/OpenSaasAU/stack/commit/ecff0a528f0706b0dc08f3d040111b928655280c) Thanks [@borisno2](https://github.com/borisno2)! - Stop the template build copying untracked `.env*` files, `*.db` files and `test-results`/`coverage` from the examples into the published package.

- [#1847](https://github.com/OpenSaasAU/stack/pull/1847) [`ab4499d`](https://github.com/OpenSaasAU/stack/commit/ab4499d0ecc01f27a2aafc50b41536a5d03379a2) Thanks [@borisno2](https://github.com/borisno2)! - Scaffolded projects now ship a `.gitignore` (packed as `gitignore` and renamed on scaffold), and the auth template's `.env` gets a random `BETTER_AUTH_SECRET` with `DISABLE_RATE_LIMITING` unset.

- [#1934](https://github.com/OpenSaasAU/stack/pull/1934) [`5e6cee2`](https://github.com/OpenSaasAU/stack/commit/5e6cee2a279438528809eeca56e1ab36113e9cd6) Thanks [@borisno2](https://github.com/borisno2)! - The basic template enforces its access rules instead of allowing everything: anonymous visitors see published posts only, and only a post's author edits, deletes or reads its `internalNotes`.

- [#1783](https://github.com/OpenSaasAU/stack/pull/1783) [`94ca8b0`](https://github.com/OpenSaasAU/stack/commit/94ca8b0d8a66a23e7ec26924bfc7b66fb24ac98d) Thanks [@dependabot](https://github.com/apps/dependabot)! - Bump `fs-extra` to ^11.4.1

## 0.3.5

### Patch Changes

- [#1041](https://github.com/OpenSaasAU/stack/pull/1041) [`182153c`](https://github.com/OpenSaasAU/stack/commit/182153cb976b14ef67673d0eeef7925d950bfa10) Thanks [@borisno2](https://github.com/borisno2)! - Upgrade Prisma packages to `^7.9.1`, keeping the CLI, client, and driver adapters on the same release. Scaffolded PostgreSQL projects now pin `@prisma/adapter-pg` to `^7.9.1`.

## 0.3.4

### Patch Changes

- [#973](https://github.com/OpenSaasAU/stack/pull/973) [`8f76533`](https://github.com/OpenSaasAU/stack/commit/8f765333e3067c741c69f535927cc82115c60ed1) Thanks [@borisno2](https://github.com/borisno2)! - Comment cleanup only, no behavior change: removed restating/narration comments, kept TSDoc on public config options and field builders, and kept external API/behavior constraint notes (Prisma, S3, Vercel Blob, Keystone parity, Next.js SSR, Zod).

## 0.3.3

### Patch Changes

- [#741](https://github.com/OpenSaasAU/stack/pull/741) [`afa865f`](https://github.com/OpenSaasAU/stack/commit/afa865f62ed7968b494a87e0621cf71bacd36f39) Thanks [@borisno2](https://github.com/borisno2)! - Update documentation links to the restructured docs site URLs (Diátaxis layout)

## 0.3.2

### Patch Changes

- [#664](https://github.com/OpenSaasAU/stack/pull/664) [`37838ef`](https://github.com/OpenSaasAU/stack/commit/37838efbf726b27baa5e1da448d44223c6953e3f) Thanks [@borisno2](https://github.com/borisno2)! - Upgrade TypeScript to v7. `typescript` now resolves to the `@typescript/typescript6` compatibility shim (keeping the classic compiler API available for `typescript-eslint` and Next.js's build-time type-checking, neither of which support TS 7's restructured package yet), while `@typescript-eslint/eslint-plugin` is bumped to 8.63.0 to match. The CLI's Node-build compiler step (ADR-0011) now shells out to `tsc` instead of the removed synchronous `Program` API, using its own pinned native TS 7 binary via a new `@typescript/native` dependency.

## 0.3.1

### Patch Changes

- [#508](https://github.com/OpenSaasAU/stack/pull/508) [`559cb28`](https://github.com/OpenSaasAU/stack/commit/559cb282e304619f24d8549c8f81df03b49c019c) Thanks [@borisno2](https://github.com/borisno2)! - Include `templates/**` in the turbo `build` outputs so a cached build restores the generated templates instead of only `dist/`, fixing the e2e scaffold guard's "Template basic not found" failure on a cache hit.

## 0.3.0

### Minor Changes

- [#433](https://github.com/OpenSaasAU/stack/pull/433) [`3e6c8f5`](https://github.com/OpenSaasAU/stack/commit/3e6c8f5e51c2f2d73b4c17e7d47eed46e4ac93c0) Thanks [@borisno2](https://github.com/borisno2)! - Scaffolded projects are now Claude-Code-ready out of the box. Every template ships an AI bundle — a concise, project-oriented `CLAUDE.md` (the framework's hard rules plus example "ask Claude to build X" prompts) and a `.claude/settings.json` that registers the OpenSaaS MCP server for the project — so your third step is simply to describe a feature to Claude Code.

  The bundle is included when AI tooling is enabled (the default / `--with-ai`). Opting out (declining the prompt) removes the bundle from the generated project via `removeAiTooling`.

- [#429](https://github.com/OpenSaasAU/stack/pull/429) [`e4a1cd5`](https://github.com/OpenSaasAU/stack/commit/e4a1cd5d0255c5114039a85b7c95cd0ee58350a6) Thanks [@borisno2](https://github.com/borisno2)! - Scaffolding now runs setup for you, so the flow is just **scaffold → `pnpm dev` → build with Claude**.

  After copying the template, the CLI runs `install` → `generate` → `db:push` itself, so a new project is ready to run with no further commands. If a step fails it stops and prints a recoverable message naming the failed step and its retry command, instead of leaving a raw stack trace. The final "next steps" now shows the three-step flow and points you at building features with Claude Code.

  Pass `--no-install` (or `--skip-install`) to skip the auto-run and get the full manual command list instead.

- [#463](https://github.com/OpenSaasAU/stack/pull/463) [`09a16db`](https://github.com/OpenSaasAU/stack/commit/09a16db4c375109235c3a1c2d244ebca72231de4) Thanks [@borisno2](https://github.com/borisno2)! - Add an optional `--db postgres` flag (and matching database prompt) to scaffold a PostgreSQL-ready project instead of the SQLite default.

  ```bash
  # PostgreSQL-ready: pg driver adapter, Postgres .env, migrate scripts
  npm create opensaas-app my-app --db postgres

  # Force SQLite and skip the database prompt (unchanged default behaviour)
  npm create opensaas-app my-app --db sqlite
  ```

  With `--db postgres` the generated `opensaas.config.ts` uses the `PrismaPg` driver adapter (`new pg.Pool({ connectionString: process.env.DATABASE_URL })`), the `.env` / `.env.example` carry `DATABASE_URL` (pooled) and `DIRECT_DATABASE_URL` (direct) placeholders, and the `@prisma/adapter-pg` + `pg` dependencies replace the SQLite ones. The `migrate` / `migrate:deploy` scripts are kept so you can apply migrations to your database. Without the flag, SQLite remains the zero-setup default and the interactive prompt offers SQLite (default) or PostgreSQL.

- [#426](https://github.com/OpenSaasAU/stack/pull/426) [`7c8f628`](https://github.com/OpenSaasAU/stack/commit/7c8f628aac038a86f303f9a34f00ff1abe387503) Thanks [@borisno2](https://github.com/borisno2)! - Scaffolded projects now start with a runnable environment file, so `pnpm generate` and `pnpm db:push` work immediately with no manual `.env` setup.

  Previously the basic template shipped an empty `.env` and a PostgreSQL-defaulted `.env.example` even though its config uses SQLite, so the very first documented command failed with `PrismaConfigEnvError: Cannot resolve environment variable: DATABASE_URL`. Now the basic (SQLite) template writes a canonical `.env` (`DATABASE_URL="file:./dev.db"`) plus a matching `.env.example`, and the `--with-auth` template seeds `.env` from its own `.env.example` so the Better-auth variables are preserved.

  The scaffolder's project-name validation, `package.json` version rewriting, and env generation are now pure, unit-tested helpers in `src/lib/`. The unimplemented `--template` flag has been removed so advertised flags match real behaviour.

### Patch Changes

- [#431](https://github.com/OpenSaasAU/stack/pull/431) [`521d91d`](https://github.com/OpenSaasAU/stack/commit/521d91da9480aec626cd4765081fb71f0ca3bc05) Thanks [@borisno2](https://github.com/borisno2)! - Fix the with-auth starter template: align all auth URLs to port 3000 (`.env.example` and the `auth-client` default no longer point at 3003), and make the sign-in / sign-up / forgot-password pages legible in light and dark mode by replacing the dark `bg-gray-500/600` card backgrounds with semantic theme tokens (`bg-card`, `text-card-foreground`, `text-muted-foreground`, `text-primary`).

- [#458](https://github.com/OpenSaasAU/stack/pull/458) [`c7cc2fc`](https://github.com/OpenSaasAU/stack/commit/c7cc2fc9562fb50a9302925978feace14b934511) Thanks [@borisno2](https://github.com/borisno2)! - Replace the in-place scaffold smoke test with an isolated first-run guard that scaffolds the real CLI into an OS temp dir and runs generate + db:push against the workspace toolchain (no network install), and add `--no-auth`/`--no-ai` flags so the CLI can run fully non-interactively.

## 0.2.0

### Minor Changes

- [#107](https://github.com/OpenSaasAU/stack/pull/107) [`f4f3966`](https://github.com/OpenSaasAU/stack/commit/f4f3966faedba07d2cf412fab826d81e30c63a6c) Thanks [@borisno2](https://github.com/borisno2)! - # Add MCP Server for AI-Assisted Development

  ## New Features

  ### CLI Package (@opensaas/stack-cli)
  - **New `opensaas mcp` command group** for AI-assisted development:
    - `opensaas mcp install` - Install MCP server in Claude Code
    - `opensaas mcp uninstall` - Remove MCP server from Claude Code
    - `opensaas mcp start` - Start MCP server directly (for debugging)
  - **Feature-driven development tools**:
    - Interactive feature implementation wizards (authentication, blog, comments, file-upload, semantic-search)
    - Live documentation search from stack.opensaas.au
    - Code generation following OpenSaaS best practices
    - Smart feature suggestions based on your current app
    - Config validation
  - **MCP tools available in Claude Code**:
    - `opensaas_implement_feature` - Start feature wizard
    - `opensaas_feature_docs` - Search documentation
    - `opensaas_list_features` - Browse available features
    - `opensaas_suggest_features` - Get personalized recommendations
    - `opensaas_validate_feature` - Validate implementations

  ### create-opensaas-app
  - **Interactive MCP setup prompt** during project creation
  - Option to enable AI development tools automatically
  - Automatic installation of MCP server if user opts in
  - Helpful instructions if MCP installation is declined or fails

  ## Installation

  Enable AI development tools for an existing project:

  ```bash
  npx @opensaas/stack-cli mcp install
  ```

  Or during project creation:

  ```bash
  npm create opensaas-app@latest my-app
  # When prompted: Enable AI development tools? → yes
  ```

  ## Benefits
  - **Build apps faster**: Describe what you want to build, get complete implementations
  - **Feature-driven development**: Work with high-level features instead of low-level config
  - **Best practices baked in**: Generated code follows OpenSaaS Stack patterns
  - **Live documentation**: Always up-to-date docs from the official site
  - **Single toolkit**: All developer commands in one CLI

  ## Example Usage

  With Claude Code installed and the MCP server enabled, you can:

  ```
  You: "I want to build a food tracking app"

  Claude Code uses MCP tools to:
  1. Ask clarifying questions about requirements
  2. Implement authentication feature (wizard)
  3. Create custom Food and FoodLog lists
  4. Generate complete code with UI and access control
  5. Provide testing and deployment guidance
  ```

## 0.1.7

## 0.1.6

## 0.1.5

## 0.1.4

### Patch Changes

- d2d1720: fix package templates

## 0.1.3

### Patch Changes

- efe2357: Fix dependencies
- efe2357: fix getting started package imports

## 0.1.2

### Patch Changes

- 63197c6: Fix package versions
