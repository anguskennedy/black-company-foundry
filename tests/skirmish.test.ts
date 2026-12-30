import { test, expect } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { shared } from '../src/files'
import { example } from './fixtures'
import { actions, incoming, injuryRecovery, newSoldier, resolveTest } from '../foundry/play'
import { basic, magicTest, resolveMagic } from '../foundry/sorcery'
import { profiles, out, strike, ford, type Enemy, type Profile } from '../foundry/enemies'
import { BattleSheet, EnemySheet } from '../foundry/battle-sheet'
import { AttackDialog, type AttackView } from '../foundry/attack-dialog'
import {
  advance,
  consciousness,
  rangeTarget,
  tokenStatus,
  move,
  noDodge,
  options,
  preview,
  resolve,
  start,
  turn,
  unit,
  type Roster,
  type Move,
  type Result,
} from '../foundry/skirmish'

const soldier = shared(example()),
  caster = shared(example(true))
const enemy = (profile: Profile): Enemy => ({ profile, damage: 0, retreated: false, notes: '' })
function party(): Roster {
  return {
    pc: {
      stitch: newSoldier(structuredClone(soldier)),
      flint: newSoldier(structuredClone(caster)),
    },
    npc: Object.fromEntries(ford.map((n) => [n.key, enemy(n.profile)])),
    names: {
      stitch: 'Stitch',
      flint: 'Flint',
      ...Object.fromEntries(ford.map((n) => [n.key, n.name])),
    },
  }
}
const sword = { ...move, pc: 'stitch', foe: 'wick', action: 'weapon-sword', distance: 7 }
const bolt = { ...move, pc: 'flint', foe: 'rusk', action: 'weapon-crossbow', distance: 14 }
function apply(r: Roster, result: Result) {
  for (const [id, patch] of Object.entries(result.changes)) {
    const obj = r.pc[id] ?? r.npc[id]
    for (const [k, v] of Object.entries(patch)) {
      const keys = k.split('.')
      const target = keys.slice(0, -1).reduce<object>((o, p) => Reflect.get(o, p), obj)
      Reflect.set(target, keys.at(-1)!, v)
    }
  }
  return result.fight
}
test('two soldiers, five distinct defenders and every enemy profile render without exposing private notes', () => {
  const r = party(),
    f = start(r)
  const html = renderToStaticMarkup(
    createElement(BattleSheet, {
      name: 'Cinder Ford',
      f,
      r,
      distances: {},
      images: {},
      owned: [],
      undo: false,
      gm: true,
      open: () => {},
      error: () => {},
      run: async () => {},
    }),
  )
  expect(html).toContain('Cinder Ford')
  expect(html).toContain('Sergeant Rusk')
  expect(html).not.toContain('Private-only')
  expect(f.units).toHaveLength(7)
  for (const profile of Object.keys(profiles) as Profile[]) {
    const n = enemy(profile)
    const sheet = renderToStaticMarkup(
      createElement(EnemySheet, {
        img: 'mark.svg',
        name: 'Watch',
        n,
        disabled: true,
        save: () => {},
      }),
    )
    expect(sheet).toContain('disabled')
    expect(sheet).toContain(profiles[profile].weapons[0].name)
  }
})

test('soldiers act in either order, pass Momentum, defeat and morale to break the line', () => {
  const r = party(),
    f = start(r, 2)
  const first = resolve(f, r, sword, [42])
  expect(first.fight).toMatchObject({ momentum: true, hits: 1 })
  expect(first.changes).toEqual({ wick: { damage: 3 }, kite: { retreated: true } })
  const next = apply(r, first)
  expect(turn(next, r).pcs).toEqual(['flint'])
  expect(() => resolve(next, r, sword, [42])).toThrow()
  const shot = resolve(next, r, bolt, [40])
  expect(shot.changes.rusk.damage).toBe(3)
  expect(unit(shot.fight, 'flint')).toMatchObject({ shots: 1, reload: 1 })
  const done = apply(r, shot)
  expect(turn(done, r).phase).toBe('Victory')
  expect(options(done, r, 'flint', 'brann')).toEqual([])
  expect(f.hits).toBe(0)
})

