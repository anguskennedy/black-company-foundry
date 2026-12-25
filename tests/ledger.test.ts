import { expect, it } from 'vitest'
import { backup, library, serializeLibrary, shared, type Library } from '../src/files'
import { applyFile, enlist, lowest, rotate, updateDraft } from '../src/ledger'
import { derive, record, toggleTraining } from '../src/rules/engine'
import { example } from './fixtures'

const empty: Library = { drafts: [], roster: [] }
const reload = (data: Library) => library.parse(JSON.parse(serializeLibrary(data)))

it('keeps one local record, updating active skills, reserves and exports by ID', () => {
  const d = example()
  const second = example(true, { nickname: 'Stitch' })
  let data = enlist(enlist(empty, d), second, false)
  expect(JSON.parse(serializeLibrary(data)).roster).toEqual([
    { active: true, localId: d.id },
    { active: false, localId: second.id },
  ])
  const edited = record(record(d, 'nickname', 'Needle', 'write'), 'skill2', 'Lore')
  data = reload(updateDraft(data, edited))
  expect(data.roster.map((r) => r.soldier.nickname)).toEqual(['Needle', 'Stitch'])
  expect(lowest(data.roster).find((row) => row.skill === 'lore')?.rating).toBe(40)
  data = rotate(data, d.id, second.id)
  data = reload(updateDraft(data, record(edited, 'weapon', 'Mace')))
  expect(data.roster.map((r) => r.active)).toEqual([false, true])
  expect(data.roster[0].soldier.weapons.map((w) => w.name)).toContain('Mace')
  expect(data.roster[1].soldier.weapons.map((w) => w.name)).toContain('Sword')
  expect(JSON.stringify(data.roster)).not.toMatch(/Kenna|Private-only|privateNotes|Klervi/)
})

it('keeps a safe last sheet across unfinished or private edits, then resumes automatically', () => {
  const d = example()
  const first = enlist(empty, d, false)
  const partial = toggleTraining(d, derive(d), 'melee')
  const data = reload(updateDraft(first, partial))
  expect(data.roster[0].source).toBe('pending')
  expect(data.roster[0].soldier).toEqual(first.roster[0].soldier)
  const blocked = record(d, 'publicNotes', 'Kenna', 'write')
  const pending = reload(updateDraft(data, blocked))
  expect(pending.roster[0].source).toBe('pending')
  expect(JSON.stringify(pending.roster)).not.toContain('Kenna')
  const fixed = record(blocked, 'publicNotes', 'On sentry duty', 'write')
  const ready = reload(updateDraft(pending, fixed))
  expect(ready.roster[0]).toMatchObject({
    source: 'local',
    active: false,
    soldier: { publicNotes: 'On sentry duty' },
  })
  expect(JSON.parse(serializeLibrary(ready)).roster[0]).toEqual({ active: false, localId: d.id })
})

it('reconciles legacy squad entries on load and keeps a removed member out on further edits', () => {
  const old = example()
  const d = record(old, 'nickname', 'Needle', 'write')
  const data = library.parse({
    drafts: [d],
    roster: [
      { active: false, soldier: shared(old) },
      { active: true, soldier: shared(example(true)) },
    ],
  })
  expect(data.roster[0]).toMatchObject({
    active: false,
    source: 'local',
    soldier: { nickname: 'Needle' },
  })
  const removed = { ...data, roster: data.roster.slice(1) }
  const later = reload(updateDraft(removed, record(d, 'nickname', 'Pin', 'write')))
  expect(later.drafts[0].id).toBe(d.id)
  expect(later.roster).toHaveLength(1)
  expect(later.roster[0]).toMatchObject({ source: 'imported', soldier: { nickname: 'Flint' } })
})

it('restores a local backup in place while imported soldiers and Keep both stay independent', () => {
  const d = example()
  const first = applyFile(enlist(empty, d, false), shared(example(true)))!
  const duplicate = applyFile(first, shared(d), 'copy')!
  const changed = record(d, 'nickname', 'Needle', 'write')
  const restored = reload(applyFile(duplicate, backup(changed), 'replace')!)
  expect(restored.roster.map((r) => r.soldier.nickname)).toEqual(['Needle', 'Flint', 'Stitch'])
  expect(restored.roster[0].active).toBe(false)
  expect(restored.roster[2].soldier.soldierId).not.toBe(d.id)
  expect(restored.roster[1].soldier).toEqual(first.roster[1].soldier)
  const revised = shared(example(true, { nickname: 'Cinder' }))
  const updated = reload(applyFile(restored, revised, 'replace')!)
  expect(updated.roster[1].soldier).toEqual(revised)
  expect(updated.drafts).toEqual([changed])
})

it('honours a replacement until the next local edit of the same identity', () => {
  const d = example()
  const first = enlist(empty, d, false)
  const incoming = shared(example(false, { nickname: 'Gate' }))
  expect(applyFile(first, incoming)).toBeNull()
  const replaced = reload(applyFile(first, incoming, 'replace')!)
  expect(replaced.roster[0].soldier).toEqual(incoming)
  const moved = updateDraft(replaced, { ...replaced.drafts[0], step: 'nickname' })
  expect(moved.roster[0].soldier).toEqual(incoming)
  const updated = reload(updateDraft(moved, record(d, 'nickname', 'Pin', 'write')))
  expect(updated.roster).toHaveLength(1)
  expect(updated.roster[0]).toMatchObject({
    source: 'local',
    active: false,
    soldier: { nickname: 'Pin' },
  })
})
