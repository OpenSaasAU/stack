import type { FieldAccess, ListConfig, ListIndex } from '@opensaas/stack-core'
import type { BetterAuthOptions, BetterAuthPlugin, User } from 'better-auth'
import type { ExtendUserListConfig } from '../lists/index.js'

/**
 * better-auth's own callback shape for `sendVerificationEmail`/
 * `sendResetPassword` — `data` is exactly what better-auth passes (no stack
 * abstraction layered on top), and `request` is the raw request that
 * triggered it.
 */
export type SendAuthEmail = (
  data: { user: User; url: string; token: string },
  request?: Request,
) => Promise<void>

/**
 * Sign-in providers, each with Better Auth's own options for it, such as `scope`, `prompt`
 * or `getAccountFields`. `enabled: false` leaves a provider out.
 */
export type SocialProvidersConfig = NonNullable<BetterAuthOptions['socialProviders']>

export type OAuthProvider = NonNullable<SocialProvidersConfig[keyof SocialProvidersConfig]>

export type EmailPasswordConfig = {
  enabled: boolean
  /**
   * Minimum password length
   * @default 8
   */
  minPasswordLength?: number
  /**
   * Require password confirmation (a second "confirm password" field).
   *
   * There is no better-auth server-side equivalent — this is purely a UI
   * concern. `createAuth()` does not read it. Pass it directly to the
   * pre-built forms instead: `<SignUpForm requirePasswordConfirmation={...} />`
   * / `<ResetPasswordForm requirePasswordConfirmation={...} />` (both default
   * to `true`). Setting it here has no effect and `createAuth()` warns if it
   * is configured.
   *
   * @default true
   */
  requireConfirmation?: boolean
  /**
   * Send a password reset email. Passed straight through to better-auth's own
   * `emailAndPassword.sendResetPassword` — the stack does not wrap or
   * reshape it. If not provided, reset emails are logged to console instead
   * of sent outside production; when `NODE_ENV` is `production` and
   * `passwordReset.enabled` is set, omitting it throws.
   *
   * @example
   * ```typescript
   * sendResetPassword: async ({ user, url }) => {
   *   await resend.emails.send({
   *     to: user.email,
   *     subject: 'Reset your password',
   *     html: `<a href="${url}">Reset your password</a>`,
   *   })
   * }
   * ```
   */
  sendResetPassword?: SendAuthEmail
}

export type EmailVerificationConfig = {
  enabled: boolean
  /**
   * Send verification email on sign up
   * @default true
   */
  sendOnSignUp?: boolean
  /**
   * Token expiration in seconds
   * @default 86400 (24 hours)
   */
  tokenExpiration?: number
  /**
   * Send a verification email. Passed straight through to better-auth's own
   * `emailVerification.sendVerificationEmail` — the stack does not wrap or
   * reshape it. If not provided, verification emails are logged to console
   * instead of sent outside production; when `NODE_ENV` is `production`,
   * omitting it throws.
   *
   * @example
   * ```typescript
   * sendVerificationEmail: async ({ user, url }) => {
   *   await resend.emails.send({
   *     to: user.email,
   *     subject: 'Verify your email',
   *     html: `<a href="${url}">Verify your email</a>`,
   *   })
   * }
   * ```
   */
  sendVerificationEmail?: SendAuthEmail
}

export type PasswordResetConfig = {
  enabled: boolean
  /**
   * Token expiration in seconds
   * @default 3600 (1 hour)
   */
  tokenExpiration?: number
}

export type SessionConfig = {
  /**
   * Session expiration in seconds
   * @default 604800 (7 days)
   */
  expiresIn?: number
  /**
   * How often the session should be refreshed, in seconds. Passed straight
   * through to better-auth's own `session.updateAge`. Set `false` to disable
   * refresh entirely (the session expiry is then fixed at creation time).
   * @default 86400 (1 day, matching better-auth's own default)
   */
  updateAge?: number | false
}