test('critical melee miss triggers an automatic counter, mail, location, stress and loss of next action', () => {
  const r = party(),
    f = start(r)
  const hit = resolve(f, r, { ...sword, foe: 'rusk' }, [88])
  expect(hit.changes.stitch).toMatchObject({ damage: 5, 'skills.melee.advancement': true })
  expect(unit(hit.fight, 'rusk').spent).toBe(true)
  const normal = resolve(f, r, { ...sword, foe: 'rusk' }, [78])
  expect(normal.changes.stitch).toMatchObject({
    damage: 3,
    injuries: ['Right arm'],
    stress: 1,
    infection: true,
  })
  expect(unit(normal.fight, 'stitch').skip).toBe(true)
  unit(f, 'rusk').spent = true
  expect(resolve(f, r, { ...sword, foe: 'rusk' }, [88]).changes.stitch).toEqual({
    'skills.melee.advancement': true,
  })
})

test('manual combat modifiers are shown to the GM, including cancelled Edges and Blast control', () => {
  const r = party(),
    f = start(r)
  const shot = { ...bolt, adjust: 1 }
  expect(preview(f, r, bolt).standardAttack).toBe(true)
  expect(preview(f, r, shot)).toMatchObject({ net: 1, mode: 'edge', standardAttack: false })
  expect(resolve(f, r, shot, [92, 30]).lines).toContain('Added 1 Edge')
  r.npc.wick = enemy('shock')
  const cancelled = { ...sword, adjust: 1 }
  expect(preview(f, r, cancelled).net).toBe(0)
  expect(resolve(f, r, cancelled, [32]).lines).toEqual(
    expect.arrayContaining(['Canny cancels one Edge.', 'Added 1 Edge · Even']),
  )
  const called = { ...sword, adjust: -1, stance: 'called' as const }
  expect(preview(f, r, called).errors.join()).toContain('Snag')
  const blast = { ...bolt, action: 'wound', distance: 8, adjust: -1 }
  expect(preview(f, r, blast)).toMatchObject({ mode: 'snag', net: -1 })
  expect(resolve(f, r, blast, [42, 32]).lines.filter((l) => l.includes('Added 1 Snag'))).toHaveLength(
    1,
  )
})

test('called shots, shields, Canny, careful stance and critical weapon values', () => {
  const r = party(),
    f = start(r)
  expect(preview(f, r, { ...sword, foe: 'brann', stance: 'called' }).errors.join('')).toContain(
    'Snag',
  )
  expect(preview(f, r, { ...sword, foe: 'brann' }).mode).toBe('snag')
  expect(resolve(f, r, { ...sword, foe: 'brann' }, [22, 33]).changes.brann.damage).toBe(5)
  expect(
    resolve(f, r, { ...sword, foe: 'rusk', stance: 'called' }, [31, 40]).changes.rusk.damage,
  ).toBe(4)
  expect(
    resolve(f, r, { ...sword, foe: 'rusk', stance: 'careful' }, [81]).changes.stitch.damage,
  ).toBe(2)
  expect(resolve(f, r, bolt, [11]).changes.rusk.damage).toBe(5)
  r.npc.wick = enemy('shock')
  f.momentum = true
  expect(preview(f, r, { ...sword, momentum: 'edge' }).mode).toBe('normal')
  expect(preview(f, r, { ...sword, adjust: 3, momentum: 'edge' }).mode).toBe('free')
  expect(preview(f, r, { ...sword, adjust: -3, pay: true }).mode).toBe('snag')
})

test('ranged fumble forces a reply, spends ammo and breaks crossbow. Defence critical grants an extra action', () => {
  const r = party()
  const first = resolve(start(r), r, bolt, [99])
  let f = apply(r, first)
  expect(turn(f, r)).toMatchObject({ phase: 'Response', targets: ['rusk'] })
  expect(unit(f, 'flint').broken).toEqual(['crossbow'])
  expect(() => resolve(f, r, sword, [12])).toThrow()
  const counter = resolve(f, r, { ...sword, action: 'defend', foe: 'rusk', arm: 1 }, [22])
  f = apply(r, counter)
  expect(turn(f, r)).toMatchObject({ phase: 'Extra action', pcs: ['stitch'] })
  expect(unit(f, 'rusk').reload).toBe(1)
  expect(f.momentum).toBe(true)
  f = apply(r, resolve(f, r, sword, [52]))
  expect(turn(f, r).pcs).toEqual(['stitch'])
  expect(unit(f, 'stitch').spent).toBe(false)
  expect(options(f, r, 'flint', 'brann')).toEqual([])
})

