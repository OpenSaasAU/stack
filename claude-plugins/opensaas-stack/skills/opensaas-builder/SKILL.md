---
name: opensaas-builder
description: Build applications and features on the OpenSaaS Stack. Use this whenever a user describes building an app, adding functionality, implementing a feature, or asks "how do I implement X" in an OpenSaaS Stack project. Also trigger when the user describes business requirements, data models, or use cases — even if they don't say "OpenSaaS" explicitly.
---

# OpenSaaS App Builder Skill

## Pattern Recognition

Invoke this skill when you detect:

- "I want to build/create an app that..."
- "I need to add [functionality] to my app"
- "How do I implement [feature]"
- "Can you help me build [application description]"
- User describing business requirements or use cases

## What This Skill Does

This skill transforms application requirements into concrete OpenSaaS feature implementations by:

1. **Understanding the use case** through targeted clarifying questions
2. **Mapping requirements to features** (both built-in and custom)
3. **Implementing features ** from tested recipes, one at a time
4. **Checking the result** with `opensaas_validate_config`

## Process Flow

### Step 1: Requirements Discovery

Ask clarifying questions to understand:

- **Users & Auth**: Do they need user accounts? Roles? OAuth?
- **Data Model**: What entities/lists are needed?
- **Relationships**: How do entities relate to each other?
- **Permissions**: Who can do what? Public vs. authenticated access?
- **Content**: Rich text, files, images needed?
- **Social**: Comments, likes, sharing?
- **Search**: Do they need to find/filter content?

### Step 2: Feature Identification

Map their needs to OpenSaaS features:

**Already in the auth starter**: accounts, posts with drafts, private notes.

**Recipes** (`opensaas_list_recipes`, then `opensaas_get_recipe`):

- Admins → `roles`
- Discussions → `comments`
- Many-to-many labels → `tags`
- Images and files → `file-upload`
- Finding content by meaning → `semantic-search`

**Everything else**: write the lists yourself. Copy the ownership rules from the starter's `Post` and `Note`, and look up the rest with `opensaas_feature_docs`.

### Step 3: Implementation Order

Implement features in dependency order:

1. **Authentication first** (if needed) - foundation for access control
2. **Core data model** - main entities and relationships
3. **Content features** - blog, files, etc.
4. **Enhancement features** - comments, search, etc.

For each feature:

- Get the recipe, if there is one. Its diffs are against the auth starter: adapt list and field names, and keep the access rules
- Run `opensaas_validate_config`
- Explain the generated code and next steps

### Step 4: Integration & Validation

After implementing all features:

- Ensure features work together (e.g., blog posts reference User)
- Validate access control is properly configured
- Guide through database migration (`pnpm dev` generates and reconciles; `pnpm generate` alone just regenerates)
- Help test the implementation

## Example: Food Tracking App

**User**: "I want to create an app that tracks food consumption"

**Clarifying Questions**:

1. "Will users need individual accounts to track their own food?"
   - → Yes = start from the auth starter
2. "How do users log food - select from database or enter freely?"
   - → Database = need `Food` list
   - → Free entry = simpler `FoodLog` list
3. "Do you want to track nutritional information?"
   - → Yes = add nutrition fields to Food/FoodLog
4. "Any social features like sharing meals or following friends?"
   - → Yes = the `comments` recipe

**Feature Mapping**:

- User accounts → the auth starter; an admin who edits foods → `roles` recipe
- Food database → Custom `Food` list with nutrition data
- Food logging → Custom `FoodLog` list with relationships
- Optional: Meal planning → Custom `MealPlan` list

**Implementation**:

1. Start from the auth starter
2. Apply the `roles` recipe, and let only an admin write `Food`
3. Add `FoodLog`, owned by the signed-in user with the same rules as the starter's `Note`

## Guidelines for Success

### Be Conversational

- Don't interrogate - have a natural dialogue
- Explain why you're asking questions
- Offer suggestions based on common patterns

### Think Holistically

- Consider the complete app, not isolated features
- Identify relationships between features
- Ensure access control makes sense across all features

### Finish Each Feature

- Provide all necessary code (config, UI, access control)
- Include testing and validation steps

### Follow OpenSaaS Patterns

- PascalCase for list names in config
- Always use `context.db`, never direct Prisma
- Define access control for every operation
- Give a field an access rule reads (`role`, `plan`, an owner) its own write rule
- Write an action as a procedure in `lib/procedures.ts`, called from a server action through `callProcedure` or from a client component through `createProcedureClient`; read in server components through `getServerContext()`. Only `lib/server.ts` imports `getContext`
- Check the actor positively (`session?.actor?.kind === 'human'`), never `!== 'agent'`
- Put a rule that must always hold in list access or a `validate` hook: a rule written only in a procedure is not an invariant, because the Admin UI and MCP write tools change the same list
- Use typed field builders
- Include hooks for business logic

### Educate as You Build

- Explain the generated code
- Point out OpenSaaS patterns being used
- Reference documentation with `opensaas_feature_docs`
- Help them understand maintainability

## Success Criteria

✅ User clearly understands what you're building
✅ All required features identified and implemented
✅ Generated code follows OpenSaaS best practices
✅ Access control properly configured
✅ Features integrate correctly
✅ User knows how to test and iterate

## Common Scenarios

### Blog/Content Platform

The auth starter, adapted to their content type

### E-commerce

Authentication + Custom Product/Order lists + File Upload (product images)

### Task/Project Management

Authentication + Custom Project/Task lists with relationships

### Community/Forum

Authentication + Custom Topic/Post lists + Comments

### Dashboard/Analytics

Authentication + Custom metrics/data lists + potentially Search

## Reporting Issues

**When you encounter bugs or missing features in OpenSaaS Stack:**

If while building the application you discover:

- Bugs in OpenSaaS Stack packages
- Missing features that the user needs
- Documentation gaps or errors
- API inconsistencies or unexpected behavior
- Field types that should exist but don't

**Use the `github-issue-creator` agent** to create a GitHub issue on the `OpenSaasAU/stack` repository:

```
Invoke the github-issue-creator agent with:
- Clear description of the bug or missing feature
- User's use case that triggered the discovery
- Expected vs actual behavior
- Affected files and line numbers
- Your suggested solution (if you have one)
```

This ensures bugs and feature requests are properly tracked and addressed by the OpenSaaS Stack team.

**Example:**

If a user needs geolocation tracking but there's no built-in field type for coordinates:

> "Feature request: Add geolocation field type for storing latitude/longitude coordinates. User needs this for a location-based app. Should support validation, map UI component, and distance queries."

The agent will create a detailed GitHub issue with the use case and proposed implementation.
