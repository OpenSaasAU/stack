import * as z from 'zod'
import type { OpenSaasConfig } from '../config/types.js'
import {
  isProcedure,
  type Procedure,
  type ProcedureHostContext,
  type ProcedureRegistry,
} from '../procedures/procedure.js'
import { failure, type ProcedureResult } from '../procedures/result.js'
import { guardReporter, runProcedure, type UnexpectedErrorReporter } from '../procedures/run.js'
import { ProcedureHostError, snapshotProcedureRegistry } from '../procedures/validate.js'
import type { McpToolSnapshot } from '../config/mcp-tool-names.js'
import { outputJsonSchema } from './output-json-schema.js'

/** The JSON Schema a tool advertises for its arguments, which MCP requires to be an object. */
export interface McpToolInputSchema {
  type: 'object'
  properties: Record<string, unknown>
  required?: string[]
  [keyword: string]: unknown
}

export interface McpToolOutputSchema {
  type: 'object'
  properties: Record<string, unknown>
  required: string[]
  $defs?: Record<string, unknown>
}

export interface McpProcedureTool<C extends ProcedureHostContext> {
  name: string
  procedure: Procedure<C>
  description: string
  inputSchema: McpToolInputSchema
  outputSchema: McpToolOutputSchema
}

export interface McpToolResult {
  content: { type: 'text'; text: string }[]
  structuredContent?: Record<string, unknown>
  isError?: true
}

export interface ListedMcpTool {
  name: string
  description: string
  inputSchema: McpToolInputSchema
  outputSchema?: McpToolOutputSchema | McpToolInputSchema
}

const LOCAL_DEFINITION = /^#\/\$defs\/(.+)$/

function rootOf(schema: z.core.JSONSchema.BaseSchema): z.core.JSONSchema.BaseSchema {
  const id = schema.$ref === undefined ? undefined : LOCAL_DEFINITION.exec(schema.$ref)?.[1]
  const definition = id === undefined ? undefined : schema.$defs?.[id]
  return typeof definition === 'object' ? definition : schema
}

function describeRoot(root: z.core.JSONSchema.BaseSchema): string {
  if (root.anyOf !== undefined || root.oneOf !== undefined) return 'a union'
  if (Array.isArray(root.type)) return `one of ${root.type.join(', ')}`
  if (root.type !== undefined) return `a JSON ${root.type}`
  return 'not a single JSON type'
}

function inputSchemaOf<C extends ProcedureHostContext>(
  name: string,
  procedure: Procedure<C>,
): McpToolInputSchema {
  const { $schema: _schema, ...schema } = z.toJSONSchema(procedure.input, { io: 'input' })
  const root = rootOf(schema)
  if (root.type !== 'object') {
    throw new ProcedureHostError(
      `Procedure "${name}" is exposed to 'mcp', but its input schema's top level is ${describeRoot(root)}. MCP passes a tool's arguments as one JSON object, so the top level must be an object: a union, a discriminated union or a \`.nullable()\` input is refused there. Move it under a key, for example \`z.object({ choice: … })\`.`,
    )
  }
  const { $ref: _ref, ...rest } = schema
  const { $id: _id, ...definition } = root === schema ? {} : root
  return { ...rest, ...definition, type: 'object', properties: root.properties ?? {} }
}

function outputSchemaOf<C extends ProcedureHostContext>(
  procedure: Procedure<C>,
): McpToolOutputSchema {
  const { $defs: defs, ...data } = outputJsonSchema(procedure.output)
  return {
    type: 'object',
    properties: {
      success: { type: 'boolean' },
      data,
      error: {
        type: 'object',
        properties: {
          code: { type: 'string' },
          message: { type: 'string' },
          fieldErrors: { type: 'object', additionalProperties: { type: 'string' } },
        },
        required: ['code', 'message'],
      },
    },
    required: ['success'],
    ...(defs === undefined ? {} : { $defs: defs }),
  }
}

/**
 * The procedures an MCP handler serves as tools: every one exposing `'mcp'`,
 * keyed by its name. The whole registry is checked first, as every host
 * checks it, so a name any procedure carries is refused for a generated,
 * custom or plugin tool.
 *
 * @throws {ProcedureHostError} for a registry a host cannot serve, or an
 *   MCP-exposed procedure whose input is not an object.
 */