test('remaining Guarded foes share attacks, Aggressive foes act individually and initiative stays free', () => {
  const r = party()
  let f = start(r)
  for (const pc of ['flint', 'stitch'])
    f = apply(r, resolve(f, r, { ...sword, pc, action: 'pass' }))
  expect(turn(f, r)).toMatchObject({ phase: 'Enemies', guards: 2 })
  expect(() => advance(f, r)).toThrow()
  for (const foe of ['wick', 'brann'])
    f = apply(r, resolve(f, r, { ...sword, action: 'defend', foe, edge: false }, [42]))
  expect(turn(f, r).attackers).toEqual(['rusk'])
  expect(turn(f, r).canFinish).toBe(false)
  f = apply(r, resolve(f, r, { ...sword, action: 'defend', foe: 'rusk' }, [41]))
  expect(turn(f, r).canFinish).toBe(true)
  for (const foe of turn(f, r).waiting)
    f = apply(r, resolve(f, r, { ...sword, action: 'pass', foe }))
  expect(turn(f, r).phase).toBe('Round over')
  f = apply(r, advance(f, r))
  expect(f).toMatchObject({ round: 2, momentum: true })
  expect(turn(f, r).pcs).toEqual(['stitch', 'flint'])
})

test('Flint spends an ingredient and risks stress for Blast. Only controlled spells hit. Award objective separately', () => {
  const r = party(),
    f = start(r)
  const blast = { ...bolt, action: 'reach', distance: 14 }
  const ok = resolve(f, r, blast, [42])
  expect(ok.changes).toMatchObject({ flint: { spent: ['blast-fire'] }, rusk: { damage: 2 } })
  expect(ok.fight.hits).toBe(0)
  expect(ok.changes.flint.stress).toBeUndefined()
  const miss = resolve(f, r, blast, [73])
  expect(miss.changes.flint.stress).toBe(1)
  expect(miss.changes.rusk).toBeUndefined()
  expect(miss.offer).toBe(false)
  expect(unit(miss.fight, 'rusk').spent).toBe(false)
  expect(() => resolve(f, r, { ...blast, distance: 24 }, [40])).toThrow('range')
  const stun = resolve(f, r, { ...blast, action: 'stun', distance: 7 })
  expect(stun.changes.rusk.damage).toBe(1)
  expect(stun.changes.flint).toBeUndefined()
  expect(
    resolve(f, r, { ...blast, action: 'wound', distance: 9 }, [73], true).changes.rusk.damage,
  ).toBe(2)
})

test('armour and Blooded, stun expiry and spent response', () => {
  const heavy = enemy('elite')
  expect(strike(heavy, 1)).toBe(0)
  expect(strike(heavy, 2, true)).toBe(2)
  expect(out({ ...heavy, damage: 2 })).toBe(false)
  expect(out({ ...heavy, damage: 3 })).toBe(true)
  expect(strike({ ...heavy, damage: 1 }, 1, true)).toBe(2)
  expect(strike(enemy('knight'), 3, true)).toBe(1)
  const r = party(),
    f = start(r)
  for (const u of f.units) u.spent = true
  unit(f, 'flint').spent = false
  const after = apply(r, resolve(f, r, { ...bolt, action: 'stun', distance: 7 }))
  const next = apply(r, advance(after, r))
  expect(unit(next, 'rusk').spent).toBe(true)
  expect(r.npc.rusk.damage).toBe(1)
  for (const u of next.units) u.spent = true
  apply(r, advance(next, r))
  expect(r.npc.rusk.damage).toBe(0)
})