/**
 * App-authored operation + field-level access control for the Auth lists,
 * keyed by better-auth model name (not by the derived list key, so it stays
 * remap-proof when e.g. `user.modelName: 'AuthUser'`).
 *
 * Per ADR-0013, the auth plugin ships its created lists (User/Session/
 * Account/Verification) **closed** — no permissive defaults. This is the
 * application's seam to grant them access: the plugin applies each entry to
 * the corresponding list when it creates it (its own `addList` path), so the
 * access rides along with the list's table map, namespace and fields and
 * can't drift from the plugin's shape. A model with no entry here stays closed
 * (deny-by-default).
 *
 * @example
 * ```typescript
 * authPlugin({
 *   access: {
 *     // Signed-in users can read the directory; only self can write.
 *     user: {
 *       operation: {
 *         query: ({ session }) => !!session,
 *         update: ({ session, item }) => session?.userId === item.id,
 *       },
 *     },
 *     // A user can read only their own sessions.
 *     session: {
 *       operation: {
 *         query: ({ session }) =>
 *           session ? { user: { id: { equals: session.userId } } } : false,
 *       },
 *     },
 *   },
 * })
 * ```
 */
export type AuthAccessConfig = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- ListConfig must accept any TypeInfo
  user?: ListConfig<any>['access']
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- ListConfig must accept any TypeInfo
  session?: ListConfig<any>['access']
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- ListConfig must accept any TypeInfo
  account?: ListConfig<any>['access']
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- ListConfig must accept any TypeInfo
  verification?: ListConfig<any>['access']
  /**
   * Access control for the `RateLimit` list — only meaningful when
   * `rateLimit.storage: 'database'` derives it. Per ADR-0013 the list ships
   * closed like the other four; grant access here (e.g. to inspect throttled
   * keys in the Admin UI).
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- ListConfig must accept any TypeInfo
  rateLimit?: ListConfig<any>['access']
}

/**
 * Per-model better-auth configuration block.
 *
 * Mirrors better-auth's own `BetterAuthDBOptions` (the `user`/`session`/
 * `account`/`verification` config a developer already writes): `modelName`
 * renames the table/list and `fields` maps individual better-auth field names
 * to database column names. The auth plugin derives its Auth lists from this
 * config so the generated lists carry the same keys and column maps as the
 * developer's live better-auth tables.
 *
 * @example
 * ```typescript
 * authPlugin({
 *   user: { modelName: 'AuthUser', fields: { name: 'full_name' } },
 *   session: { modelName: 'AuthSession' },
 * })
 * ```
 */
export type AuthModelConfig = {
  /**
   * The table/list name for this model.
   * Becomes the OpenSaaS list key and Prisma model name.
   * @default the default better-auth model name (e.g. 'User', 'Session')
   */
  modelName?: string
  /**
   * The physical database table name for this model, independent of
   * `modelName`. Carried as the derived list's `db.map` (the contract
   * model's `table`).
   *
   * Lets a renamed list key (e.g. `modelName: 'AuthUser'`, to avoid colliding
   * with an app's own domain `User`) still adopt a live table under a
   * different name — most commonly better-auth's own default lowercase
   * table names (`user`, `session`, `account`, `verification`).
   *
   * @default `modelName` when it differs from the better-auth default model
   *   name, otherwise unset (no table map) — i.e. today's behaviour when this
   *   option is not set.
   *
   * @example
   * ```typescript
   * // List key AuthUser, but the live table is still called `user`.
   * user: { modelName: 'AuthUser', tableName: 'user' }
   * ```
   */
  tableName?: string
  /**
   * Map better-auth field names to database column names.
   * Each entry becomes the derived field's own column map.
   *
   * @example
   * ```typescript
   * fields: { name: 'full_name', emailVerified: 'email_verified' }
   * ```
   */
  fields?: Record<string, string>
  /**
   * Database schema (Postgres) for this auth model. Carried as the derived
   * list's `db.schema` (the contract model's `namespace`), overriding the
   * plugin-level {@link AuthConfig.schema} for this one model.
   *
   * @example
   * ```typescript
   * // Place the verification table in a different schema from the rest
   * verification: { schema: 'auth_internal' }
   * ```
   */
  schema?: string
  /**
   * App-authored model-level unique constraints and indexes for this auth
   * model, in the same shape as a list's own {@link ListConfig.db} `indexes`
   * (core's {@link ListIndex}). Entries name this model's own OpenSaaS field
   * keys (e.g. `identifier`, `createdAt` on `verification`) — the same names
   * used in this model's `fields` column map — not raw database column names.
   *
   * The stack already derives some indexes from better-auth's own table
   * definitions (e.g. `User.email` carries a unique constraint). When an
   * entry here covers a column that also carries a derived index, the
   * derived index is suppressed for that column and only this entry is
   * emitted — the
   * application's declaration wins (ADR-0035). This is what makes adopting a
   * live database's real constraint name, or extending a derived column into
   * a composite index, expressible.
   *
   * @example Adopt a live `user.email` unique constraint under its real name
   * ```typescript
   * authPlugin({
   *   user: { indexes: [{ fields: ['email'], unique: true, name: 'user_email_key' }] },
   * })
   * ```
   *
   * @example Extend a derived index into a composite (per-identifier resend cooldown)
   * ```typescript
   * authPlugin({
   *   verification: { indexes: [{ fields: ['identifier', 'createdAt'] }] },
   * })
   * ```
   *
   * An index column carries no sort direction (ADR-0040); a `sort` key on a
   * wrapped field reference is refused at generation.
   */
  indexes?: ListIndex[]
}

