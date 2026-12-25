import { library, localMember, parseFile, type FileData, type Library } from './files'
import { derive, generate, type Draft } from './rules/engine'
import { skills } from './rules/tables'
import type { Soldier } from './schema'
export const storageKey = 'annals.library.v1'
export function hasProgress(draft: Draft) {
  return draft.finished || draft.log.length > 0
}
// A first roll is fixed and recoverable, even before the player presses Continue.
export function backgroundOnly(draft: Draft) {
  return (
    !draft.finished &&
    draft.step === 'background' &&
    draft.log.length > 0 &&
    draft.log.every((event) => event.key === 'background')
  )
}
export function initial() {
  const empty: Library = { drafts: [], roster: [] }
  try {
    const raw = localStorage.getItem(storageKey)
    const data = raw ? library.parse(JSON.parse(raw)) : empty
    // Older versions saved a blank draft as soon as enlistment opened.
    // Keep the original raw value for the next cross-tab conflict check.
    data.drafts = data.drafts.filter(hasProgress)
    return { raw, data, blocked: false }
  } catch {
    return { raw: null, data: empty, blocked: true }
  }
}
export function updateDraft(data: Library, draft: Draft): Library {
  if (!hasProgress(draft)) return data
  const before = data.drafts.find((d) => d.id === draft.id)
  const drafts = [draft, ...data.drafts.filter((d) => d.id !== draft.id)]
  // Moving between decisions does not change the public record.
  if (before?.log === draft.log) return { drafts, roster: data.roster }
  // A local edit or restored backup with the same ID takes precedence over
  // an earlier shared import. Keep both assigns an independent ID.
  const roster = data.roster.map((entry) =>
    entry.soldier.soldierId === draft.id ? localMember(draft, entry.active, entry.soldier) : entry,
  )
  return { drafts, roster }
}
export function enlist(data: Library, draft: Draft, active = true): Library {
  const next = updateDraft(data, draft)
  if (next.roster.some((r) => r.soldier.soldierId === draft.id)) return next
  return { ...next, roster: [...next.roster, localMember(draft, active)] }
}
function importMember(data: Library, soldier: Soldier): Library {
  const existing = data.roster.find((r) => r.soldier.soldierId === soldier.soldierId)
  const entry = { active: existing?.active ?? true, soldier, source: 'imported' as const }
  const roster = existing
    ? data.roster.map((r) => (r === existing ? entry : r))
    : [...data.roster, entry]
  return { ...data, roster }
}
export function rotate(data: Library, id: string, replacement?: string) {
  return {
    ...data,
    roster: data.roster.map((r) =>
      [id, replacement].includes(r.soldier.soldierId) ? { ...r, active: !r.active } : r,
    ),
  }
}
export function lowest(roster: Library['roster']) {
  const active = roster.filter((r) => r.active)
  return skills.map((skill) => {
    const rating = Math.min(...active.map((r) => r.soldier.skills[skill].rating))
    return {
      skill,
      rating,
      tied: active.filter((r) => r.soldier.skills[skill].rating === rating).map((r) => r.soldier),
    }
  })
}
export async function readFiles(files: File[]) {
  return Promise.all(
    files.map(async (file) => {
      if (file.size > 10 * 1024 * 1024)
        throw Error('That file exceeds 10 MB. Choose an Annals JSON file.')
      try {
        const record = parseFile(await file.text())
        if (record.purpose === 'private' && !hasProgress(record.draft))
          throw Error('This backup has no rolls or choices to restore.')
        return record
      } catch (e) {
        throw Error(file.name + ' — ' + (e as Error).message)
      }
    }),
  )
}
export const fileLabel = (f: FileData) =>
  f.purpose === 'share' ? f.nickname : derive(f.draft).data.nickname || 'New recruit'
export function applyFile(data: Library, f: FileData, action?: 'replace' | 'copy') {
  const match =
    f.purpose === 'share'
      ? data.roster.some((r) => r.soldier.soldierId === f.soldierId)
      : data.drafts.some((d) => d.id === f.soldierId)
  if (match && !action) return null
  const id = match && action === 'copy' ? crypto.randomUUID() : f.soldierId
  return f.purpose === 'share'
    ? importMember(data, { ...f, soldierId: id })
    : updateDraft(data, { ...f.draft, id })
}
// Distinct identities for a group of new recruits, even when their names coincide.
export const reinforcements = (count: number) => Array.from({ length: count }, () => generate())