test('first aid costs an action and stress, marks Treated, can save a dying companion', () => {
  const r = party(),
    f = start(r)
  Object.assign(r.pc.flint, { damage: 4, infection: true, stress: 1 })
  const m: Move = { ...sword, action: 'aid', patient: 'flint' }
  expect(resolve(f, r, m, [21]).changes).toMatchObject({
    stitch: { stress: 1 },
    flint: { treated: true, damage: 3, stress: 0, infection: false },
  })
  expect(resolve(f, r, m, [99]).changes.flint).toEqual({ treated: true, 'conditions.Sick': true })
  r.pc.flint.treated = true
  expect(() => resolve(f, r, m, [21])).toThrow('untreated')
})

test('G2 · a defence uses the squad Snag, taking a hit without a roll leaves it pending', () => {
  const r = party(),
    f = start(r)
  f.pending = 'rusk'
  const ticket = { carry: -1, revision: 9 }
  r.pc.flint.approach = ticket
  const take = resolve(f, r, { ...bolt, action: 'take', arm: 1 })
  expect(take.approach).toBeUndefined()
  const dodge = resolve(f, r, { ...bolt, action: 'defend', arm: 1 }, [42, 80])
  expect(dodge.approach).toEqual(ticket)
  expect(dodge.lines.join()).toContain('Previous approach')
})

test('a separate attack costs only the foe an action, unrelated NPC moves preserve concentration', () => {
  const r = party(),
    f = start(r)
  f.pending = 'rusk'
  r.pc.flint.focus = { id: 'sense', details: '' }
  expect(resolve(f, r, { ...bolt, action: 'pass' }).changes).toEqual({})
  const dodge = resolve(f, r, { ...bolt, action: 'defend', arm: 1 }, [42])
  expect(dodge.changes.flint.focus?.id).toBe('')
  expect(unit(dodge.fight, 'flint').spent).toBe(false)
  expect(dodge.fight.momentum).toBe(true)
  const take = resolve(f, r, { ...bolt, action: 'take', arm: 1 })
  expect(take.changes.flint).toMatchObject({ damage: 3, focus: { id: '' } })
  const next = apply(r, take)
  expect(options(next, r, 'flint', 'wick').map((a) => a.key)).toEqual(['skip'])
})

test('a foe already Stunned has no counter or separate attack and recovers once', () => {
  const r = party()
  r.npc.wick.damage = 1
  const f = start(r)
  expect(turn(f, r).waiting).not.toContain('wick')
  expect(preview(f, r, sword).reasons.join(' ')).toContain('no reply')
  expect(resolve(f, r, sword, [87]).changes.stitch).not.toHaveProperty('damage')
  for (const u of f.units) if (u.id !== 'wick') u.spent = true
  const next = apply(r, advance(f, r))
  expect(r.npc.wick.damage).toBe(0)
  expect(turn(next, r).waiting).toContain('wick')
})

test('a thrown dagger leaves the hand until recovered and a fumble loses it for the fight', () => {
  const r = party()
  const toss = { ...sword, action: 'throw-dagger' }
  const f = start(r)
  const keys = (fight: typeof f) => options(fight, r, 'stitch', 'rusk').map((a) => a.key)
  expect(preview(f, r, { ...toss, distance: 11 }).errors).toHaveLength(1)
  const after = apply(r, resolve(f, r, toss, [29]))
  unit(after, 'stitch').spent = false
  expect(keys(after)).not.toContain('weapon-dagger')
  expect(keys(after)).toContain('retrieve')
  const recovered = apply(r, resolve(after, r, { ...sword, foe: 'rusk', action: 'retrieve' }))
  unit(recovered, 'stitch').spent = false
  expect(keys(recovered)).toContain('throw-dagger')
  unit(recovered, 'rusk').spent = true
  const lost = apply(r, resolve(recovered, r, { ...toss, foe: 'rusk' }, [99]))
  unit(lost, 'stitch').spent = false
  expect(keys(lost)).not.toContain('throw-dagger')
  expect(keys(lost)).not.toContain('retrieve')
})