export type AuthConfig = {
  emailAndPassword?: EmailPasswordConfig | { enabled: true }

  emailVerification?: EmailVerificationConfig | { enabled: true }

  passwordReset?: PasswordResetConfig | { enabled: true }

  socialProviders?: SocialProvidersConfig

  /**
   * Carries session expiry settings as well as the better-auth `session` model
   * config (`modelName` + field column `fields` maps) used to derive the Auth
   * session list.
   */
  session?: SessionConfig & AuthModelConfig

  /**
   * better-auth `user` model configuration (modelName + field column maps).
   * Used to derive the Auth user list's key, table map, and field column maps.
   *
   * Custom fields beyond the better-auth basics are added via `extendUserList`.
   */
  user?: AuthModelConfig

  account?: AuthModelConfig

  verification?: AuthModelConfig

  /**
   * Database schema (Postgres) for the generated Auth lists.
   *
   * When set, all four Auth lists (user/session/account/verification) are placed
   * in this schema (each list's contract `namespace`), and the stack's
   * multi-schema support is wired automatically: the contract's `namespaces`
   * gains this schema (plus `public`). A per-model
   * {@link AuthModelConfig.schema} overrides this for an individual list.
   *
   * Useful for adopting an existing separate-schema better-auth installation
   * (e.g. an `auth` Postgres schema) so the generated lists diff clean against
   * the live tables. When unset, the Auth lists stay in the default `public`
   * schema (greenfield default unchanged).
   *
   * Only applies to the `postgresql` provider.
   *
   * @example Adopt an `auth`-schema better-auth install
   * ```typescript
   * authPlugin({
   *   schema: 'auth',
   *   user: { modelName: 'AuthUser' },
   *   session: { modelName: 'AuthSession' },
   *   account: { modelName: 'AuthAccount' },
   *   verification: { modelName: 'AuthVerification' },
   * })
   * ```
   */
  schema?: string

  /**
   * The id strategy for the generated Auth lists — `'uuid7'`, `'cuid2'` or
   * `'cuid'` only, never `'int autoincrement'`: the Auth adapter treats every id as a
   * string (ADR-0048, ADR-0060), and better-auth's own `consumeOne` reads
   * the resolved row's `id` expecting exactly that.
   *
   * When unset, the Auth lists inherit the app's own `db.idField` default
   * like any other list, falling back to `'uuid7'` when that too is unset.
   * Set this explicitly when the Auth lists need a *different* strategy from
   * the app's global default — most commonly to adopt a live better-auth
   * install whose `id` columns already hold non-uuid text ids, while the
   * app's own domain lists stay on their own default.
   *
   * @example Adopt a live install already on a text/`cuid2`-shaped id column
   * ```typescript
   * authPlugin({ idField: 'cuid2', ...adoptBetterAuthTables() })
   * ```
   */
  idField?: 'uuid7' | 'cuid2' | 'cuid'

  /**
   * Which fields to include in the session object passed to access control
   * functions — a **flattened projection** of the resolved better-auth
   * session, not the session's own shape. `getSessionFromAuth` (the
   * implementation the scaffolded `getSession()` calls) resolves each name
   * against a fixed precedence: a top-level key on the resolved session
   * object, then the `user` object, then the `session` sub-object.
   * `userId` is special-cased to the authenticated user's `id`.
   *
   * A `customSession` better-auth plugin fully replaces the resolved shape
   * (it can nest fields anywhere, e.g. under its own custom key) —
   * reconciling that shape against `sessionFields` is the application's job.
   * A name better-auth's session lacks but the user list carries (e.g. an
   * `extendUserList` field) is read from the signed-in user's own row by id,
   * as stored. Naming a field here is a deliberate choice, like `needs`: it
   * does not pass through that field's `read` access, since the session must
   * exist before access can be evaluated. A name found nowhere throws at
   * startup.
   *
   * @default ['userId', 'email', 'name']
   *
   * @example
   * ```typescript
   * sessionFields: ['userId', 'email', 'name', 'role']
   * // session will be: { userId: string, email: string, name: string, role: string }
   * ```
   */
  sessionFields?: string[]

  /**
   * Extend the auto-generated User list with custom fields. A field an access
   * rule reads, such as `role`, needs its own write rule: a rule letting people
   * update their own row covers every column in it.
   *
   * @example
   * ```typescript
   * extendUserList: {
   *   fields: {
   *     role: text({
   *       defaultValue: 'user',
   *       access: {
   *         create: ({ session }) => session?.role === 'admin',
   *         update: ({ session }) => session?.role === 'admin',
   *       },
   *     }),
   *     company: text(),
   *   }
   * }
   * ```
   */
  extendUserList?: ExtendUserListConfig

  /**
   * App-authored access control for the Auth lists (User/Session/Account/
   * Verification), keyed by better-auth model name. See {@link AuthAccessConfig}.
   *
   * Per ADR-0013 the auth plugin ships these lists **closed** by default — a
   * model with no entry here denies every operation (`context.db` reads/writes
   * return `null`/`[]` and the list doesn't surface in the admin UI). Grant
   * access explicitly for any Auth list your application reads or writes
   * through `context.db`.
   *
   * For the `user` model specifically, {@link ExtendUserListConfig.access}
   * (via `extendUserList.access`) is still honoured and takes precedence over
   * `access.user` if both are set — it predates this option and remains the
   * narrower, User-specific override.
   */
  access?: AuthAccessConfig

  /**
   * Mark additional better-auth model fields as credentials, so they ship
   * field-level read-denied like the stack's own seeded set (ADR-0036) — the
   * six base-model fields plus, as of issue #1014, the `mcp`/oauth-provider
   * plugin's `oauthClient.clientSecret`/`oauthAccessToken.token`/
   * `oauthRefreshToken.token` and `twoFactor()`'s `twoFactor.secret`/
   * `backupCodes`. Use this for a better-auth plugin the stack doesn't seed a
   * credential set for.
   *
   * Keyed by better-auth's own **model key** (e.g. `'twoFactor'`,
   * `'oauthClient'` — not the derived list key, so it stays remap-proof), each
   * naming better-auth **field keys** (not mapped column names).
   *
   * Strictly additive: an entry can mark further fields as credentials, but
   * can never unmark one of the stack's seeded fields — omitting or emptying
   * a seeded model's list here leaves that model's seeded deny standing. An
   * entry naming a field that doesn't exist on a model the app actually
   * derives (has that plugin registered) throws, naming the model and field;
   * an entry for a model the app doesn't derive at all is a silent no-op.
   * An entry naming an id-referencing relationship field (e.g. an FK ending
   * `Id`) also throws — that field derives to a `relationship()`, never a
   * scalar column, so a deny registered against it could never apply.
   *
   * @example
   * ```typescript
   * authPlugin({
   *   betterAuthPlugins: [passkey()],
   *   credentialFields: { passkey: ['publicKey'] },
   * })
   * ```
   */
  credentialFields?: Record<string, string[]>

  /**
   * Override the field-level access the auth plugin seeds on a derived Auth
   * list field (ADR-0073), keyed by better-auth's own **model key** (e.g.
   * `'user'`, `'session'` — not the derived list key, so it stays
   * remap-proof), each naming better-auth **field keys** (not mapped column
   * names) mapped to a `FieldAccess` (`read`/`create`/`update`).
   *
   * The plugin seeds two kinds of field-level access before this option is
   * applied: the credential read-deny ({@link credentialFields}, ADR-0036),
   * and a write-deny on every field better-auth itself marks `input: false`
   * — a client cannot set it through better-auth's own API either, and a
   * signed-in user's own `context.db` write must not be able to (issue
   * #1618). The base schema marks `user.emailVerified` this way
   * unconditionally; the `admin()` plugin adds `user.role`, `user.banned`,
   * `user.banReason`, `user.banExpires` and `session.impersonatedBy`.
   *
   * Each entry here **replaces** the seeded rule for exactly the operations
   * it names — an operation it doesn't name keeps its seeded rule (or stays
   * unrestricted, if nothing seeded one). This is the seam for reopening a
   * seeded deny, most commonly letting an admin session change `role` from
   * the admin UI.
   *
   * An entry cannot set `read` on a field {@link credentialFields} marks as a
   * credential — that throws at config time naming the model and field,
   * since ADR-0036's read-deny must never be reopened. Validation otherwise
   * follows {@link credentialFields}: an entry naming a field that doesn't
   * exist on a model the app actually derives throws, naming the model and
   * field; an entry for a model the app doesn't derive at all is a silent
   * no-op; an entry naming an id-referencing relationship field throws
   * (that field derives to a `relationship()`, never a scalar column).
   *
   * @example Let an admin session change another user's role
   * ```typescript
   * authPlugin({
   *   betterAuthPlugins: [admin()],
   *   fieldAccess: {
   *     user: {
   *       role: { update: ({ session }) => session?.role === 'admin' },
   *     },
   *   },
   * })
   * ```
   */
  fieldAccess?: Record<string, Record<string, FieldAccess>>

  /**
   * Additional Better Auth plugins to enable
   * Allows integrating any Better Auth plugin (MCP, 2FA, etc.)
   *
   * @example
   * ```typescript
   * import { mcp } from '@opensaas/stack-auth/plugins'
   * import { jwt } from 'better-auth/plugins'
   *
   * betterAuthPlugins: [
   *   jwt(), // required alongside mcp() since better-auth 1.7
   *   mcp({ loginPage: '/sign-in', consentPage: '/consent', resource: 'https://your-app.com/api/mcp' })
   * ]
   * ```
   */
  betterAuthPlugins?: BetterAuthPlugin[]

  /**
   * Rate limiting configuration
   * Controls rate limiting for authentication endpoints
   *
   * `storage` mirrors better-auth's own `rateLimit.storage` option
   * (`'memory' | 'database' | 'secondary-storage'`, default `'memory'`). Set
   * it to `'database'` to persist the limiter across restarts/instances — the
   * plugin then derives a fifth `RateLimit` Auth list (per ADR-0007) so the
   * required table exists in the generated contract, following the same
   * adoption knobs (`modelName`/`fields`/`tableName`/`schema`) the other four
   * models carry. Derivation keys off `storage` alone — `enabled: false` with
   * `storage: 'database'` still produces the list, since better-auth still
   * expects the table regardless of whether the limiter is currently active
   * (`enabled` is routinely environment-driven; tying the schema to it would
   * make dev/prod schemas differ).
   *
   * Setting `storage` via `betterAuthOptions.rateLimit.storage` is rejected —
   * use this option instead, since it also has schema consequences the
   * passthrough can't apply.
   *
   * @example
   * ```typescript
   * // Disable rate limiting for testing
   * rateLimit: {
   *   enabled: process.env.DISABLE_RATE_LIMITING !== 'true',
   * }
   *
   * // Custom rate limits
   * rateLimit: {
   *   enabled: true,
   *   window: 60,  // 60 seconds
   *   max: 100,    // 100 requests per window
   * }
   *
   * // Persist the limiter in the database (derives a RateLimit list)
   * rateLimit: {
   *   enabled: true,
   *   storage: 'database',
   * }
   * ```
   */
  rateLimit?: {
    enabled: boolean
    /**
     * Time window in seconds
     * @default 60
     */
    window?: number
    /**
     * Maximum requests per window
     * @default 100
     */
    max?: number
    /**
     * Where better-auth persists the rate limiter.
     * @default 'memory'
     */
    storage?: 'memory' | 'database' | 'secondary-storage'
  } & AuthModelConfig

  /**
   * Escape hatch for better-auth options the stack doesn't model — typed as
   * better-auth's own `BetterAuthOptions` so it stays in step with
   * better-auth's surface without the stack re-declaring it. Deep-merged into
   * the options `createAuth()` builds, applied LAST: a plain-object value at a
   * given key merges recursively with whatever the stack already set there
   * (so e.g. `session: { cookieCache: {...} }` adds alongside the stack's own
   * `session.expiresIn`/`updateAge` rather than clobbering them); any other
   * value (including arrays) replaces the stack's value outright. On a genuine
   * key collision, this option wins.
   *
   * `database` and `plugins` are rejected — they're already the dedicated
   * seams (the stack's `db` config, and `betterAuthPlugins` respectively) and
   * accepting them here would create two unranked ways to set the same thing.
   * So is `additionalFields` under `user`/`session`/`account`/`verification` —
   * it has schema consequences (new columns) that a passthrough can't also
   * apply to the generated contract; add fields to the derived list
   * instead (`extendUserList` for the user model, or declare the list
   * yourself for the others).
   *
   * The same options object is available standalone via
   * `buildBetterAuthOptions()` (`@opensaas/stack-auth/server`) for apps that
   * still need to hand-wire their own `betterAuth()` instance.
   *
   * @example
   * ```typescript
   * authPlugin({
   *   betterAuthOptions: {
   *     databaseHooks: { user: { create: { after: syncDomainUser } } },
   *     session: { cookieCache: { enabled: true, maxAge: 300 } },
   *     verification: { storeIdentifier: 'hashed' },
   *     baseURL: process.env.BETTER_AUTH_URL,
   *   },
   * })
   * ```
   */
  betterAuthOptions?: Partial<BetterAuthOptions>
}

