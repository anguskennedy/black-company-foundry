import { expect, it } from 'vitest'
import {
  tables,
  resolve,
  physical,
  regions,
  styles,
  nameRows,
  skills,
  table,
} from '../src/rules/tables'
import {
  derive,
  record,
  generate,
  createDraft,
  roll,
  toggleTraining,
  toggleSpell,
  toggleRootLink,
  type Draft,
} from '../src/rules/engine'
import { spellIssue, spells, spellFamilies, energies } from '../src/rules/spells'
import { backup, shared, parseFile, validate, library } from '../src/files'
import { example, fixture, spellbook } from './fixtures'
import { backgroundOnly, hasProgress, updateDraft } from '../src/ledger'
import { soldierSchema } from '../src/schema'
import { z } from 'zod'
import schema from '../soldier.schema.json'
it('walks every die face of every table and all 16 naming columns', () => {
  for (const t of [
    ...Object.values(tables),
    ...regions.flatMap((r) => styles.map((s) => table(27, 20, nameRows(r, s)))),
  ]) {
    let low = 1
    for (const row of t.rows) {
      expect(row.end).toBeGreaterThanOrEqual(low)
      expect(row.label).toBeTruthy()
      for (let i = low; i <= row.end; i++) expect(resolve(t, i)).toBe(row)
      low = row.end + 1
    }
    expect(low).toBe(t.sides + 1)
    for (const bad of [-1, 0, 1.2, NaN, t.sides + 1]) expect(() => resolve(t, bad)).toThrow()
  }
  expect(resolve(tables.feat, 68).label).toBe('Resilient')
  expect(resolve(tables.feat, 69).label).toBe('Riposte')
  for (const n of [8, 22, 45]) expect(resolve(tables.flaw, n).skip).toBeTruthy()
  expect(tables.flaw.rows.filter((r) => r.skip)).toHaveLength(3)
  expect(physical('00', 100)).toBe(100)
  expect(physical('01', 10)).toBe(1)
  for (const bad of ['', '11', '1.1', '0', '00', '1e1', '-1', ' 3', '0001'])
    expect(() => physical(bad, 10)).toThrow()
})
it('distinguishes a background choice from a soldier revisiting the first question', () => {
  const blank = createDraft()
  expect(hasProgress(blank)).toBe(false)
  expect(updateDraft({ drafts: [], roster: [] }, blank).drafts).toEqual([])
  const choice = record(blank, 'background', 'Soldier')
  expect(hasProgress(choice)).toBe(true)
  expect(backgroundOnly(choice)).toBe(true)
  expect(backgroundOnly(record(choice, 'background', 'Guard'))).toBe(true)
  expect(backgroundOnly({ ...choice, step: 'highlight' })).toBe(false)
  expect(backgroundOnly(record(choice, 'highlight', '6', 'die'))).toBe(false)
  expect(backgroundOnly(record(choice, 'privateNotes', 'Remember the pass', 'write'))).toBe(false)
  expect(backgroundOnly({ ...example(), step: 'background' })).toBe(false)
})
it('checks Stitch from the actual decisions', () => {
  const d = example(),
    r = derive(d)
  expect(r.ratings).toEqual(fixture)
  expect(r.given).toBe('Kenna')
  expect(r.data).toMatchObject({
    nickname: 'Stitch',
    luck: 50,
    background: 'Farmer',
    service: 12,
    site: 'Kale',
    age: 36,
    languages: ['Berylic'],
    assignment: 'Skirmishers',
    motivation: 'Fled punishment for smuggling',
    coins: { cp: 42 },
    weightLb: 91.625,
    highlight: { story: 'Your superior got your best friend killed and still leads your platoon.' },
  })
  expect(r.data.feats.map((x) => x.name)).toEqual(['Surgeon'])
  expect(r.data.flaws.map((x) => x.name)).toEqual(['Curious'])
  expect(r.data.spells).toHaveLength(0)
  const s = shared(d),
    raw = JSON.stringify(s)
  expect(raw).not.toMatch(/Kenna|private|region|given|log"|feminine/i)
  expect(parseFile(raw)).toEqual(s)
  expect(parseFile(JSON.stringify(backup(d)))).toEqual(backupWithTime(d))
  function backupWithTime(d: Draft) {
    return { ...backup(d), exportedAt: expect.any(String) }
  }
  expect(z.toJSONSchema(soldierSchema, { target: 'draft-2020-12', reused: 'ref' })).toEqual(schema)
})
it('restores a partly edited set of skill increases without losing the other picks', () => {
  const draft = example()
  const edited = toggleTraining(draft, derive(draft), 'guile')
  const restored = parseFile(JSON.stringify(backup(edited)))
  if (restored.format !== 'black-company.backup') throw Error('Expected a private backup')
  const current = derive(restored.draft)
  expect(current.training).toEqual(['melee', 'stealth'])
  expect(current.pending.map((q) => q.key)).toEqual(['skill2'])
  expect(toggleTraining(restored.draft, current, 'insight')).toBe(restored.draft)
  const updated = toggleTraining(restored.draft, current, 'lore')
  const reading = derive(updated)
  expect(reading.complete).toBe(true)
  expect(reading.ratings).toEqual({ ...fixture, guile: 30, lore: 40 })
  expect(toggleTraining(updated, reading, 'craft')).toBe(updated)
})
it('applies only current bonuses and preserves other rolls', () => {
  const d = example()
  const x = record(d, 'assignment', '1', 'manual')
  const r = derive(x)
  expect(r.pending.map((q) => q.key)).toEqual(['skill1'])
  expect(r.ratings.melee).toBe(70)
  expect(r.data.coins.cp).toBe(42)
  expect(derive(record(x, 'assignment', '8', 'manual')).ratings).toEqual(fixture)
  expect(derive(record(d, 'feat', '1', 'manual')).pending[0].key).toBe('special')
  expect(
    derive(record(d, 'background', '1', 'manual')).questions.some((q) => q.key === 'veteran'),
  ).toBe(false)
  expect(derive(record(d, 'background', '77', 'manual')).suggestion).toBe('Sorcerer')
  expect(derive(record(d, 'highlight', '18', 'manual')).pending.some((q) => q.key === 'cost')).toBe(
    false,
  )
  const hero = derive(example(false, { highlight: 19, hero: 5, duty: 10 }))
  expect(hero.data.highlight.outcomes).toEqual(['Drew a special assignment', 'Assassination'])
  expect(hero.ratings.power).toBe(70)
  expect(hero.ratings.command).toBe(50)
  expect(derive(example(true, { highlight: 19, hero: 10 })).ratings.power).toBe(80)
  for (const [highlight, key] of [
    [5, 'duty'],
    [15, 'cost'],
    [16, 'rival'],
    [17, 'crime'],
    [19, 'hero'],
  ] as const)
    expect(
      derive(record(createDraft(), 'highlight', String(highlight), 'manual')).questions.map(
        (q) => q.key,
      ),
    ).toContain(key)
})
it('keeps GM permissions and incompatible equipment explicit', () => {
  const d = example()
  const feat = derive(createDraft()).questions.find((q) => q.key === 'feat')!
  expect(
    derive(roll(createDraft(), feat, () => 76)).pending.find((q) => q.key === 'feat')?.reason,
  ).toContain('GM')
  expect(derive(record(d, 'feat', '76', 'manual')).pending[0].key).toBe('featSpecialistGM')
  expect(derive(record(d, 'feat', 'Sorcerer')).pending[0].reason).toContain('Requires')
  expect(derive(record(d, 'feat', 'Initiate')).pending[0].key).toBe('featInitiateGM')
  const init = example(false, {
    feat: 'Initiate',
    featInitiateGM: 'GM permission granted',
    special: 'Shield',
    shield: 'Ready it',
  })
  expect(shared(init).spells).toHaveLength(2)
  expect(derive(init).warning).toContain('gestures')
  const one = derive(record(init, 'flaw', '83', 'manual'))
  expect(one.pending[0].reason).toContain('One Arm')
  expect(
    one.questions
      .find((q) => q.key === 'special')
      ?.options.filter((o) => o.disabled)
      .map((o) => o.label),
  ).toContain('Pike')
  const gap = record(d, 'flaw', '22', 'manual')
  expect(derive(gap).pending[0].reason).toContain('skips')
  expect(derive(record(gap, 'flaw', '18', 'manual')).complete).toBe(true)
})
it('groups all learnable variants under the ten printed roots', () => {
  expect(spellFamilies.map(({ root }) => root.name)).toEqual([
    'Charm',
    'Conjuring',
    'Blast',
    'Elements',
    'Force',
    'Necromancy',
    'Resistance',
    'Sense',
    'Shaping',
    'Vitality',
  ])
  const choices = spellFamilies.flatMap(({ root, branches }) => [root, ...branches])
  expect(choices.flatMap((choice) => choice.variants)).toEqual(spells)
  expect(choices.filter((choice) => choice.variants.length > 1).map((c) => c.name)).toEqual([
    'Blast',
    'Dampening',
  ])
  const { root, branches } = spellFamilies[2]
  expect(root.variants.map((s) => s.energy)).toEqual(energies)
  expect(branches[0].variants.map((s) => s.root)).toEqual(root.variants.map((s) => s.name))
})
it('handles double Sorcerer and dependent choices', () => {
  const d = example(true)
  const s = shared(d)
  expect(s.spells.map((x) => x.name)).toEqual(spellbook)
  expect(s.weapons.at(-1)?.ammunition?.quantity).toBe(20)
  expect(spells.filter((x) => !x.root && (!x.energy || x.energy === 'Fire'))).toHaveLength(10)
  for (const x of spells.filter((s) => s.root)) {
    expect(spellIssue(x, [])).toBeTruthy()
    expect(spellIssue(x, [spells.find((o) => o.name === x.root)!])).toBeFalsy()
  }
  expect(derive(record(d, 'spell1', 'Blast (Cold)')).pending[0].reason).toContain('Blast (Fire)')
  const edit = derive(record(d, 'extra', 'No, one is enough'))
  expect(edit.data.feats).toHaveLength(1)
  expect(edit.data.spells).toHaveLength(5)
  const expert = example(true, { bonusfeat: 'Spell Expert', expert: 'Animal Charm' })
  const editExpert = record(expert, 'spell4', 'Compulsion')
  expect(derive(editExpert).pending[0].key).toBe('expert')
  expect(parseFile(JSON.stringify(backup(editExpert))).purpose).toBe('private')
  expect(derive(record(d, 'background', '25', 'manual')).data.spells).toHaveLength(0)
})
it('groups spell edits while preserving valid picks, matching energies and old slot positions', () => {
  const original = example(true)
  const first = derive(original)
  const remove = toggleSpell(original, first, first.data.spells[0])
  const partial = parseFile(JSON.stringify(backup({ ...remove, step: 'spell7' })))
  if (partial.purpose !== 'private') throw Error('Expected backup')
  const d = partial.draft
  expect(derive(d).data.spells.map((s) => s.name)).toEqual(spellbook.slice(2))
  expect(derive(d).pending.map((q) => q.key)).toEqual(['spell9', 'spell10'])
  const paired = toggleSpell(d, derive(d), first.data.spells[1])
  const withRoot = toggleSpell(d, derive(d), first.data.spells[0])
  const ready = toggleSpell(withRoot, derive(withRoot), first.data.spells[1])
  expect(shared(paired).spells).toEqual(shared(ready).spells)
  expect(shared(ready).spells.map((s) => s.name)).toEqual([
    ...spellbook.slice(2),
    ...spellbook.slice(0, 2),
  ])
  expect(
    toggleSpell(
      ready,
      derive(ready),
      spells.find((s) => s.name === 'Shaping')!,
    ),
  ).toBe(ready)
})
it('learns every branch with its exact root and never spends half a pair', () => {
  const initiate = example(false, {
    feat: 'Initiate',
    featInitiateGM: 'GM permission granted',
    special: 'Crossbow',
  })
  const original = derive(initiate)
  const empty = toggleSpell(initiate, original, original.data.spells[0])
  const start = derive(empty)
  expect(start.data.spells).toHaveLength(0)
  expect(start.spellCount).toBe(2)
  for (const branch of spells.filter((s) => s.root)) {
    const paired = toggleSpell(empty, start, branch)
    expect(shared(paired).spells.map((s) => s.name)).toEqual([branch.root, branch.name])
    const cleared = toggleSpell(paired, derive(paired), branch)
    expect(derive(cleared).data.spells).toEqual([])
    const rootOnly = toggleSpell(
      cleared,
      derive(cleared),
      spells.find((s) => s.name === branch.root)!,
    )
    const oneLeft = derive(rootOnly)
    expect(oneLeft.data.spells.map((s) => s.name)).toEqual([branch.root])
    const other = spells.find((s) => s.root && s.root !== branch.root)!
    expect(toggleSpell(rootOnly, oneLeft, other)).toBe(rootOnly)
    const separate = toggleSpell(rootOnly, oneLeft, branch)
    expect(shared(separate).spells).toEqual(shared(paired).spells)
    expect(derive(toggleSpell(separate, derive(separate), branch)).data.spells).toEqual(
      oneLeft.data.spells,
    )
  }
})
it('tracks a linked root through slot changes, a backup and either branch removal order', () => {
  const base = example(true)
  const blank = { ...base, finished: false, log: base.log.filter((e) => !e.key.startsWith('spell')) }
  const pick = (d: Draft, name: string) =>
    toggleSpell(
      d,
      derive(d),
      spells.find((s) => s.name === name)!,
    )
  const paired = pick(pick(pick(blank, 'Force'), 'Animal Charm'), 'Compulsion')
  const shifted = pick(paired, 'Force')
  const restored = parseFile(JSON.stringify(backup(shifted)))
  if (restored.purpose !== 'private') throw Error('Expected a backup')
  expect(derive(restored.draft).linkedRoots.has('Charm')).toBe(true)
  for (const [first, last] of [
    ['Compulsion', 'Animal Charm'],
    ['Animal Charm', 'Compulsion'],
  ]) {
    const stillNeeded = pick(restored.draft, first)
    expect(derive(stillNeeded).data.spells.map((s) => s.name)).toEqual(['Charm', last])
    const cleared = pick(stillNeeded, last)
    expect(derive(cleared).data.spells).toEqual([])
    expect(derive(cleared).linkedRoots.size).toBe(0)
  }
  const old = backup(shifted)
  for (const e of old.draft.log) delete e.autoRoot
  const legacy = parseFile(JSON.stringify(old))
  if (legacy.purpose !== 'private') throw Error('Expected a backup')
  const keep = pick(pick(legacy.draft, 'Compulsion'), 'Animal Charm')
  expect(derive(keep).data.spells.map((s) => s.name)).toEqual(['Charm'])
})
it('unlinks only the requested root and preserves it across a backup and slot changes', () => {
  const base = example(true)
  const empty = { ...base, finished: false, log: base.log.filter((e) => !e.key.startsWith('spell')) }
  const spell = (name: string) => spells.find((s) => s.name === name)!
  const pick = (d: Draft, name: string) => toggleSpell(d, derive(d), spell(name))
  const draft = pick(pick(pick(empty, 'Dampening (Fire)'), 'Animal Charm'), 'Compulsion')
  const before = derive(draft)
  const kept = toggleRootLink(draft, before, spell('Charm'))
  expect(derive(kept).data.spells).toEqual(before.data.spells)
  expect(derive(kept).linkedRoots).toEqual(new Set(['Blast (Fire)']))
  const relinked = toggleRootLink(kept, derive(kept), spell('Charm'))
  expect(derive(relinked).linkedRoots).toEqual(before.linkedRoots)
  expect(derive(relinked).data.spells).toEqual(before.data.spells)
  const relinkedBackup = parseFile(JSON.stringify(backup(relinked)))
  if (relinkedBackup.purpose !== 'private') throw Error('Expected a backup')
  const oneBranch = pick(pick(relinkedBackup.draft, 'Dampening (Fire)'), 'Animal Charm')
  expect(derive(oneBranch).data.spells.map((s) => s.name)).toEqual(['Charm', 'Compulsion'])
  expect(derive(pick(oneBranch, 'Compulsion')).data.spells).toEqual([])
  expect(toggleRootLink(kept, derive(kept), spell('Compulsion'))).toBe(kept)
  const restored = parseFile(JSON.stringify(backup(kept)))
  if (restored.purpose !== 'private') throw Error('Expected a backup')
  const edited = pick(pick(pick(restored.draft, 'Dampening (Fire)'), 'Animal Charm'), 'Compulsion')
  expect(derive(edited).data.spells.map((s) => s.name)).toEqual(['Charm'])
  expect(toggleRootLink(edited, derive(edited), spell('Charm'))).toBe(edited)
})
it('keeps the original name roll and restores older private backups', () => {
  const d = example()
  const old = backup(d)
  old.draft.log.find((e) => e.key === 'style')!.value = 'Feminine'
  old.privateIdentity.style = 'Feminine'
  old.decisions.find((e) => e.key === 'style')!.result = 'Feminine'
  const restored = parseFile(JSON.stringify(old))
  if (restored.purpose !== 'private') throw Error('Expected backup')
  expect(derive(restored.draft)).toMatchObject({ given: 'Kenna', style: 'Female' })
  expect(derive(record(d, 'style', 'Male')).given).toBe(nameRows('Kale', 'Male')[5].label)
})
it('leaves armour at camp without retaining protection, load or a wear decision', () => {
  const d = record(example(), 'armour', 'Leave in camp')
  const s = shared(d)
  expect(s.armour).toEqual({ type: 'none', name: '', equipped: false, shield: false })
  expect(s.weightLb).toBe(51.625)
  expect(derive(d).questions.some((q) => q.key === 'worn')).toBe(false)
  expect(parseFile(JSON.stringify(s))).toEqual(s)
  expect(parseFile(JSON.stringify(backup(d))).purpose).toBe('private')
  expect(() => parseFile(JSON.stringify({ ...s, armour: { ...s.armour, equipped: true } }))).toThrow()
  expect(shared(record(d, 'armour', 'Brigandine')).armour.equipped).toBe(true)
})
it('rejects invalid and future JSON without executing imported strings', () => {
  const s = shared(example())
  for (const file of [
    '{',
    'null',
    JSON.stringify({ ...s, age: 90 }),
    JSON.stringify({ ...s, schemaVersion: 2 }),
    JSON.stringify({ ...s, given: 'hidden' }),
    JSON.stringify({ ...s, skills: {} }),
  ])
    expect(() => parseFile(file)).toThrow()
  expect(() => validate({ ...s, spells: shared(example(true)).spells })).toThrow()
})
it('validates 200 reproducible reinforcements', () => {
  let state = 775
  const source = (n: number) =>
    1 + Math.floor(n * ((state = (1664525 * state + 1013904223) >>> 0) / 2 ** 32))
  for (let i = 0; i < 200; i++) {
    const d = generate(source),
      r = derive(d)
    expect(r.complete).toBe(true)
    const s = shared(d)
    expect(s.items.length).toBeGreaterThanOrEqual(11)
    for (const k of skills) expect(s.skills[k].rating).toBeGreaterThanOrEqual(30)
    expect(s.feats.some((x) => ['Specialist', 'Initiate'].includes(x.name))).toBe(false)
  }
})
it('separates approvals, enforces written choices and controls privacy', () => {
  const d = example(false, {
    feat: 'Specialist',
    featSpecialistGM: 'GM permission granted',
    featSkill: 'Agility',
    featUse: 'Climbing',
    flaw: 'Driven',
    flawVow: 'Always bring the wounded home',
    special: 'Spear',
  })
  expect(shared(d).feats[0].choices).toEqual(['GM approved', 'Agility', 'Climbing'])
  expect(derive(record(d, 'feat', 'Initiate')).pending[0].key).toBe('featInitiateGM')
  expect(() => shared(record(d, 'publicNotes', 'I am Kenna', 'write'))).toThrow(/given name/)
  const b = backup(d)
  expect(() =>
    parseFile(
      JSON.stringify({
        ...b,
        draft: { ...d, log: d.log.map((e) => (e.key === 'coin' ? { ...e, value: '999' } : e)) },
      }),
    ),
  ).toThrow()
  const fresh = record(record(d, 'feat', '89', 'manual'), 'special', 'Surgeon’s tools')
  expect(parseFile(JSON.stringify(backup(fresh))).purpose).toBe('private')
})
it('supports all sites, kit permutations and both non-random spell dependencies', () => {
  for (let n = 1; n <= 20; n++) {
    const r = derive(record(example(), 'site', String(n), 'manual'))
    expect(r.data.service).toBe(n)
    expect(r.data.age).toBe(n + 24)
    expect(r.data.site).toBe(n <= 6 ? 'Beryl' : n <= 9 ? 'Rebosa' : n <= 15 ? 'Kale' : 'Weeks')
  }
  const d = example()
  for (const o of derive(d).questions.find((q) => q.key === 'special')!.options) {
    const edit = record(record(d, 'special', o.label), 'shield', 'Ready it')
    const data = shared(edit)
    expect(data.armour.shield).toBe(o.label === 'Shield')
    expect(data.items.find((i) => i.name === o.label)).toBeTruthy()
  }
  expect(shared(example(true, { bonusfeat: 'Trick Bag' })).spells.length).toBe(5)
  expect(derive(record(d, 'feat', 'Spell Expert')).pending[0].reason).toContain('Requires')
  expect(derive(record(d, 'feat', 'Trick Bag')).pending[0].reason).toContain('Requires')
})

it('keeps a valid die result and only retries a gap or excluded result', () => {
  const fresh = createDraft()
  const die = (d: Draft, n: number) =>
    roll(
      d,
      derive(d).questions.find((q) => q.key === 'flaw')!,
      () => n,
    )
  const gap = die(fresh, 8)
  const valid = die(gap, 18)
  const locked = die(valid, 46)
  expect(locked).toBe(valid)
  expect(locked.log.map((e) => e.value)).toEqual(['8', '18'])
  expect(derive(locked).data.flaws[0].name).toBe('Curious')
})
it('warns casters about unavailable components without hiding learnable spells', () => {
  const worn = example(true, { worn: 'Wear it' })
  expect(derive(worn).warning).toContain('still cast Sense')
  expect(derive(worn).data.spells).toHaveLength(10)
  expect(derive(record(worn, 'worn', 'Carry it')).warning).toBe('')
  const mute = example(true, { flaw: 76, spell9: 'Force', spell10: 'Hold' })
  expect(derive(mute).warning).toContain('Mute')
  expect(derive(mute).warning).toContain('None of your chosen spells')
})
it('restores existing ward descriptions while rejecting unrelated spell edits', () => {
  const current = shared(example(true, { spell9: 'Necromancy', spell10: 'Abjuration' }))
  const legacy = structuredClone(current)
  legacy.spells[9].effects = 'Ward against ghosts and lesser demons. Combat ends the ward.'
  expect(parseFile(JSON.stringify(legacy))).toEqual(current)
  expect(
    library.parse({ drafts: [], roster: [{ soldier: legacy, active: true }] }).roster[0].soldier,
  ).toEqual(current)
  legacy.spells[9].effects = 'Make everyone invincible.'
  expect(() => parseFile(JSON.stringify(legacy))).toThrow()
})
it('preserves two-handed spear throws in new records and restores old records', () => {
  const s = shared(example(false, { special: 'Spear' }))
  const old = structuredClone(s)
  const two = old.weapons.at(-1)!
  expect(two.range).toBe('Melee / 10 yd')
  two.range = 'Melee'
  two.notes = 'Piercing with Edge'
  expect(parseFile(JSON.stringify(old))).toEqual(s)
  two.range = '100 yd'
  expect(() => parseFile(JSON.stringify(old))).toThrow()
})
it('recognises the actual nested highlight rolls when checking shared files', () => {
  const s = shared(example(false, { highlight: 19, hero: 5, duty: 4 }))
  expect(s.highlight.outcomes).toHaveLength(2)
  s.highlight.outcomes[1] = tables.leader.rows[0].label
  expect(() => parseFile(JSON.stringify(s))).toThrow('highlight')
  const other = shared(example())
  other.highlight.outcomes.reverse()
  expect(() => parseFile(JSON.stringify(other))).toThrow('highlight')
})