test('an arm injury blocks a crossbow and spending an ingredient blocks another augmented Blast', () => {
  const r = party()
  const f = start(r)
  r.pc.flint.damage = 3
  r.pc.flint.injuries = ['Left arm']
  expect(preview(f, r, bolt).errors.join(' ')).toContain('both hands')
  r.pc.flint.injuries = []
  const blast = { ...bolt, action: 'reach' }
  const after = apply(r, resolve(f, r, blast, [73]))
  unit(after, 'flint').spent = false
  expect(preview(after, r, blast).errors.join(' ')).toContain('ingredient')
  expect(preview(after, r, { ...blast, distance: 7, action: 'stun' }).errors).toEqual([])
})

test('a head hit, Luck and successful first aid leave the patient unconscious until woken', () => {
  const r = party()
  let f = start(r)
  f.pending = 'sedge'
  f = apply(r, resolve(f, r, { ...sword, action: 'defend', foe: 'sedge' }, [100]))
  const s = r.pc.stitch
  expect(s).toMatchObject({ damage: 4, unconscious: true, injuries: ['Head'] })
  expect(tokenStatus(s)).toBe('Dying')
  const tests = actions(s)
  expect(
    resolveTest(
      s,
      tests.specials.find((a) => a.id === 'dying')!,
      'normal',
      [24],
    ).ok,
  ).toBe(true)
  expect(() => resolveTest(s, tests.attacks[0], 'normal', [20])).toThrow('Unconscious')
  const aid = { ...bolt, action: 'aid', patient: 'stitch', distance: 1 }
  expect(rangeTarget(aid)).toBe('stitch')
  expect(rangeTarget(bolt)).toBe('rusk')
  const treatment = resolve(f, r, aid, [50])
  f = apply(r, treatment)
  expect(treatment.lines.join(' ')).toContain('Patient · Stitch · 1 yd')
  expect(s).toMatchObject({ damage: 3, unconscious: true, treated: true, infection: false })
  expect(tokenStatus(s)).toBe('Unconscious')
  expect(turn(f, r)).toMatchObject({ phase: 'Enemies', pcs: ['flint'] })
  expect(options(f, r, 'stitch', 'wick')).toEqual([])
  for (const u of f.units) u.spent = true
  f = apply(r, advance(f, r))
  expect(turn(f, r).pcs).toEqual(['flint'])
  f = apply(r, consciousness(f, r, 'stitch'))
  expect(turn(f, r).pcs).toContain('stitch')
  expect(s).toMatchObject({ damage: 3, unconscious: false, injuries: ['Head'] })
})

test('unconsciousness ends magic, cancels a bonus and cannot restore a used action', () => {
  const r = party()
  let f = start(r)
  const s = r.pc.flint
  f.bonus = 'flint'
  unit(f, 'flint').spent = true
  s.prepared = [{ id: 'sense', focused: true, details: '' }]
  s.focus = { id: 'resistance', details: '' }
  s.stress = 1
  f = apply(r, consciousness(f, r, 'flint'))
  expect(f.bonus).toBe('')
  expect(s).toMatchObject({ unconscious: true, prepared: [], focus: { id: '' }, stress: 0 })
  expect(() => magicTest(s, { id: 'blast-fire', action: 'cast', choices: basic })).toThrow(
    'Unconscious',
  )
  expect(turn(f, r).pcs).toEqual(['stitch'])
  f = apply(r, consciousness(f, r, 'stitch'))
  expect(turn(f, r).phase).toBe('Defeat')
  f = apply(r, consciousness(f, r, 'flint'))
  expect(turn(f, r).phase).toBe('Enemies')
})

test('map status distinguishes flight, a fallen enemy and a Blooded foe still fighting', () => {
  const r = party()
  apply(r, resolve(start(r), r, sword, [64]))
  expect(tokenStatus(r.npc.wick)).toBe('Down')
  expect(tokenStatus(r.npc.kite)).toBe('Fled')
  expect(tokenStatus(r.npc.sedge)).toBe('')
  expect(tokenStatus({ ...enemy('elite'), damage: 2 })).toBe('')
  expect(tokenStatus({ ...r.pc.flint, damage: 5 })).toBe('Slain')
})

