import * as fs from 'fs'
import { z } from 'zod'

const contractSchema = z.object({
  domain: z.object({
    namespaces: z.record(
      z.string(),
      z.object({
        models: z.record(
          z.string(),
          z.object({
            fields: z.record(z.string(), z.object({ type: z.unknown() })),
          }),
        ),
      }),
    ),
  }),
})

type FieldTypes = ReadonlyMap<string, string>

function fieldsByModel(contractJson: string): Map<string, FieldTypes> {
  const models = new Map<string, FieldTypes>()
  let parsed: unknown
  try {
    parsed = JSON.parse(fs.readFileSync(contractJson, 'utf-8'))
  } catch {
    return models
  }
  const contract = contractSchema.safeParse(parsed)
  if (!contract.success) return models
  for (const [namespace, { models: declared }] of Object.entries(contract.data.domain.namespaces)) {
    for (const [model, { fields }] of Object.entries(declared)) {
      const types = new Map(
        Object.entries(fields).map(([name, { type }]) => [name, JSON.stringify(type)]),
      )
      models.set(model, types)
      models.set(`${namespace}.${model}`, types)
    }
  }
  return models
}

/**
 * The renames a plan's data loss could be instead: each dropped field paired
 * with every field of the same type the staged contract adds to the same list,
 * as `List.old:List.new`, the spelling Prisma's `--rename` takes.
 */
export function renameCandidates(
  promotedContract: string,
  stagedContract: string,
  dataLoss: readonly string[],
): string[] {
  const before = fieldsByModel(promotedContract)
  const after = fieldsByModel(stagedContract)
  return dataLoss.flatMap((subject) => {
    const separator = subject.lastIndexOf('.')
    const model = subject.slice(0, separator)
    const old = subject.slice(separator + 1)
    const oldFields = before.get(model)
    const newFields = after.get(model)
    const type = oldFields?.get(old)
    if (oldFields === undefined || newFields === undefined || type === undefined) return []
    if (newFields.has(old)) return []
    return [...newFields]
      .filter(([name, newType]) => !oldFields.has(name) && newType === type)
      .map(([name]) => `${subject}:${model}.${name}`)
  })
}
