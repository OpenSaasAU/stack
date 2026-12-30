import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { spawnSync } from 'child_process'
import * as fs from 'fs'
import * as path from 'path'
import { fileURLToPath } from 'node:url'
import * as os from 'os'
import type { OpenSaasConfig, FieldConfig } from '@opensaas/stack-core'
import {
  deriveContract,
  deriveDependencyTable,
  validateConfigFields,
  validateNeedsDeclarations,
  validateDatabaseConfig,
  validateRelations,
} from '@opensaas/stack-core'
import { text, timestamp, relationship, virtual } from '@opensaas/stack-core/fields'
import {
  writeContractModule,
  writePrismaConfig,
  writeTypes,
  writeLists,
  writeContext,
  writePluginTypes,
  resolveOutputPaths,
} from '../generator/index.js'
import {
  formatFieldValidationErrors,
  formatNeedsClosureErrors,
  formatConfigRefusals,
  generateCommand,
  GenerationFailedError,
  type GenerateCommandOptions,
  type GenerationOutput,
} from './generate.js'

vi.mock('ora', () => ({
  default: vi.fn(() => ({
    start: vi.fn().mockReturnThis(),
    succeed: vi.fn().mockReturnThis(),
    fail: vi.fn().mockReturnThis(),
    text: '',
  })),
}))

vi.mock('chalk', () => ({
  default: {
    bold: vi.fn((str) => str),
    cyan: vi.fn((str) => str),
    gray: vi.fn((str) => str),
    red: vi.fn((str) => str),
    yellow: vi.fn((str) => str),
    green: vi.fn((str) => str),
  },
}))

