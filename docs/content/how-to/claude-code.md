# Claude Code Plugin

Use AI-assisted development with Stack. Describe what you want to build, and Claude works from tested recipes and the current docs.

## Overview

The Stack Claude Code plugin enables **feature-driven development**:

**Traditional approach:**

> "How do I add user authentication?"
> → Lists of manual configuration steps

**With the plugin:**

> "I want to build a recipe sharing app"
> → Claude asks clarifying questions, identifies needed features, and builds each from a tested recipe or the docs

## What You Get

### Commands

- `/opensaas-features` - List the recipes for common features
- `/opensaas-docs` - Search Stack documentation

### Agent

- **opensaas-helper** - Expert assistant that maps requirements to features and implements them systematically

### Skill

- **opensaas-builder** - Proactively invoked when you describe app ideas

### MCP Server Tools

When the MCP server is installed, Claude has access to:

**Recipes and checks:**

- `opensaas_list_recipes` / `opensaas_get_recipe` - Small, tested changes for common features: roles, comments, tags, file upload, semantic search
- `opensaas_validate_config` - Validate opensaas.config.ts with the checks `opensaas generate` runs

**Documentation:**

- `opensaas_feature_docs` - Search live documentation

**Migration:**

- `opensaas_start_migration` / `opensaas_answer_migration` - Migration wizard
- `opensaas_introspect_prisma` / `opensaas_introspect_keystone` - Schema analysis
- `opensaas_search_migration_docs` - Migration documentation search

## Installation

### Option 1: During Project Creation (Recommended)

```bash
npm create opensaas-app@latest my-app --with-ai
```

Or answer "yes" when prompted about AI development tools during interactive setup.

The project then carries a `.mcp.json` that runs the MCP server from its own installed `@opensaas/stack-cli`, so everyone who clones it gets the same version. Claude Code asks you to approve the server the first time you open the project.

### Option 2: Add to Existing Project

From the project folder, register the server its `@opensaas/stack-cli` provides:

```bash
claude mcp add --scope project opensaas-stack -- node node_modules/@opensaas/stack-cli/bin/opensaas.js mcp start
```

This writes `.mcp.json`. Commit it to share the server with your team.

### Option 3: Install Plugin from Marketplace

Add the OpenSaaS repository as a plugin marketplace:

```shell
/plugin marketplace add OpenSaasAU/stack
```

Install the plugin:

```shell
/plugin install opensaas-stack@opensaas-stack-marketplace
```

### For Stack Contributors

The plugin is automatically available when you trust the repository folder in Claude Code.

## MCP Server Setup

The MCP server gives Claude the recipes, the docs and a config check.

### Outside a Stack project

A project being migrated has no `@opensaas/stack-cli` installed yet. Register the published server there instead:

```bash
claude mcp add opensaas-stack -- npx -y @opensaas/stack-cli mcp start
```

For **Claude Desktop**, add the server to its config file instead:

**macOS:** `~/Library/Application Support/Claude/claude_desktop_config.json`

**Windows:** `%APPDATA%\Claude\claude_desktop_config.json`

**Linux:** `~/.config/Claude/claude_desktop_config.json`

```json
{
  "mcpServers": {
    "opensaas": {
      "command": "npx",
      "args": ["-y", "@opensaas/stack-cli", "mcp", "start"],
      "env": {}
    }
  }
}
```

Restart Claude Code after updating the configuration.

## Usage Examples

### Building a New App

```
You: "I want to create a task management app with projects and team collaboration"

Claude will:
1. Ask clarifying questions about requirements
2. Identify needed features (authentication, custom lists, relationships)
3. Start from the matching recipe, or write the lists and access rules it has none for
4. Validate the config
```

### Adding a Feature

```
You: "I need user authentication with Google login"

Claude will:
1. Read the current authentication docs
2. Ask about auth methods, roles, profile fields
3. Change your config, and add the roles recipe if you need an admin
4. Validate the config
```

### Searching Documentation

```
/opensaas-docs

You: "How do relationship fields work?"

Claude will fetch current documentation with code examples.
```

## Recipes

A recipe is a small change to the auth starter: diffs to existing files, any new files, and why the access rules are written as they are. Every recipe is applied to the starter in CI, then linted, type-checked and run as two different users.

| Recipe            | What it adds                                                |
| ----------------- | ----------------------------------------------------------- |
| `roles`           | An admin role that only an admin can grant                  |
| `comments`        | Comments on posts, visible wherever the post is             |
| `tags`            | Tags through a junction list, set only by the post's author |
| `file-upload`     | A cover image, checked for type and size                    |
| `semantic-search` | Search by meaning, limited to posts the session can read    |

You can read them without an agent in [packages/cli/recipes](https://github.com/OpenSaasAU/stack/tree/main/packages/cli/recipes).

## Best Practices

1. **Describe goals, not infrastructure** - Say "I want users to save recipes" not "I need a Recipe model with a userId foreign key"

2. **Answer clarifying questions fully** - The more context you provide, the better the generated code

3. **Keep a recipe's access rules** - Rename lists and fields to suit your app, but change a rule only when you mean to change who can do what

4. **Validate after implementation** - Use `opensaas_validate_config` to check the config

## Troubleshooting

### Plugin Not Loading

1. Verify Claude Code is installed and updated
2. Check that you've trusted the project folder
3. Run `/plugin` to see installed plugins

### MCP Server Not Connecting

1. Verify configuration file exists at the correct path
2. Check that `@opensaas/stack-cli` is accessible via npx
3. Restart Claude Code after configuration changes
4. Check for errors with `/mcp` command

### Features Not Generating

1. Ensure you have a valid `opensaas.config.ts` in your project
2. Run `pnpm install` to ensure dependencies are installed
3. Check that the MCP server can access your project directory

## Next Steps

- [Quick Start](/docs/tutorials/quick-start) - Set up your first OpenSaaS project
- [MCP Setup](/docs/how-to/mcp) - Configure MCP for your deployed app
- [Access Control](/docs/concepts/access-control) - Understand security patterns
- [Authentication](/docs/how-to/authentication) - Detailed auth configuration
