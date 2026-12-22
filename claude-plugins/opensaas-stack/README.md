# OpenSaaS Stack Claude Code Plugin

Feature-driven development assistant for building OpenSaaS Stack applications.

## What This Plugin Provides

### Commands

- `/opensaas-features` - List the recipes for common features
- `/opensaas-docs` - Search OpenSaaS Stack documentation

### Agent

- **opensaas-helper** - Specialized agent that understands OpenSaaS patterns and guides you through building applications from high-level requirements

### Skill

- **opensaas-builder** - Proactively detects when you're describing an app idea and helps implement it from tested recipes

### MCP Server Integration

This plugin works with the MCP server built into `@opensaas/stack-cli` which provides:

**Recipes and checks:**

- `opensaas_list_recipes` / `opensaas_get_recipe` - Small, tested changes for common features: roles, comments, tags, file upload, semantic search
- `opensaas_validate_config` - Validate opensaas.config.ts with the checks `opensaas generate` runs

**Documentation:**

- `opensaas_feature_docs` - Live documentation search

**Migration (shared with the opensaas-migration plugin):**

- `opensaas_start_migration` / `opensaas_answer_migration` - Migration wizard
- `opensaas_introspect_prisma` / `opensaas_introspect_keystone` - Schema analysis
- `opensaas_search_migration_docs` - Migration documentation search

## Installation

### For OpenSaaS Stack Contributors

If you're working in the OpenSaaS Stack repository, the plugin is automatically available when you trust the folder.

### For External Projects

This plugin is part of the OpenSaaS Stack marketplace. Install by adding the marketplace in Claude Code:

```bash
# In Claude Code
/plugin marketplace add OpenSaasAU/stack
/plugin install opensaas-stack@opensaas-stack-marketplace
```

The marketplace also provides:

- **opensaas-migration** - Migration assistant for converting existing projects

Alternatively, set up via MCP:

```bash
npx @opensaas/stack-cli mcp install
```

Or during project creation:

```bash
npm create opensaas-app@latest my-app
# When prompted: Enable AI development tools? → yes
```

## Usage Philosophy

This plugin enables **feature-driven development** instead of infrastructure configuration:

**Traditional approach**:

```
User: "How do I add user authentication?"
Response: [Lists steps to create User model, configure plugin, etc.]
```

**With this plugin**:

```
User: "I want to build a recipe sharing app"
Agent: "Let me understand your requirements:
- Will users need accounts to save recipes?
- Should recipes have ingredients as separate entities?
- Any social features like ratings or comments?

[After answers, systematically implements:
1. Authentication with user accounts
2. Recipe list with relationships
3. Ingredient management
4. Comment system
All with complete code, UI, and access control]"
```

## Example Workflows

### Building a New App

Simply describe what you want:

```
You: "I want to create a task management app"

Agent will:
1. Ask clarifying questions about requirements
2. Identify needed features (auth, custom Task/Project lists)
3. Start from the matching recipe, or write the lists and access rules it has none for
4. Validate the config
```

### Adding a Feature

Ask for what you need:

```
You: "I need user authentication with Google login"

Agent will:
1. Read the current authentication docs with opensaas_feature_docs
2. Ask about auth methods, roles, profile fields
3. Change your config, and add the roles recipe if you need an admin
4. Validate the config
```

### Searching Documentation

Use commands or just ask:

```
/opensaas-docs

You: "How do relationship fields work?"

Agent will:
1. Use opensaas_feature_docs to fetch current docs
2. Show code examples and patterns
3. Link to relevant sections
```

## What Makes This Different

1. **App-level thinking** - Describe goals, not infrastructure
2. **Complete solutions** - Config + UI + access control + docs
3. **Tested recipes** - Every recipe is applied to the auth starter in CI, then linted, type-checked and run as two different users
4. **Live documentation** - Always current with production docs

## Components

### opensaas-helper Agent

Expert assistant that:

- Understands OpenSaaS Stack patterns from CLAUDE.md
- Maps application requirements to features
- Implements features from recipes and the docs
- Enforces best practices (proper access control, strong typing, etc.)
- Validates implementations

### opensaas-builder Skill

Proactively invoked when you describe app ideas:

- Recognizes patterns like "I want to build..." or "I need to add..."
- Asks clarifying questions to understand requirements
- Maps needs to built-in or custom features
- Guides through implementation step-by-step
- Ensures features integrate correctly

### Recipes (via MCP)

- **Roles** - An admin role only an admin can grant
- **Comments** - Visible wherever the post is, changeable by their author
- **Tags** - Many-to-many through a junction list
- **File upload** - An image field checked for type and size
- **Semantic search** - Embeddings, with results limited to what the session can read

Accounts, posts and drafts are already in the auth starter (`npm create opensaas-app@latest my-app -- --with-auth`).

## Links

- [MCP Server Implementation](../../packages/cli/src/mcp/) - Ships inside `@opensaas/stack-cli`
- [OpenSaaS Stack Docs](https://stack.opensaas.au/) - Full documentation
- [GitHub Repository](https://github.com/OpenSaasAU/stack)
- [Examples](../../examples/) - Reference implementations

## Contributing

We welcome contributions! Please see [CONTRIBUTING.md](../../CONTRIBUTING.md).

## License

MIT
