# MCP Demo Example

This example demonstrates how to integrate the Model Context Protocol (MCP) with OpenSaaS Stack using Better Auth OAuth authentication.

## Features

- 🔐 **Stack Auth Integration** - Uses `@opensaas/stack-auth` with MCP plugin
- 🛠️ **Generated Tools** - A query tool for every list; create, update and delete tools only on lists that enable them
- 🎯 **Custom Tools** - Publish/unpublish post operations
- 🔒 **Access Control** - All tools respect access control rules
- 📊 **Per-List Configuration** - Enable/disable tools per list
- 👤 **Auto-Generated User List** - User authentication handled by stack-auth

## Quick Start

### 1. Install Dependencies

```bash
pnpm install
```

### 2. Set Up Environment

```bash
cp .env.example .env
```

### 3. Generate the Contract and Types

```bash
pnpm generate
```

This generates:

- `prisma/contract.ts` - the Contract module, with `prisma/contract.json` and `prisma/contract.d.ts` emitted beside it
- `prisma.config.ts` - Prisma CLI configuration
- `.opensaas/types.ts` - TypeScript types
- `.opensaas/context.ts` - Context factory

Commit everything but `.opensaas/`, which is regenerated. `pnpm dev` runs this
for you, and reconciles the database with what it emits.

(MCP tools are not generated to disk — they are derived from the config at request time by `createMcpHandlers`.)

### 4. Start Development Server

```bash
pnpm dev
```

The app runs at `http://localhost:3000`

## MCP Configuration

### Global Configuration

In `opensaas.config.ts`:

```typescript
mcp: {
  enabled: true,
  basePath: '/api/mcp',
  // The app-wide default covers the query tool only
  defaultTools: { read: true }
}
```

Enabling MCP gives each list a query tool. It gives no list a create, update or
delete tool: a list enables each one it wants in its own `mcp.tools`. Setting
`create`, `update` or `delete` under `mcp.defaultTools` is refused at startup.

### List-Level Configuration

```typescript
Post: list({
  fields: {/* ... */},
  mcp: {
    // Each write tool is enabled deliberately; one left out stays off
    tools: {
      create: true,
      update: true,
      delete: true,
    },
    customTools: [
      {
        name: 'publishPost',
        description: 'Publish a draft post',
        inputSchema: z.object({ postId: z.string() }),
        handler: async ({ input, context }) => {
          // Custom logic with full access control
        },
      },
    ],
  },
})
```

## Generated MCP Tools

### Post Tools

- **list_post_query** - Query posts with filters

  ```json
  {
    "where": { "status": { "equals": "published" } },
    "take": 10,
    "skip": 0
  }
  ```

- **list_post_create** - Create a new post

  ```json
  {
    "data": {
      "title": "My Post",
      "slug": "my-post",
      "content": "Post content",
      "status": "draft"
    }
  }
  ```

- **list_post_update** - Update an existing post

  ```json
  {
    "where": { "id": "post-id" },
    "data": { "status": "published" }
  }
  ```

- **list_post_delete** - Delete a post

  ```json
  {
    "where": { "id": "post-id" }
  }
  ```

- **publishPost** (custom) - Publish a draft post

  ```json
  {
    "postId": "post-id"
  }
  ```

- **unpublishPost** (custom) - Unpublish a post
  ```json
  {
    "postId": "post-id"
  }
  ```

### User Tools

- **list_user_query** - Query users

The User list enables no write tool, so an agent cannot create, update or delete users. The auth-injected lists (Session, Account, Verification) get a query tool the same way, governed by the access control rules in `opensaas.config.ts`. Turn a list's query tool off with `mcp: { tools: { read: false } }`, or hide the list from MCP with `mcp: { enabled: false }`.

## Claude Desktop Integration

Add to your Claude Desktop MCP configuration (`~/Library/Application Support/Claude/claude_desktop_config.json` on macOS):

```json
{
  "mcpServers": {
    "opensaas-demo": {
      "url": "http://localhost:3000/api/mcp",
      "transport": {
        "type": "http"
      },
      "auth": {
        "type": "oauth2",
        "authorizationUrl": "http://localhost:3000/.well-known/oauth-authorization-server"
      }
    }
  }
}
```

Restart Claude Desktop, and the tools will be available in the conversation.

### Dynamic client registration

