import * as z from 'zod'

export function outputJsonSchema(schema: z.ZodType): z.core.JSONSchema.BaseSchema {
  const { $schema: _schema, ...json } = z.toJSONSchema(schema, {
    io: 'output',
    override: ({ zodSchema, jsonSchema }) => {
      const { def } = zodSchema._zod
      if (def.type === 'object' && def.catchall === undefined) {
        delete jsonSchema.additionalProperties
      }
    },
  })
  return json
}