test('H2 · incapacitated soldiers cannot take a turn or cast through another action', () => {
  const r = party(),
    f = start(r),
    s = r.pc.flint
  for (const state of [
    { damage: 4, stress: 0 },
    { damage: 5, stress: 0 },
    { damage: 0, stress: 5 },
  ]) {
    Object.assign(s, state, { spent: ['blast-fire'] })
    expect(options(f, r, 'flint', 'wick')).toEqual([])
    for (const action of ['cast', 'scrounge', 'sense'] as const)
      expect(() => magicTest(s, { id: 'blast-fire', action, choices: basic })).toThrow(
        'Incapacitated',
      )
  }
})

test('H3 · recovery retires locations and another wound does not reactivate them', () => {
  const r = party(),
    s = r.pc.flint,
    f = start(r)
  Object.assign(s, { damage: 3, injuries: ['Left leg', 'Head', 'Right arm'] })
  const flaws = structuredClone(s.enlistment.flaws)
  expect(noDodge(s)).toBe(true)
  expect(preview(f, r, bolt).errors).toHaveLength(2)
  const crossbow = actions(s).attacks.find((t) => t.id === bolt.action)!
  const dodge = actions(s).specials.find((t) => t.id === 'dodge')!
  expect(() => resolveTest(s, crossbow, 'normal', [30])).toThrow('Head')
  expect(() => resolveTest(s, dodge, 'normal', [30])).toThrow('dodging')
  const cast = { action: 'cast' as const, id: 'blast-fire', choices: basic }
  expect(() => magicTest(s, cast)).toThrow('Head')
  s.unconscious = true
  Object.assign(s, injuryRecovery(s, 2), { damage: 2 })
  expect(s).toMatchObject({
    unconscious: true,
    injuries: [],
    injuryHistory: ['Left leg', 'Head', 'Right arm'],
  })
  expect(s.enlistment.flaws).toEqual(flaws)
  s.unconscious = false
  expect(noDodge(s)).toBe(false)
  expect(preview(f, r, bolt).errors).toEqual([])
  expect(resolveTest(s, crossbow, 'normal', [30]).ok).toBe(true)
  expect(resolveTest(s, dodge, 'normal', [30]).ok).toBe(true)
  expect(magicTest(s, cast).test).toBeUndefined()
  // An older sheet may still have a healed location in the active field.
  s.injuries = ['Left leg']
  expect(noDodge(s)).toBe(false)
  Object.assign(s, incoming(s, 1, true).changes)
  expect(s.damage).toBe(3)
  expect(s.injuries).toEqual([])
  expect(s.injuryHistory).toHaveLength(4)
  s.injuries = ['Right arm']
  expect(noDodge(s)).toBe(false)
  expect(() => magicTest(s, cast)).toThrow('Gestures')
})

test('H4 · Sick permits stabilisation and infection prevention only, without stress relief', () => {
  for (const damage of [2, 3, 4]) {
    const r = party(),
      a = r.pc.stitch
    a.conditions.Sick = true
    Object.assign(a, { damage, stress: 2, infection: true })
    const aid = { ...bolt, action: 'aid', patient: 'stitch', distance: 1 }
    const f = apply(r, resolve(start(r), r, aid, [11]))
    expect(a).toMatchObject({
      damage: Math.min(damage, 3),
      stress: 2,
      infection: false,
      treated: true,
    })
    expect(r.pc.flint.stress).toBe(1)
    expect(unit(f, 'flint').spent).toBe(true)
  }
})

