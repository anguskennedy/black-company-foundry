import { z } from 'zod'
import { soldierSchema, name, str, version as schemaVersion, type Soldier } from './schema'
import { derive, type Draft } from './rules/engine'
import { draftSchema } from './draft-schema'
import { skills, version, nameColumn, type Skill } from './rules/tables'
import { check, updateRuleText, validate } from './validate-soldier'
import { envelope, shared, validateDraft } from './enlistment'
export { validate, shared, validateDraft }

const backupSchema = z.strictObject({
  ...schemaVersion,
  format: z.literal('black-company.backup'),
  purpose: z.literal('private'),
  draft: draftSchema,
  privateIdentity: z.strictObject({ given: str, region: str, style: str }),
  privateNotes: str,
  decisions: z.array(z.strictObject({ key: name, result: str })).max(100),
})

export function backup(draft: Draft) {
  const r = derive(draft)
  return backupSchema.parse({
    ...envelope(draft),
    format: 'black-company.backup',
    purpose: 'private',
    draft,
    privateIdentity: { given: r.given, region: r.region, style: r.style },
    privateNotes: r.privateNotes,
    decisions: r.questions.map((q) => ({ key: q.key, result: q.result?.label || '' })),
  })
}
export function ratingMap(s: Soldier) {
  return Object.fromEntries(skills.map((k) => [k, s.skills[k].rating])) as Record<Skill, number>
}

export type FileData = Soldier | ReturnType<typeof backup>
export function parseFile(raw: string): FileData {
  let v
  try {
    v = JSON.parse(raw)
  } catch {
    throw Error('Cannot read JSON. Select an original soldier or backup file.')
  }
  if (
    !v ||
    typeof v !== 'object' ||
    !['black-company.soldier', 'black-company.backup'].includes(v.format)
  )
    throw Error('This is not an Annals soldier or backup.')
  if (v.schemaVersion !== 1 || v.rulesVersion !== version)
    throw Error('Unsupported file version. Use schema 1 and playtest 3.1 (20261109).')
  try {
    if (v.format === 'black-company.soldier') return validate(soldierSchema.parse(v))
    const b = backupSchema.parse(v)
    b.privateIdentity.style = nameColumn(b.privateIdentity.style)
    for (const decision of b.decisions) {
      if (decision.key === 'style') decision.result = nameColumn(decision.result)
    }
    const expected = backup(b.draft)
    validateDraft(b.draft)
    check(
      b.soldierId === b.draft.id &&
        JSON.stringify(b.privateIdentity) === JSON.stringify(expected.privateIdentity) &&
        b.privateNotes === expected.privateNotes &&
        JSON.stringify(b.decisions) === JSON.stringify(expected.decisions),
      'Backup decisions do not match its history.',
    )
    return b
  } catch (e) {
    if (e instanceof z.ZodError)
      throw Error('Incomplete or corrupt file. Check ' + (e.issues[0].path.join('.') || 'format') + '.')
    throw e
  }
}
// The UI always receives a validated public sheet. In storage, a local member
// normally needs only an ID and its place in the squad.
type SquadEntry = {
  active: boolean
  soldier: Soldier
  source: 'local' | 'pending' | 'imported'
}
export function localMember(draft: Draft, active: boolean, previous?: Soldier): SquadEntry {
  try {
    return { active, soldier: shared(draft), source: 'local' }
  } catch (error) {
    // An edit can temporarily invalidate dependent choices or fail the
    // true-name guard. Never publish a partial draft to get around either.
    if (!previous || previous.soldierId !== draft.id) throw error
    return { active, soldier: previous, source: 'pending' }
  }
}
const storedMember = z.union([
  z.strictObject({ active: z.boolean(), localId: z.uuid() }),
  z.strictObject({
    active: z.boolean(),
    soldier: soldierSchema.transform(updateRuleText),
    imported: z.literal(true).optional(),
  }),
])
export const library = z
  .strictObject({
    drafts: z.array(draftSchema),
    roster: z.array(storedMember),
  })
  .transform(({ drafts, roster }) => {
    const byId = new Map(drafts.map((d) => [d.id, d]))
    const members = roster.map((entry): SquadEntry => {
      if ('localId' in entry) {
        const draft = byId.get(entry.localId)
        if (!draft) throw Error('Missing local soldier for squad entry.')
        return localMember(draft, entry.active)
      }
      // Earlier versions saved separate sheets with no origin marker.
      const draft = byId.get(entry.soldier.soldierId)
      if (draft && !entry.imported) return localMember(draft, entry.active, entry.soldier)
      return { active: entry.active, soldier: entry.soldier, source: 'imported' }
    })
    return { drafts, roster: members }
  })
export type Library = z.infer<typeof library>
export function serializeLibrary(data: Library) {
  const roster = data.roster.map(({ active, soldier, source }) =>
    source === 'local'
      ? { active, localId: soldier.soldierId }
      : { active, soldier, imported: source === 'imported' ? true : undefined },
  )
  return JSON.stringify({ drafts: data.drafts, roster })
}
export function download(blob: Blob, file: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = file
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 60000)
}
export const jsonFile = (v: FileData) =>
  download(
    new Blob([JSON.stringify(v, null, 2)], { type: 'application/json' }),
    v.purpose + '-' + v.soldierId + '.json',
  )
