import { z } from 'zod'
import { name, str } from './schema'

export const entry = z.strictObject({
  key: z.string().regex(/^[a-zA-Z0-9]{1,40}$/),
  input: z.string().max(3).optional(),
  note: str.optional(),
  autoRoot: z.literal(true).optional(),
  method: z.enum(['die', 'manual', 'choice', 'write']),
  value: str,
  at: z.iso.datetime(),
})
export const draftSchema = z.strictObject({
  id: z.uuid(),
  step: name,
  finished: z.boolean(),
  log: z.array(entry).max(30000),
})
