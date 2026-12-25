import { soldierSchema } from '../src/schema.ts'
import { z } from 'zod'
import { writeFile } from 'node:fs/promises'
await writeFile(
  'soldier.schema.json',
  JSON.stringify(z.toJSONSchema(soldierSchema, { target: 'draft-2020-12', reused: 'ref' }), null, 2) +
    '\n',
)