test('H6 · a sheet hit consumes just the next action, including across a round boundary', () => {
  for (const level of [2, 3])
    for (const spent of [false, true]) {
      const r = party(),
        s = r.pc.stitch
      let f = start(r)
      const choices = () => options(f, r, 'stitch', 'wick').map((o) => o.key)
      const next = () => {
        for (const u of f.units) u.spent = true
        f = apply(r, advance(f, r))
      }
      s.damage = level
      expect(choices()).toContain('weapon-sword') // a track correction
      s.damage = 0
      unit(f, 'stitch').spent = spent
      Object.assign(s, incoming(s, level, true).changes)
      expect(options(start(r), r, 'stitch', 'wick').map((o) => o.key)).toEqual(['skip'])
      if (spent) next()
      expect(choices()).toEqual(['skip'])
      f = apply(r, resolve(f, r, { ...sword, action: 'skip' }))
      next()
      expect(choices()).toContain('weapon-sword')
      expect(s.damage).toBe(level)
      expect(s.actionOwed).toBe(false)
      expect(options(start(r), r, 'stitch', 'wick').map((o) => o.key)).toContain('weapon-sword')
    }
})

test('C1 · either order permits one Guarded attack and a reload, never a second attack', () => {
  for (const attackFirst of [true, false]) {
    const r = party()
    r.npc = { wick: r.npc.wick, sedge: r.npc.sedge }
    let f = start(r)
    for (const pc of Object.keys(r.pc)) unit(f, pc).spent = true
    unit(f, 'sedge').reload = 1
    const defend = { ...sword, action: 'defend', edge: false }
    const reload = { ...sword, foe: 'sedge', action: 'reload' }
    expect(turn(f, r).guards).toBe(1)
    if (!attackFirst) f = apply(r, resolve(f, r, reload))
    f = apply(r, resolve(f, r, defend, [42]))
    if (attackFirst) {
      expect(turn(f, r).canFinish).toBe(true)
      expect(options(f, r, 'stitch', 'sedge').map((o) => o.key)).toEqual(['reload', 'pass'])
      expect(() => resolve(f, r, { ...defend, foe: 'sedge' }, [42])).toThrow()
      f = apply(r, resolve(f, r, reload))
    }
    expect(unit(f, 'sedge').reload).toBe(0)
    expect(turn(f, r)).toMatchObject({ guards: 0, phase: 'Round over' })
  }
})

test('C2 · an enemy with its own Snag cannot call a shot. Defender benefits are independent', () => {
  const r = party(),
    f = start(r)
  f.pending = 'sedge'
  const called = {
    ...sword,
    foe: 'sedge',
    arm: 1,
    action: 'defend',
    stance: 'called' as const,
    distance: 90,
  }
  expect(preview(f, r, called).errors.join(' ')).toContain('existing Snag')
  expect(() => resolve(f, r, { ...called, action: 'take' })).toThrow('existing Snag')
  const close = { ...called, distance: 10 }
  expect(preview(f, r, { ...close, enemySnag: true }).errors.join(' ')).toContain('existing Snag')
  expect(preview(f, r, { ...close, adjust: 1 }).errors).toEqual([])
  f.pending = 'wick'
  expect(preview(f, r, { ...close, foe: 'wick' }).errors).toEqual([])
})

test('C3 · Wary and manual changes cancel before the payment and dice count are chosen', () => {
  const r = party(),
    f = start(r),
    s = r.pc.stitch
  Object.assign(s.conditions, { Exhausted: true, Sick: true, Overencumbered: true })
  f.pending = 'wick'
  const m = { ...sword, action: 'defend', pay: true }
  expect(preview(f, r, m)).toMatchObject({ net: -2, mode: 'pay' })
  expect(resolve(f, r, m, [37]).changes.stitch.stress).toBe(1)
  const third = { ...m, adjust: -1 }
  expect(preview(f, r, third)).toMatchObject({ net: -3, mode: 'snag' })
  expect(resolve(f, r, third, [37, 38]).changes.stitch?.stress).toBeUndefined()
  expect(resolve(f, r, { ...m, adjust: 1 }, [37]).changes.stitch.stress).toBe(1)
  s.stress = 2
  expect(preview(f, r, m).mode).toBe('snag')
  expect(resolve(f, r, m, [37, 38]).changes.stitch?.stress).toBeUndefined()
})