This demo enables dynamic client registration (`allowDynamicClientRegistration` and `allowUnauthenticatedClientRegistration` on `mcp()`), so MCP clients such as Claude Desktop can obtain a `client_id` from `POST /api/auth/oauth2/register` without any manual setup. This means anyone who can reach the server can register a client. Switch both off for production and register clients yourself.

## Access Control

All MCP tools respect the access control rules defined in `opensaas.config.ts`:

### Operation-Level Access

```typescript
const isPublishedOrOwn: AccessControl = ({ session }) => {
  const published = { status: { equals: 'published' } }
  if (!session) return published
  return { OR: [published, { authorId: { equals: session.userId } }] }
}

ownedBy: 'author',
access: {
  operation: {
    query: isPublishedOrOwn,
  }
}
```

`ownedBy` makes the token's user the author of each new post and lets only the
author update or delete it, whatever `author` the agent sends.

### Field-Level Access

```typescript
title: text({
  access: {
    read: () => true,
    create: isSignedIn,
    // Field-level access is boolean-only, so this checks the row directly
    // rather than returning a filter as an operation-level rule can.
    update: ({ session, item }) => !!session && session.userId === item.authorId,
  },
})
```

## Testing MCP Tools

You can test MCP tools directly via HTTP:

```bash
# List available tools
curl -X POST http://localhost:3000/api/mcp \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -d '{"method": "tools/list", "params": {}}'

# Call a tool
curl -X POST http://localhost:3000/api/mcp \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -d '{
    "method": "tools/call",
    "params": {
      "name": "list_post_query",
      "arguments": {
        "where": { "status": { "equals": "published" } },
        "take": 10
      }
    }
  }'
```

## Architecture

```
┌─────────────────┐
│  Claude Desktop │
└────────┬────────┘
         │ OAuth 2.0
         ↓
┌─────────────────┐
│   Better Auth   │ ← MCP Plugin
│   (OAuth Flow)  │
└────────┬────────┘
         │ Access Token
         ↓
┌─────────────────┐
│   MCP Handler   │ ← Tools derived from
│ (stack-core/mcp)│   config at runtime
└────────┬────────┘
         │ context.db
         ↓
┌─────────────────┐
│ Access Control  │ ← Your Rules
│     Engine      │
└────────┬────────┘
         │
         ↓
┌─────────────────┐
│   Postgres      │ ← Your Data
└─────────────────┘
```

## File Structure

```
examples/mcp-demo/
├── opensaas.config.ts           # MCP configuration
├── lib/
│   └── auth.ts                  # Better Auth setup
├── app/
│   ├── api/
│   │   └── mcp/
│   │       └── [[...transport]]/
│   │           └── route.ts     # MCP route handler (uses createMcpHandlers)
│   └── .well-known/
│       ├── oauth-authorization-server/
│       │   └── route.ts         # createOAuthDiscoveryHandler(auth)
│       └── oauth-protected-resource/
│           └── [[...resource]]/
│               └── route.ts         # createOAuthProtectedResourceHandler(auth)
└── .opensaas/                   # Generated
    ├── types.ts
    └── context.ts
```

## Exercising the Tools

`test-mcp-tools.ts` drives the derived CRUD tools and both custom tools, and
`pnpm test` runs it:

```bash
pnpm test
```

That is `opensaas dev -- tsx test-mcp-tools.ts`, so the Dev database is up and
reconciled before the script starts and stopped again when it exits. It builds
the same `createMcpHandlers` this project's route does and posts real JSON-RPC
at it — tool derivation, argument validation, access control and the writes are
the real ones. The one substitution is the session provider: over HTTP that is
better-auth's OAuth, and an access token needs a browser to authorise.

## Next Steps

1. **Customize Access Control** - Add more granular rules (a sign-in page ships at `app/sign-in/`)
2. **Seed a Test User** - `pnpm seed`, which brings the database up around
   `create-user.ts` and stops it again
3. **Add More Custom Tools** - Extend MCP capabilities
4. **Deploy** - Deploy to production with proper OAuth setup

## Learn More

- [Better Auth MCP Plugin](https://www.better-auth.com/docs/plugins/mcp)
- [Model Context Protocol](https://modelcontextprotocol.io)
- [OpenSaaS Stack Documentation](../../README.md)
