# Example and docs site constraints

Status: accepted

These were comments in `examples/` and `docs/` until ADR-0088. Rules already stated in CLAUDE.md (minimal Client Component props, rendering the field registration component) are not repeated here.

## Examples

- `starter-auth`'s User item view overrides the columns of the auth-derived accounts and sessions tables, so the template never shows `accessToken`, `refreshToken` or `idToken` (#752).
- `starter`'s `<html>` carries `suppressHydrationWarning`, because `ThemeScript` sets `data-theme` before hydration.
- `composable-dashboard` projects every `User` it passes to a Client Component, because a whole row carries `password` as a `HashedPassword` instance that cannot be serialised.
- `mcp-demo`'s `mcp()` needs `jwt()` beside it, because better-auth 1.7 builds `mcp()` on its OAuth Provider, which issues JWT access tokens. Its `resource` is the RFC 8707 canonical identifier and must match `mcp.basePath`.
- `mcp-demo`'s test drives the real `createMcpHandlers` but supplies the session directly, because getting an OAuth access token needs a browser.
- Example vitest configs allow 60 seconds per test (120 for hooks in `mcp-demo`), because each test file boots its own Dev database.
- A timestamp column's codec value is a string, so a hook's `item.createdAt` is typed `string`, not `Date`.
- `file-upload-demo`'s `createPost` action returns only the id, so stored file metadata never crosses to the client.

## Docs site

- The search route returns no results when `OPENAI_API_KEY` is unset, and builds its embedding provider on first request, so `next build` can import the route without a key.
- The GitHub icon is a local SVG, because lucide-react 1.0 dropped brand icons.
- The docs show the version from `packages/core/package.json`, which changesets bump only on release, so it matches what `npm install` gives a reader.