export function mcpProcedureTools<C extends ProcedureHostContext>(
  procedures: ProcedureRegistry<C> | undefined,
  config: OpenSaasConfig,
  mcpTools?: McpToolSnapshot,
): ReadonlyMap<string, McpProcedureTool<C>> {
  const tools = new Map<string, McpProcedureTool<C>>()
  if (procedures === undefined) return tools
  const snapshot = snapshotProcedureRegistry(procedures, { config, mcpTools })
  for (const name of Object.keys(snapshot)) {
    const procedure = snapshot[name]
    if (!isProcedure<C>(procedure) || !procedure.expose.includes('mcp')) continue
    tools.set(name, {
      name,
      procedure,
      description: procedure.description,
      inputSchema: inputSchemaOf(name, procedure),
      outputSchema: outputSchemaOf(procedure),
    })
  }
  return tools
}

function asScopeList(value: string | string[] | undefined): readonly string[] {
  return value === undefined ? [] : typeof value === 'string' ? [value] : value
}

/** The scopes a procedure's tool requires: its own, or the config's `mcp.scopes.write`. */
export function missingProcedureScopes<C extends ProcedureHostContext>(
  tool: McpProcedureTool<C>,
  config: OpenSaasConfig,
  held: readonly string[],
): string[] {
  const required = tool.procedure.scopes ?? asScopeList(config.mcp?.scopes?.write)
  return required.filter((scope) => !held.includes(scope))
}

function defaultUnexpectedError(error: unknown, procedureName: string): void {
  console.error(`Procedure "${procedureName}" failed:`, error)
}

/** The reporter an MCP handler tells of a procedure's unexpected failures. */
export function procedureErrorReporter(
  report: UnexpectedErrorReporter | undefined,
): UnexpectedErrorReporter {
  return guardReporter(report ?? defaultUnexpectedError)
}

/**
 * The procedure tools this session is shown: each one whose scopes the token
 * holds and whose access rule admits the session. Access never sees the
 * input, so a listed tool is one the session may call. A rule that throws
 * leaves its tool out and is reported.
 */
export async function listedProcedureTools<C extends ProcedureHostContext>(
  tools: ReadonlyMap<string, McpProcedureTool<C>>,
  context: C,
  config: OpenSaasConfig,
  held: readonly string[],
  report: UnexpectedErrorReporter,
): Promise<ListedMcpTool[]> {
  const listed: ListedMcpTool[] = []
  for (const tool of tools.values()) {
    if (missingProcedureScopes(tool, config, held).length > 0) continue
    let admitted: boolean
    try {
      admitted = (await tool.procedure.access({ context })) === true
    } catch (error) {
      report(error, tool.name)
      continue
    }
    if (admitted) {
      listed.push({
        name: tool.name,
        description: tool.description,
        inputSchema: tool.inputSchema,
        outputSchema: tool.outputSchema,
      })
    }
  }
  return listed
}

function toolResultOf(
  result: ProcedureResult<unknown, string>,
  name: string,
  report: UnexpectedErrorReporter,
): McpToolResult {
  let text: string
  try {
    text = JSON.stringify(result)
  } catch (error) {
    report(error, name)
    return toolResultOf(failure('INTERNAL'), name, report)
  }
  const content: McpToolResult['content'] = [{ type: 'text', text }]
  const structuredContent: Record<string, unknown> = JSON.parse(text)
  return result.success
    ? { content, structuredContent }
    : { content, structuredContent, isError: true }
}

/**
 * Call a procedure as an MCP tool: the scopes the token must hold, then the
 * shared pipeline (access, input, run, output) under the agent's context.
 * `context` is built only once the scopes are held, and a failure to build it
 * is thrown rather than reported as `INTERNAL`.
 * The tool result's text is the result envelope as JSON, the same body the
 * HTTP host answers with, and a failure sets `isError`.
 */
export async function callProcedureTool<C extends ProcedureHostContext>(
  tool: McpProcedureTool<C>,
  args: unknown,
  options: {
    config: OpenSaasConfig
    held: readonly string[]
    context: () => Promise<C>
    report: UnexpectedErrorReporter
  },
): Promise<McpToolResult> {
  const missing = missingProcedureScopes(tool, options.config, options.held)
  if (missing.length > 0) {
    return toolResultOf(
      failure('DENIED', {
        message: `Tool "${tool.name}" requires the OAuth scope(s): ${missing.join(', ')}.`,
      }),
      tool.name,
      options.report,
    )
  }
  const context = await options.context()
  const result = await runProcedure<C>({
    name: tool.name,
    procedure: tool.procedure,
    context: async () => context,
    readInput: () => ({ ok: true, value: args === undefined ? {} : args }),
    onUnexpectedError: options.report,
  })
  return toolResultOf(result, tool.name, options.report)
}
