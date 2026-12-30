import { describe, expect, it, vi } from 'vitest'
import { checkRecruit, recruitKey } from '../foundry/recruit'
import { newSoldier, readSoldier } from '../foundry/play'
import { shared } from '../src/files'
import { DraftProgress } from '../foundry/draft-progress'
import { createDraft, derive, record } from '../src/rules/engine'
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

describe('Foundry draft saves', () => {
  function setup() {
    let remote = ''
    const host = {
      key: recruitKey('camp', 'sparrow', 'first'),
      readProgress: () => remote,
      saveProgress: vi.fn(async (expected: string, next: string) => {
        expect(remote).toBe(expected)
        remote = next
      }),
      previous: '',
      reserve: false,
      handover: false,
      sheetStatus: () => 'ready' as const,
      watchConnection: () => () => {},
      close: () => {},
      join: async () => {},
    }
    function device() {
      const data = new Map<string, string>()
      const storage = {
        getItem: (k: string) => data.get(k) ?? null,
        setItem: (k: string, v: string) => data.set(k, v),
      }
      return { open: () => new DraftProgress(host, storage), data }
    }
    return { host, device }
  }
  it.each([false, true])(
    'migrates old drafts and joins from another browser, caster %s',
    async (caster) => {
      const { device, host } = setup()
      const original = device(),
        other = device()
      const draft = { ...example(caster), finished: false }
      const name = derive(draft).given
      original.data.set(host.key, JSON.stringify(draft))
      const source = original.open()
      await source.flush()
      const resumed = other.open()
      const d = resumed.initial
      expect(d).toEqual(draft)
      expect(derive(d).complete).toBe(true)
      expect(JSON.stringify(shared(d))).not.toMatch(/Private-only|Kenna|privateNotes/)
      resumed.edit(record(d, 'nickname', 'Raven', 'write'))
      await resumed.flush()
      const back = original.open()
      expect(derive(back.initial)).toMatchObject({
        given: name,
        privateNotes: 'Private-only reminder',
        data: { nickname: 'Raven' },
      })
    },
  )
  it('recognises the same draft with a different JSON property order', async () => {
    const { device, host } = setup()
    const browser = device()
    const draft = { ...example(), finished: false }
    browser.data.set(host.key, JSON.stringify(draft))
    await host.saveProgress('', JSON.stringify(draft))
    const resumed = browser.open()
    expect(resumed.alternative).toBeUndefined()
    expect(resumed.initial).toEqual(draft)
  })
  it('keeps both unsent versions until a player chooses one', async () => {
    const { device, host } = setup()
    const first = device(),
      other = device()
    const a = first.open()
    a.edit(record(a.initial, 'background', '25', 'die'))
    await a.flush()
    const b = other.open()
    a.edit({ ...a.initial, step: 'veteran' })
    b.edit(record(b.initial, 'nickname', 'Fly', 'write'))
    await b.flush()
    const conflict = first.open()
    expect(conflict.alternative).toEqual(b.initial)
    await expect(conflict.flush()).rejects.toThrow(/elsewhere/)
    expect(host.readProgress()).toContain('Fly')
    conflict.choose(conflict.alternative!)
    await conflict.flush()
    expect(first.open().initial).toEqual(b.initial)
  })
  it('does not complete a partially chosen identity on a fresh device', async () => {
    const { device } = setup()
    const a = device().open()
    const draft = example()
    a.edit({
      ...draft,
      finished: false,
      step: 'given',
      log: draft.log.filter((e) => e.key !== 'given'),
    })
    await a.flush()
    const d = device().open().initial
    expect(d.step).toBe('given')
    expect(derive(d).style).toBe('Female')
    expect(() => shared(d)).toThrow(/unfinished/)
  })
  it('keeps unsent choices across reloads and retries a failed save', async () => {
    const { host, device } = setup()
    const computer = device()
    const a = computer.open()
    await a.flush()
    expect(host.saveProgress).not.toHaveBeenCalled()
    a.edit(record(a.initial, 'background', '25', 'die'))
    host.saveProgress.mockRejectedValueOnce(Error('Disconnected'))
    await expect(a.flush()).rejects.toThrow('Disconnected')
    expect(host.readProgress()).toBe('')
    await computer.open().flush()
    expect(derive(device().open().initial).data.background).toBe('Farmer')
  })
  it('saves the latest edit after a slow write and refuses a stale window', async () => {
    const { device, host } = setup()
    const a = device().open(),
      stale = device().open()
    const d = record(a.initial, 'background', '25', 'die')
    a.edit(d)
    const pending = a.flush()
    a.edit({ ...d, step: 'veteran' })
    await Promise.all([pending, a.flush()])
    expect(host.saveProgress).toHaveBeenCalledTimes(2)
    expect(device().open().initial.step).toBe('veteran')
    const old = host.readProgress()
    expect(() => stale.edit(record(stale.initial, 'background', '99', 'die'))).toThrow(/elsewhere/)
    expect(host.readProgress()).toBe(old)
  })
})