describe('Generate Command Integration', () => {
  let tempDir: string

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'generate-test-'))
  })

  afterEach(() => {
    if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true })
    }
  })

  describe('Generator Integration', () => {
    const config: OpenSaasConfig = {
      db: { provider: 'postgresql' },
      lists: {
        User: {
          fields: {
            name: text({ validation: { isRequired: true } }),
            email: text({ validation: { isRequired: true } }),
            posts: relationship({ ref: 'Post.author', many: true }),
          },
        },
        Post: {
          fields: {
            title: text({ validation: { isRequired: true } }),
            author: relationship({ ref: 'User.posts' }),
          },
        },
      },
    }

    function writeAll(cwd: string, forConfig: OpenSaasConfig = config) {
      const { paths, crossReferences } = resolveOutputPaths(
        cwd,
        forConfig.output,
        forConfig.opensaasPath,
      )
      const data = deriveContract(forConfig)

      writeContractModule(data, paths.contractModule)
      writePrismaConfig(data, paths.prismaConfig, {
        contractModule: crossReferences.prismaConfigContract,
        outputDir: crossReferences.prismaConfigOutput,
      })
      const dependencies = deriveDependencyTable(forConfig)
      writeTypes(forConfig, paths.types, dependencies, crossReferences.contractJsonImport)
      writeLists(forConfig, paths.lists, dependencies)
      writeContext(forConfig, data, paths.context, {
        configImport: crossReferences.configImport,
        contractJsonImport: crossReferences.contractJsonImport,
      })
      writePluginTypes(forConfig, paths.pluginTypes)

      return { paths, crossReferences }
    }

    it('writes the Contract module, prisma.config.ts and the four bundle files', () => {
      const { paths } = writeAll(tempDir)

      expect(fs.existsSync(paths.contractModule)).toBe(true)
      expect(fs.existsSync(paths.prismaConfig)).toBe(true)
      expect(fs.existsSync(paths.types)).toBe(true)
      expect(fs.existsSync(paths.lists)).toBe(true)
      expect(fs.existsSync(paths.context)).toBe(true)
      expect(fs.existsSync(paths.pluginTypes)).toBe(true)
    })

    it('writes no Prisma schema and no generated client tree', () => {
      writeAll(tempDir)

      expect(fs.existsSync(path.join(tempDir, 'prisma', 'schema.prisma'))).toBe(false)
      expect(fs.existsSync(path.join(tempDir, '.opensaas', 'prisma-client'))).toBe(false)
      expect(fs.readdirSync(path.join(tempDir, 'prisma'))).toEqual(['contract.ts'])
    })

    it('creates the directories it writes into', () => {
      const nested = path.join(tempDir, 'deep', 'project')
      const { paths } = writeAll(nested)

      expect(fs.existsSync(path.dirname(paths.contractModule))).toBe(true)
      expect(fs.existsSync(paths.opensaasDir)).toBe(true)
    })

    it('overwrites existing files rather than appending', () => {
      const { paths } = writeAll(tempDir)
      fs.writeFileSync(paths.contractModule, '// stale\n')

      writeAll(tempDir)

      expect(fs.readFileSync(paths.contractModule, 'utf-8')).not.toContain('stale')
    })

    it('produces identical output across runs', () => {
      const { paths } = writeAll(tempDir)
      const first = {
        contract: fs.readFileSync(paths.contractModule, 'utf-8'),
        prismaConfig: fs.readFileSync(paths.prismaConfig, 'utf-8'),
        types: fs.readFileSync(paths.types, 'utf-8'),
        context: fs.readFileSync(paths.context, 'utf-8'),
      }

      writeAll(tempDir)

      expect(fs.readFileSync(paths.contractModule, 'utf-8')).toBe(first.contract)
      expect(fs.readFileSync(paths.prismaConfig, 'utf-8')).toBe(first.prismaConfig)
      expect(fs.readFileSync(paths.types, 'utf-8')).toBe(first.types)
      expect(fs.readFileSync(paths.context, 'utf-8')).toBe(first.context)
    })

    it('handles a config with no lists', () => {
      const { paths } = writeAll(tempDir, { db: { provider: 'postgresql' }, lists: {} })

      const contract = fs.readFileSync(paths.contractModule, 'utf-8')
      expect(contract).toContain('export const contract = defineContract(')
      expect(contract).toContain('models: {')
    })

    it('honours the opensaasPath fallback', () => {
      const { paths } = writeAll(tempDir, { ...config, opensaasPath: '.custom' })

      expect(paths.opensaasDir).toBe(path.join(tempDir, '.custom'))
      expect(fs.existsSync(path.join(tempDir, '.custom', 'context.ts'))).toBe(true)
      expect(fs.existsSync(path.join(tempDir, '.opensaas'))).toBe(false)
    })
  })

  describe('Configurable output paths', () => {
    const config: OpenSaasConfig = {
      db: { provider: 'postgresql' },
      output: {
        contractModule: 'prisma-opensaas/contract.ts',
        opensaasDir: 'generated/opensaas',
      },
      lists: { User: { fields: { name: text() } } },
    }

    function writeRelocated(cwd: string, forConfig: OpenSaasConfig = config) {
      const { paths, crossReferences } = resolveOutputPaths(
        cwd,
        forConfig.output,
        forConfig.opensaasPath,
      )
      const data = deriveContract(forConfig)
      writeContractModule(data, paths.contractModule)
      writePrismaConfig(data, paths.prismaConfig, {
        contractModule: crossReferences.prismaConfigContract,
        outputDir: crossReferences.prismaConfigOutput,
      })
      writeTypes(
        forConfig,
        paths.types,
        deriveDependencyTable(forConfig),
        crossReferences.contractJsonImport,
      )
      writeContext(forConfig, data, paths.context, {
        configImport: crossReferences.configImport,
        contractJsonImport: crossReferences.contractJsonImport,
      })
      return { paths, crossReferences }
    }

    it('types.ts and context.ts import the same relocated contract declarations', () => {
      const { paths } = writeRelocated(tempDir)

      const specifier = (file: string) =>
        fs.readFileSync(file, 'utf-8').match(/from '(\.[^']*contract\.d\.js)'/)?.[1]
      const typesSpecifier = specifier(paths.types)
      expect(typesSpecifier).toBeDefined()
      expect(typesSpecifier).toBe(specifier(paths.context))
      expect(path.resolve(paths.opensaasDir, typesSpecifier!)).toBe(
        path.join(tempDir, 'prisma-opensaas', 'contract.d.js'),
      )
    })

    it('writes the Contract module and bundle to the configured locations', () => {
      const { paths } = writeRelocated(tempDir)

      expect(fs.existsSync(path.join(tempDir, 'prisma-opensaas', 'contract.ts'))).toBe(true)
      expect(fs.existsSync(path.join(tempDir, 'generated', 'opensaas', 'context.ts'))).toBe(true)
      expect(paths.contractJson).toBe(path.join(tempDir, 'prisma-opensaas', 'contract.json'))
      expect(fs.existsSync(path.join(tempDir, 'prisma'))).toBe(false)
      expect(fs.existsSync(path.join(tempDir, '.opensaas'))).toBe(false)
    })

    it('generates prisma.config.ts at the root pointing at the configured module', () => {
      writeRelocated(tempDir)

      const prismaConfig = fs.readFileSync(path.join(tempDir, 'prisma.config.ts'), 'utf-8')
      expect(prismaConfig).toContain("contract: './prisma-opensaas/contract.ts',")
      expect(prismaConfig).toContain("output: './prisma-opensaas',")
    })

    it('context.ts reaches opensaas.config and contract.json through resolvable paths', () => {
      const { paths } = writeRelocated(tempDir)

      const context = fs.readFileSync(paths.context, 'utf-8')
      const configSpecifier = context.match(/from '(\.[^']*opensaas\.config[^']*)'/)?.[1]
      const contractSpecifier = context.match(/from '(\.[^']*contract\.json)'/)?.[1]
      expect(configSpecifier).toBeDefined()
      expect(contractSpecifier).toBeDefined()

      expect(path.resolve(paths.opensaasDir, configSpecifier!)).toBe(
        path.join(tempDir, 'opensaas.config.ts'),
      )
      expect(path.resolve(paths.opensaasDir, contractSpecifier!)).toBe(paths.contractJson)
    })

    it('leaves defaults unchanged when no output block is set', () => {
      const { paths } = writeRelocated(tempDir, {
        db: { provider: 'postgresql' },
        lists: { User: { fields: { name: text() } } },
      })

      expect(paths.contractModule).toBe(path.join(tempDir, 'prisma', 'contract.ts'))
      expect(paths.opensaasDir).toBe(path.join(tempDir, '.opensaas'))
    })
  })

  describe('opensaasPath / output.opensaasDir precedence', () => {
    const lists = { User: { fields: { name: text() } } }

    it('relocates the bundle via opensaasPath alone', () => {
      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        opensaasPath: '.custom',
        lists,
      }
      const { paths } = resolveOutputPaths(tempDir, config.output, config.opensaasPath)
      expect(paths.opensaasDir).toBe(path.join(tempDir, '.custom'))
    })

    it('lets output.opensaasDir override opensaasPath when both are set', () => {
      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        opensaasPath: '.custom',
        output: { opensaasDir: 'generated/opensaas' },
        lists,
      }
      const { paths } = resolveOutputPaths(tempDir, config.output, config.opensaasPath)
      expect(paths.opensaasDir).toBe(path.join(tempDir, 'generated', 'opensaas'))
      expect(fs.existsSync(path.join(tempDir, '.custom'))).toBe(false)
    })
  })

  describe('Field self-containment validation', () => {
    it('passes a compliant config with no errors', () => {
      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {
          Post: {
            fields: {
              title: text({ validation: { isRequired: true } }),
            },
          },
        },
      }

      expect(validateConfigFields(config)).toEqual([])
    })

    it('reports a non-compliant field with a friendly message instead of a stack trace', () => {
      const brokenField = text()
      delete brokenField.getContractField

      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {
          Post: {
            fields: {
              title: brokenField as FieldConfig,
            },
          },
        },
      }

      const errors = validateConfigFields(config)
      expect(errors).toHaveLength(1)
      expect(errors[0]).toMatchObject({
        listKey: 'Post',
        fieldKey: 'title',
        missingMember: 'getContractField',
      })

      const message = formatFieldValidationErrors(errors)
      expect(message).toContain('Post.title')
      expect(message).toContain('getContractField()')
      expect(message).toContain('self-containment contract')
      expect(message).not.toContain('at Object.')
      expect(message).not.toContain('.js:')
    })

    it('aggregates multiple non-compliant fields across lists into one message', () => {
      const noContract = text()
      delete noContract.getContractField
      const noZod = text()
      delete noZod.getZodSchema

      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {
          Post: { fields: { title: noContract as FieldConfig } },
          User: { fields: { name: noZod as FieldConfig } },
        },
      }

      const errors = validateConfigFields(config)
      expect(errors).toHaveLength(2)

      const message = formatFieldValidationErrors(errors)
      expect(message).toContain('2 field(s)')
      expect(message).toContain('Post.title')
      expect(message).toContain('User.name')
    })

    it('leaves a field descriptor’s refusal to the config-surface step that reports it', () => {
      const refusalMessage = 'embedding "Article.embedding": dimensions must be at most 2000'
      const refusing: FieldConfig = {
        type: 'embedding',
        outputType: 'string',
        getZodSchema: () => text().getZodSchema!('embedding', 'create'),
        getContractField: () => {
          throw new Error(refusalMessage)
        },
      }

      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: { Article: { fields: { embedding: refusing } } },
      }

      expect(validateConfigFields(config)).toEqual([])
      expect(validateNeedsDeclarations(config)).toEqual([])

      const refusals = [...validateDatabaseConfig(config), ...validateRelations(config)]
      expect(refusals).toEqual([
        {
          listKey: 'Article',
          entry: 'fields.embedding',
          reason: 'field-descriptor-error',
          message:
            'List "Article": fields.embedding cannot describe its contract column — ' +
            refusalMessage,
          cause: new Error(refusalMessage),
        },
      ])
      expect(formatConfigRefusals(refusals)).toContain(refusalMessage)
    })
  })

  describe('Declared dependency (`needs`, ADR-0025) validation', () => {
    it('passes a compliant config with no errors', () => {
      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {
          LineItem: {
            fields: {
              price: text(),
              order: relationship({ ref: 'Order.lineItems' }),
            },
          },
          Order: {
            fields: {
              lineItems: relationship({ ref: 'LineItem.order', many: true }),
              total: virtual({
                type: 'number',
                needs: ['lineItems'],
                hooks: { resolveOutput: () => 0 },
              }),
            },
          },
        },
      }

      expect(validateNeedsDeclarations(config)).toEqual([])
    })

    it('accepts a `needs` entry naming a stored column (ADR-0051)', () => {
      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {
          Post: {
            fields: {
              title: text(),
              excerpt: virtual({
                type: 'string',
                needs: ['title'],
                hooks: { resolveOutput: () => 'x' },
              }),
            },
          },
        },
      }

      expect(validateNeedsDeclarations(config)).toEqual([])
    })

    it('reports a `needs` declaration on a field with no resolveOutput hook', () => {
      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {
          Post: {
            fields: {
              title: text(),
              badField: text({ needs: ['title'] }),
            },
          },
        },
      }

      const errors = validateNeedsDeclarations(config)
      expect(errors).toHaveLength(1)
      expect(errors[0]).toMatchObject({
        listKey: 'Post',
        fieldKey: 'badField',
        reason: 'no-resolve-output',
      })

      const message = formatNeedsClosureErrors(errors)
      expect(message).toContain('Post.badField')
      expect(message).toContain('no resolveOutput hook')
    })

    it('accepts a mutually recursive needs declaration, which is now one hop each way', () => {
      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {
          A: {
            fields: {
              b: relationship({ ref: 'B.a' }),
              computed: virtual({
                type: 'string',
                needs: ['b'],
                hooks: { resolveOutput: () => 'x' },
              }),
            },
          },
          B: {
            fields: {
              a: relationship({ ref: 'A.b' }),
              computed: virtual({
                type: 'string',
                needs: ['a'],
                hooks: { resolveOutput: () => 'x' },
              }),
            },
          },
        },
      }

      expect(validateNeedsDeclarations(config)).toEqual([])
      const table = deriveDependencyTable(config)
      expect(table.A.fields.computed.relations).toEqual(['b'])
      expect(table.B.fields.computed.relations).toEqual(['a'])
    })
  })

  describe('Config surface refusals (ADR-0040, ADR-0048, ADR-0064)', () => {
    it('passes a compliant config with no refusals', () => {
      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {
          Post: {
            fields: {
              title: text(),
              author: relationship({ ref: 'User.posts', db: { onDelete: 'cascade' } }),
            },
            db: { indexes: [{ fields: ['title', 'author'], unique: true }] },
          },
          User: { fields: { posts: relationship({ ref: 'Post.author', many: true }) } },
        },
      }

      expect([...validateDatabaseConfig(config), ...validateRelations(config)]).toEqual([])
    })

    it('reports an index-sort refusal with the list and the entry visible', () => {
      const sorted: { field: string; sort: 'desc' } = { field: 'createdAt', sort: 'desc' }
      const config: OpenSaasConfig = {
        db: { provider: 'postgresql' },
        lists: {
          AuthVerification: {
            fields: { identifier: text(), createdAt: timestamp() },
            db: { indexes: [{ fields: ['identifier', sorted] }] },
          },
        },
      }

      const refusals = [...validateDatabaseConfig(config), ...validateRelations(config)]
      expect(refusals).toHaveLength(1)
      expect(refusals[0]).toMatchObject({
        listKey: 'AuthVerification',
        entry: 'db.indexes[0]',
        reason: 'index-sort',
      })

      const message = formatConfigRefusals(refusals)
      expect(message).toContain('1 config declaration(s) the contract cannot carry')
      expect(message).toContain('List "AuthVerification"')
      expect(message).toContain('db.indexes[0]')
      expect(message).toContain('Remove "sort"')
    })
  })

  describe('generateCommand failure contract (#1223)', () => {
    let originalCwd: string
    let exitSpy: ReturnType<typeof vi.spyOn>

    beforeEach(() => {
      originalCwd = process.cwd()
      exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => {
        throw new Error('generateCommand must not call process.exit')
      })
    })

    afterEach(() => {
      process.chdir(originalCwd)
      exitSpy.mockRestore()
    })

    it('throws GenerationFailedError instead of exiting when opensaas.config.ts is missing', async () => {
      process.chdir(tempDir)

      await expect(generateCommand()).rejects.toBeInstanceOf(GenerationFailedError)
      await expect(generateCommand()).rejects.toThrow('opensaas.config.ts not found')
      expect(exitSpy).not.toHaveBeenCalled()
    })
  })

  describe('generateCommand warns on a chained array-form needs (ADR-0085)', () => {
    const fields = import.meta.resolve('@opensaas/stack-core/fields')

    async function warningsFor(
      needs: string,
      options: GenerateCommandOptions = {},
    ): Promise<string> {
      const originalCwd = process.cwd()
      fs.writeFileSync(
        path.join(tempDir, 'opensaas.config.ts'),
        `import { relationship, text, virtual } from ${JSON.stringify(fileURLToPath(fields))}
const label = (needs) =>
  virtual({ type: 'string', needs, hooks: { resolveOutput: () => '' } })
export default {
  db: { provider: 'postgresql' },
  lists: {
    Author: { fields: { name: text() } },
    Post: {
      fields: {
        author: relationship({ ref: 'Author' }),
        comments: relationship({ ref: 'Comment.post', many: true }),
        label: label(['author']),
      },
    },
    Comment: {
      fields: { post: relationship({ ref: 'Post.comments' }), label: label(${needs}) },
    },
  },
}
`,
      )
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      process.chdir(tempDir)
      try {
        await expect(
          generateCommand({
            ...options,
            stagingDir: path.join(tempDir, 'staged'),
            checkConfig: () => {
              throw new Error('reached checkConfig')
            },
          }),
        ).rejects.toThrow('reached checkConfig')
        return warn.mock.calls.flat().join(' ')
      } finally {
        process.chdir(originalCwd)
        warn.mockRestore()
      }
    }

    it('names both fields and the object form, without failing', async () => {
      const warned = await warningsFor("['post']")
      expect(warned).toContain('"Comment.label"')
      expect(warned).toContain('"Post.label"')
      expect(warned).toContain('needs: { post: { author: true } }')
    })

    it('accepts the remedy it names, silently', async () => {
      expect(await warningsFor('{ post: { author: true } }')).toBe('')
    })

    it('hands a withheld warning to the caller instead of printing it', async () => {
      const withheld: string[] = []

      const printed = await warningsFor("['post']", {
        output: 'failures',
        onWithheldWarning: (warning) => withheld.push(warning),
      })

      expect(printed).toBe('')
      expect(withheld).toEqual([expect.stringContaining('"Comment.label"')])
    })
  })

  describe('generateCommand checkConfig', () => {
    let originalCwd: string

    beforeEach(() => {
      originalCwd = process.cwd()
    })

    afterEach(() => {
      process.chdir(originalCwd)
    })

    it("refuses by the check's message and writes nothing", async () => {
      fs.writeFileSync(
        path.join(tempDir, 'opensaas.config.ts'),
        "export default { db: { provider: 'postgresql' }, lists: {} }\n",
      )
      process.chdir(tempDir)

      await expect(
        generateCommand({
          stagingDir: path.join(tempDir, 'staged'),
          checkConfig: () => {
            throw new Error('restart please')
          },
        }),
      ).rejects.toThrow('restart please')

      expect(fs.existsSync(path.join(tempDir, 'migrations'))).toBe(false)
      expect(fs.existsSync(path.join(tempDir, 'staged'))).toBe(false)
      expect(fs.existsSync(path.join(tempDir, 'prisma'))).toBe(false)
    })
  })

  describe('generateCommand with a pack it cannot resolve', () => {
    let originalCwd: string

    beforeEach(() => {
      originalCwd = process.cwd()
    })

    afterEach(() => {
      process.chdir(originalCwd)
    })

    it('refuses before it writes a file that would import the pack', async () => {
      fs.writeFileSync(
        path.join(tempDir, 'opensaas.config.ts'),
        "export default { db: { provider: 'postgresql', extensions: [{ name: 'missing', from: '@acme/missing' }] }, lists: {} }\n",
      )
      process.chdir(tempDir)

      await expect(generateCommand({ output: 'failures' })).rejects.toThrow(
        'declared extension pack unresolvable',
      )

      expect(fs.readdirSync(tempDir)).toEqual(['opensaas.config.ts'])
    })
  })

  describe('generateCommand output', () => {
    const generateWith = async (output: GenerationOutput, config: string): Promise<string> => {
      const originalCwd = process.cwd()
      const printed: string[] = []
      const record = (...parts: unknown[]): void => {
        printed.push(parts.map(String).join(' '))
      }
      const spies = [
        vi.spyOn(console, 'log').mockImplementation(record),
        vi.spyOn(console, 'error').mockImplementation(record),
      ]
      fs.writeFileSync(path.join(tempDir, 'opensaas.config.ts'), config)
      process.chdir(tempDir)
      try {
        await generateCommand({
          output,
          stagingDir: path.join(tempDir, 'staged'),
          checkConfig: () => {
            throw new Error('reached checkConfig')
          },
        }).catch(() => {})
        return printed.join('\n')
      } finally {
        process.chdir(originalCwd)
        for (const spy of spies) spy.mockRestore()
      }
    }

    const valid = "export default { db: { provider: 'postgresql' }, lists: {} }\n"
    const refused =
      "export default { db: { provider: 'postgresql' }, lists: { Post: { fields: { title: { type: 'mystery' } } } } }\n"

    it('prints its steps by default and none of them when asked for warnings only', async () => {
      expect(await generateWith('steps', valid)).toContain('OpenSaas Generator')
      expect(await generateWith('warnings', valid)).toBe('')
    })

    it('prints a refusal in full however quiet it was asked to be', async () => {
      const inFull = await generateWith('steps', refused)
      expect(inFull).toContain('Post.title')

      for (const output of ['warnings', 'failures'] as const) {
        expect(await generateWith(output, refused)).toContain('Post.title')
      }
    })
  })

  describe('generateCommand against a live dev loop (#2084)', () => {
    let originalCwd: string

    const writeControlFile = (pid: number): void => {
      fs.mkdirSync(path.join(tempDir, '.opensaas'), { recursive: true })
      fs.writeFileSync(
        path.join(tempDir, '.opensaas', 'dev-loop.json'),
        JSON.stringify({ pid, port: 1, token: 'secret' }),
      )
    }

    const reachesCheckConfig = {
      checkConfig: () => {
        throw new Error('past the guard')
      },
    }

    beforeEach(() => {
      originalCwd = process.cwd()
      fs.writeFileSync(
        path.join(tempDir, 'opensaas.config.ts'),
        "export default { db: { provider: 'postgresql' }, lists: {} }\n",
      )
      process.chdir(tempDir)
    })

    afterEach(() => {
      process.chdir(originalCwd)
    })

    it('refuses and writes nothing while the loop’s pid is alive', async () => {
      writeControlFile(process.pid)

      await expect(generateCommand(reachesCheckConfig)).rejects.toThrow(
        '`opensaas dev` is running for this project',
      )
      expect(fs.existsSync(path.join(tempDir, 'prisma'))).toBe(false)
      expect(fs.existsSync(path.join(tempDir, 'migrations'))).toBe(false)
    })

    it('proceeds when the control file is stale', async () => {
      const exited = spawnSync(process.execPath, ['-e', '0'])
      writeControlFile(exited.pid)

      await expect(generateCommand(reachesCheckConfig)).rejects.toThrow('past the guard')
    })

    it('proceeds for the loop’s own staged generation', async () => {
      writeControlFile(process.pid)

      await expect(
        generateCommand({ ...reachesCheckConfig, stagingDir: path.join(tempDir, 'staged') }),
      ).rejects.toThrow('past the guard')
    })
  })

  describe('generateCommand .env loading (#1403)', () => {
    let originalCwd: string
    let originalValue: string | undefined

    beforeEach(() => {
      originalCwd = process.cwd()
      originalValue = process.env.GENERATE_ENV_LOADING_TEST
      delete process.env.GENERATE_ENV_LOADING_TEST
    })

    afterEach(() => {
      process.chdir(originalCwd)
      if (originalValue === undefined) delete process.env.GENERATE_ENV_LOADING_TEST
      else process.env.GENERATE_ENV_LOADING_TEST = originalValue
    })

    it('loads the project .env before reading the config, the same as `dev`', async () => {
      process.chdir(tempDir)
      fs.writeFileSync(path.join(tempDir, '.env'), 'GENERATE_ENV_LOADING_TEST=from-dotenv\n')
      fs.writeFileSync(
        path.join(tempDir, 'opensaas.config.ts'),
        "export default { db: { provider: 'postgresql' }, " +
          "lists: { Bad: { fields: { broken: { type: 'broken' } } } } }\n",
      )

      await expect(generateCommand()).rejects.toBeInstanceOf(GenerationFailedError)

      expect(process.env.GENERATE_ENV_LOADING_TEST).toBe('from-dotenv')
    })
  })
})