test('M1 · select a learned Blast and charge only its ingredient', () => {
  const r = party()
  const s = (r.pc.flint = newSoldier(shared(example(true, { spell10: 'Blast (Cold)' }))))
  const f = start(r),
    m = { ...bolt, action: 'wound', distance: 8, blastId: 'blast-cold' }
  expect(preview(f, r, m).magic?.id).toBe('blast-cold')
  const cold = resolve(f, r, m, [42])
  expect(cold.title).toContain('Blast (Cold)')
  expect(cold.changes.flint.spent).toEqual(['blast-cold'])
  s.spent = ['blast-fire']
  expect(preview(f, r, { ...m, blastId: undefined }).magic?.id).toBe('blast-cold')
  expect(resolve(f, r, m, [42]).changes.flint.spent).toEqual(['blast-fire', 'blast-cold'])
  expect(() => resolve(f, r, { ...m, blastId: 'blast-fire' }, [42])).toThrow('ingredient')
  for (const blastId of ['resistance', 'blast-lightning'])
    expect(() => preview(f, r, { ...m, blastId })).toThrow('learned Blast')
})

test('M2 · cancelling on the board spends one action and relieves each eligible cost once', () => {
  for (const sick of [false, true]) {
    const r = party(),
      s = r.pc.flint
    Object.assign(
      s,
      resolveMagic(s, { action: 'prepare', id: 'blast-fire', choices: basic }, [20]).changes,
    )
    Object.assign(s, resolveMagic(s, { action: 'cast', id: 'resistance', choices: basic }).changes)
    expect(s.stress).toBe(2)
    s.conditions.Sick = sick
    const m = { ...bolt, action: 'cancel-blast-fire' }
    const result = resolve(start(r), r, m)
    const f = apply(r, result)
    expect(s).toMatchObject({ prepared: [], focus: { id: '' }, stress: sick ? 2 : 0 })
    expect(unit(f, 'flint').spent).toBe(true)
    expect(result.lines.join(' ')).toContain('Resistance')
    expect(() => resolve(f, r, m)).toThrow()
    expect(() => resolveMagic(s, { action: 'cancel', id: 'blast-fire', choices: basic })).toThrow()
  }
})

test('sheet requires one opponent and previews the shared encounter result after protection', () => {
  const r = party()
  r.npc.wick = enemy('guard')
  const f = start(r)
  const render = (extra: Partial<AttackView>) =>
    renderToStaticMarkup(
      createElement(AttackDialog, {
        gm: false,
        cancel: () => {},
        perform: async () => {},
        choices: actions(r.pc.stitch).attacks.filter((a) => a.id === sword.action),
        view: {
          f,
          r,
          pc: sword.pc,
          distances: { 'stitch:wick': 7 },
          targets: ['wick'],
          count: 0,
          automatic: true,
          target: () => {},
          run: async () => {},
          open: async () => {},
          ...extra,
        },
      }),
    )
  const blocked = /<button[^>]+class="bc-primary"[^>]*disabled/
  expect(render({})).toMatch(blocked)
  expect(render({ count: 2 })).toContain('several targets')
  expect(render({ count: 1 })).toMatch(blocked)
  const ready = { foe: sword.foe, count: 1 }
  const html = render(ready)
  expect(html).not.toMatch(blocked)
  expect(html).toContain('applies automatically')
  expect(html).toContain('Wounded')
  expect(html).toContain('Dying')
  expect(html).toContain('automatic halberd')
  expect(render({ ...ready, automatic: false })).toContain('GM reviews')
  expect(render({ ...ready, distances: { 'stitch:wick': 14 } })).toMatch(blocked)
  unit(f, 'wick').spent = true
  expect(render(ready)).toContain('no reply')
  unit(f, 'stitch').spent = true
  expect(render(ready)).toMatch(blocked)
})
test('automatic review applies only to standard attacks with the default counter weapon', () => {
  const r = party()
  const f = start(r)
  r.npc.wick = enemy('watch')
  expect(preview(f, r, sword).standardAttack).toBe(true)
  expect(preview(f, r, { ...sword, trueName: true }).standardAttack).toBe(false)
  expect(preview(f, r, { ...sword, arm: 2 }).standardAttack).toBe(false)
  expect(preview(f, r, { ...sword, action: 'pass' }).standardAttack).toBe(false)
  expect(preview(f, r, bolt).standardAttack).toBe(true)
})