/**
 * Resolved per-model auth configuration after normalization.
 * Always carries a concrete `modelName` (the developer's override or the
 * better-auth default) and a (possibly empty) `fields` column map. `tableName`
 * is the resolved physical table name — `undefined` means no table map is
 * set (the list key doubles as the table name). `schema` carries the
 * resolved Postgres schema for the model (per-model override, else the
 * plugin-level schema, else `undefined` for the default `public` schema).
 */
export type NormalizedAuthModelConfig = {
  modelName: string
  tableName?: string
  fields: Record<string, string>
  schema?: string
  /** App-authored `db.indexes` entries for this model (see {@link AuthModelConfig.indexes}). Defaults to `[]`. */
  indexes?: ListIndex[]
}

/**
 * Resolved auth model configuration for all four better-auth models, plus an
 * optional fifth for the database-backed rate limiter.
 * Consumed by the Auth-list derivation and the runtime user-key resolution.
 */
export type NormalizedAuthModels = {
  user: NormalizedAuthModelConfig
  session: NormalizedAuthModelConfig
  account: NormalizedAuthModelConfig
  verification: NormalizedAuthModelConfig
  /**
   * Present only when `rateLimit.storage === 'database'` — derives a fifth
   * `RateLimit` Auth list. Absent (not `undefined`-valued) otherwise, so
   * `Object.values(models)` never yields a model-less entry.
   */
  rateLimit?: NormalizedAuthModelConfig
}

