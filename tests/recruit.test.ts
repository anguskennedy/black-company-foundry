import { describe, expect, it, vi } from 'vitest'
import { checkRecruit, recruitKey } from '../foundry/recruit'
import { newSoldier, readSoldier } from '../foundry/play'
import { shared } from '../src/files'
import { createDraft } from '../src/rules/engine'
import { example } from './fixtures'

describe('Foundry enlistment', () => {
  it('isolates drafts by world, account and issued recruit', () => {
    const keys = [
      recruitKey('camp', 'rook', 'one'),
      recruitKey('camp', 'rook', 'two'),
      recruitKey('camp', 'ash', 'one'),
      recruitKey('fort', 'rook', 'one'),
    ]
    expect(new Set(keys).size).toBe(4)
  })
  it('checks access, the old assignment and completion at the point of joining', () => {
    const grant = { user: 'rook', paused: false, previous: 'old' }
    const check = (u = 'rook', owner = true, joined = false, assigned = 'old', paused = false) =>
      checkRecruit({ ...grant, paused }, u, owner, joined, assigned, 'new')
    expect(() => check()).not.toThrow()
    expect(() => check('ash')).toThrow(/closed/)
    expect(() => check('rook', false)).toThrow(/closed/)
    expect(() => check('rook', true, false, 'old', true)).toThrow(/closed/)
    expect(() => check('rook', true, true)).toThrow(/already/)
    expect(() => check('rook', true, false, 'other')).toThrow(/assigned/)
    expect(() => checkRecruit(undefined, 'rook', true, false, '', 'new')).toThrow(/closed/)
  })
  it.each([false, true])('initialises a complete public soldier, caster %s', (caster) => {
    const d = example(caster)
    const s = shared(d)
    const live = newSoldier(readSoldier(JSON.stringify(s)))
    expect(live.enlistment).toEqual(s)
    expect(live.skills).toEqual(s.skills)
    expect(live.worn).toBe(!caster)
    expect(live.enlistment.spells).toHaveLength(caster ? 10 : 0)
    expect(JSON.stringify(live)).not.toMatch(
      /Kenna|privateNotes|Private-only reminder|privateIdentity/,
    )
    expect(() => readSoldier(JSON.stringify({ ...s, privateNotes: 'secret' }))).toThrow()
  })
  it('can start a draft when joining Foundry on a local HTTP network', () => {
    const original = globalThis.crypto
    vi.stubGlobal('crypto', { getRandomValues: original.getRandomValues.bind(original) })
    try {
      const id = createDraft().id
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
      expect(createDraft().id).not.toBe(id)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
