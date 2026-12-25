import { z } from 'zod'
import { name, str, version } from './schema'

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
export const backupSchema = z.strictObject({
  ...version,
  format: z.literal('black-company.backup'),
  purpose: z.literal('private'),
  draft: draftSchema,
  privateIdentity: z.strictObject({ given: str, region: str, style: str }),
  privateNotes: str,
  decisions: z.array(z.strictObject({ key: name, result: str })).max(100),
})