export type NormalizedAuthConfig = Required<
  Omit<
    AuthConfig,
    | 'emailAndPassword'
    | 'emailVerification'
    | 'passwordReset'
    | 'betterAuthPlugins'
    | 'rateLimit'
    | 'session'
    | 'user'
    | 'account'
    | 'verification'
    | 'schema'
    | 'idField'
  >
> & {
  emailAndPassword: Required<EmailPasswordConfig>
  emailVerification: Required<EmailVerificationConfig>
  passwordReset: Required<PasswordResetConfig>
  /** Resolved session expiry settings (model config lives under `models.session`). */
  session: Required<SessionConfig>
  models: NormalizedAuthModels
  /**
   * Plugin-level Postgres schema for the Auth lists, if any. Resolved per-model
   * schemas live on `models.<model>.schema`; this is the unresolved plugin-level
   * default (used to wire the datasource `schemas` array during generation).
   */
  schema?: string
  /**
   * Explicit `authPlugin({ idField })` override, if any — unresolved against
   * the app's own `db.idField` default, which `authPlugin`'s `init` reads
   * from the config it receives there rather than here (ADR-0048/0060).
   */
  idField?: 'uuid7' | 'cuid2' | 'cuid'
  betterAuthPlugins: BetterAuthPlugin[]
  rateLimit?: {
    enabled: boolean
    window?: number
    max?: number
    storage?: 'memory' | 'database' | 'secondary-storage'
  }
}
