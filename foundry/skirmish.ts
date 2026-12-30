import { requireOpening } from './anchors'
import { countAttack, settleRanks, type Ranks } from './ranks'
import {
  sick,
  endBoost,
  heldFast,
  enchant,
  forceRange,
  keen,
  recoverWeapon,
  throwWeapon,
  tick,
  spendShot,
  spellReduction,
  dampeningAreas,
  dampened,
} from './arcana'
import { quality, reloadTime, weaponsFor, wornArmour, wornName } from './equipment'
import type { War, Site } from './war'
import { firstAid } from './campaign'
import { quantity, count, gifted, weaponKey, spellsOf, relieveStress } from './service'
import {
  able,
  actions,
  activeInjuries,
  canRoll,
  confirmDying,
  dyingComplete,
  damage,
  incoming,
  location,
  movementLimit,
  modes,
  noDodge,
  physicalLimits,
  usesShield,
  usableArms,
  resolveTest,
  snags,
  stresses,
  type Live,
  type Mode,
  type Test,
} from './play'
import {
  basic,
  interrupt,
  magicTest,
  plan as spellPlan,
  resolveMagic,
  type Patch,
  type Request,
  type Choices,
} from './sorcery'
import { combatArms, down, has, out, profileFor, strike, type Enemy } from './enemies'

import {
  trait,
  requiredRisk,
  technique,
  techniques,
  twoHanded,
  traitFactors,
  circumstances,
} from './traits'
import {
  active,
  side,
  hostile,
  attackGoal,
  brief,
  describe,
  outcome as objectiveOutcome,
  type Objective,
  type Side,
} from './objectives'
export type Roster = {
  refs?: Record<string, string>
  pc: Record<string, Live>
  npc: Record<string, Enemy>
  names: Record<string, string>
}
export type Unit = {
  anchorReviews?: { slot: number; activated: boolean }[]
  attacksFaced?: number
  attackResult?: 'hit' | 'miss' | 'mixed'
  tally?: 'hit' | 'miss' | 'both'
  follow?: string
  used?: string[]
  nimble?: boolean
  side?: Side
  token?: string
  id: string
  spent: boolean
  skip: boolean
  seenWounds?: number
  fieldWound?: boolean
  careful: boolean
  reload: number
  loads?: Record<string, number>
  unhorsed?: boolean
  heldBy?: string
  pursued?: boolean
  shots: number
  broken: string[]
  thrown?: string[]
}
export type Fight = {
  ranks?: Ranks | null
  attacks?: { hit: number; miss: number }
  opening?: '' | 'checked' | 'company' | 'opposition' | 'company routed' | 'opposition routed'
  war?: War | null
  site?: Site | null
  objective?: Objective
  alliedGuards?: number
  otherMomentum?: boolean
  round: number
  revision: number
  goal: number
  hits: number
  momentum: boolean
  pending: string
  bonus: string
  guards: number
  units: Unit[]
  last: string
}
const owesFieldAction = (s?: Live) => !!s?.actionOwed && (s.damage === 2 || s.damage === 3)
export function start(r: Roster, goal = 4): Fight {
  return {
    ranks: null,
    attacks: { hit: 0, miss: 0 },
    opening: '',
    round: 1,
    revision: 0,
    goal,
    hits: 0,
    momentum: false,
    otherMomentum: false,
    alliedGuards: -1,
    pending: '',
    bonus: '',
    guards: -1,
    last: 'Choose the first action.',
    units: [...Object.keys(r.pc), ...Object.keys(r.npc)].map((id) => ({
      id,
      spent: false,
      skip: r.pc[id]?.damage === 1 || owesFieldAction(r.pc[id]),
      fieldWound: owesFieldAction(r.pc[id]),
      seenWounds: r.pc[id]?.woundCount ?? 0,
      careful: false,
      reload: 0,
      shots: 0,
      broken: [],
    })),
  }
}
export function unit(f: Fight, id: string) {
  const u = f.units.find((u) => u.id === id)
  if (!u) throw Error('Missing combatant.')
  return u
}
export { able, noDodge }

// The army supplies only attacks still missing after the actions on the board (p. 19).
export function pressure(f: Fight, r: Roster, k: string) {
  if (
    !f.war ||
    ambushing(f) ||
    !r.pc[k] ||
    !able(r.pc[k]) ||
    side(f, r, k) !== 'company' ||
    f.war.resolved === f.round ||
    f.war.final
  )
    return 0
  return Math.max(0, 1 + Number(f.war.outnumbered) - (unit(f, k).attacksFaced ?? 0))
}
export const attacksFull = (f: Fight, r: Roster, k: string) =>
  !!f.war && !ambushing(f) && !!r.pc[k] && side(f, r, k) === 'company' && !pressure(f, r, k)

function noteAttack(u: Unit, hit: boolean) {
  const result = hit ? 'hit' : 'miss'
  u.attackResult = u.attackResult && u.attackResult !== result ? 'mixed' : result
}
// Owners can apply a hit without permission to edit Combat. Each fight records
// the last wound it accounted for, including the baseline when combat starts.
export const losesAction = (s: Live, u: Unit) =>
  heldFast(s) ||
  s.panic ||
  u.skip ||
  owesFieldAction(s) ||
  s.damage === 1 ||
  (s.woundCount ?? 0) > (u.seenWounds ?? 0)
export function tokenStatus(s: Live | Enemy) {
  if ('profile' in s) return s.retreated ? 'Fled' : out(s) ? 'Down' : ''
  if (s.damage >= 4) return s.damage === 4 ? 'Dying' : 'Slain'
  return s.unconscious ? 'Unconscious' : !able(s) ? 'Out' : ''
}
export function consciousness(f: Fight, r: Roster, id: string): Result {
  const s = r.pc[id]
  if (!s || s.damage === 5) throw Error('Choose a living soldier.')
  const fight = structuredClone(f)
  const patch = s.unconscious
    ? { unconscious: false, ...(s.headMinutes ? { headMinutes: 0 } : {}) }
    : interrupt(s, { unconscious: true }, true)
  if (patch.unconscious && fight.bonus === id) fight.bonus = ''
  fight.revision++
  const outcome = patch.unconscious ? 'Unconscious' : 'Awake'
  fight.last = r.names[id] + ' · ' + outcome
  return { fight, changes: { [id]: patch }, title: r.names[id], outcome, lines: [], offer: false }
}
export const canRespond = (u: Unit, n: Enemy) =>
  !u.spent && !heldFast(n) && n.damage !== 1 && !out(n)
export const ambushing = (f: Fight) => f.opening === 'company' || f.opening === 'opposition'
export function captor(f: Fight, r: Roster, k: string) {
  const id = f.units.find((u) => u.id === k)?.heldBy
  if (!id || !hostile(f, r, k, id)) return ''
  if (r.pc[k] ? !able(r.pc[k]) : !r.npc[k] || out(r.npc[k])) return ''
  const pc = r.pc[id],
    n = r.npc[id]
  if (
    pc
      ? !able(pc) || pc.damage === 1 || heldFast(pc)
      : !n || out(n) || n.damage === 1 || heldFast(n)
  )
    return ''
  return id
}
export const captive = (f: Fight, r: Roster, id: string) =>
  f.units.find((u) => u.heldBy === id && captor(f, r, u.id) === id)?.id
export function clearRestraints(f: Fight, r: Roster, changes: Updates = {}) {
  for (const u of f.units) {
    if (!u.heldBy) continue
    const holder = u.heldBy
    const alive = (id: string, holding: boolean) => {
      const x = r.pc[id] ?? r.npc[id]
      if (!x) return false
      const next = { ...x, ...changes[id] }
      if (holding && (heldFast(next) || next.damage === 1)) return false
      return r.pc[id] ? able(next as Live) : !out(next as Enemy)
    }
    if (!hostile(f, r, u.id, holder) || !alive(holder, true) || !alive(u.id, false)) delete u.heldBy
  }
}
export function turn(f: Fight, r: Roster) {
  const field = (k: string) => active(side(f, r, k))
  const company = Object.keys(r.pc).filter((k) => field(k) && able(r.pc[k]))
  const foes = Object.keys(r.npc).filter((k) => field(k) && !out(r.npc[k]))
  const opening = ambushing(f)
  const acting = (k: string) => !opening || side(f, r, k) === f.opening
  const ready = company.filter((k) => acting(k) && !unit(f, k).spent)
  const surprised = company.filter((k) => !acting(k) && !unit(f, k).spent)
  const available = foes.filter((k) => acting(k) && !heldFast(r.npc[k]) && r.npc[k].damage !== 1)
  let waiting = available.filter((k) => !unit(f, k).spent)
  // Every surprised soldier faces the opening volley, even when there are fewer NPC tokens.
  const volley = opening && !!surprised.length && !!available.length
  if (volley && !waiting.length) waiting = available
  if (opening && !surprised.length && company.some((k) => !acting(k))) waiting = []
  const count = (team: Side, n = -1) =>
    n < 0
      ? Math.ceil(
          waiting.filter((k) => side(f, r, k) === team && has(r.npc[k], 'Guarded')).length / 2,
        )
      : n
  const guards = count('opposition', f.guards),
    alliedGuards = count('company', f.alliedGuards)
  const attackers = waiting.filter(
    (k) =>
      !captor(f, r, k) &&
      !captive(f, r, k) &&
      (opening ||
        (side(f, r, k) === 'company' ? alliedGuards : guards) > 0 ||
        has(r.npc[k], 'Aggressive')),
  )
  const bonus = !opening && company.includes(f.bonus) ? f.bonus : ''
  const pending = waiting.includes(f.pending) ? f.pending : ''
  const live = [...company, ...foes]
  const standing = live.some((k) => side(f, r, k) === 'company')
  const opposition = live.some((k) => side(f, r, k) === 'opposition')
  const result =
    objectiveOutcome(f, standing, opposition) ||
    (f.war && !company.some((k) => side(f, r, k) === 'company') ? 'Defeat' : '')
  const phase =
    result ||
    (!live.length
      ? 'Awaiting GM'
      : pending
        ? 'Response'
        : bonus
          ? 'Extra action'
          : ready.length
            ? 'Soldiers'
            : waiting.length
              ? 'Enemies'
              : 'Round over')
  const reacting = phase === 'Response' || phase === 'Enemies'
  const finished = !!result || phase === 'Round over' || phase === 'Awaiting GM'
  return {
    standing,
    opposition,
    result,
    alliedGuards,
    company,
    foes,
    ready,
    waiting,
    attackers,
    volley,
    canFinish: phase === 'Enemies' && !attackers.length && !waiting.some((k) => captor(f, r, k)),
    guards,
    phase,
    reacting,
    pcs: finished ? [] : reacting ? (opening ? surprised : company) : bonus ? [bonus] : ready,
    targets: finished ? [] : pending ? [pending] : reacting ? waiting : foes,
  }
}

export const blasts = {
  stun: { label: 'Blast · Stunned at 10 yd', range: 10, hit: 1 },
  wound: { label: 'Blast · Wounded at 10 yd', range: 10, hit: 2 },
  reach: { label: 'Blast · Wounded at 20 yd', range: 20, hit: 2 },
  maim: { label: 'Blast · Maimed at 10 yd', range: 10, hit: 3 },
}
export type Move = {
  recipients?: string[]
  skill?: string
  feat?: string
  context?: string[]
  pc: string
  foe: string
  action: string
  arm: number
  stance: 'ordinary' | 'careful' | 'called'
  momentum: 'damage' | 'edge'
  adjust: number
  pay: boolean
  edge: boolean
  pressure: boolean
  blastId?: string
  sourceArea?: string
  trueName?: boolean
  enemySnag?: boolean
  hook?: boolean
  odd?: boolean
  distance: number
  patient: string
}
export const rangeTarget = (m: Pick<Move, 'action' | 'patient' | 'foe'>) =>
  m.action === 'aid' || m.action === 'aid-craft' ? m.patient : m.foe
export const move: Move = {
  pc: '',
  foe: '',
  action: '',
  arm: 0,
  stance: 'ordinary',
  momentum: 'damage',
  adjust: 0,
  pay: false,
  edge: true,
  pressure: false,
  distance: 0,
  patient: '',
}
export { location }
export const ordnance = (s: Live) => weaponsFor(s).find((w) => w.ammunition && count(s, w.id))
// Before 0.7 only the issued crossbow could be unloaded.
const loads = (u: Unit): Record<string, number> =>
  u.loads ?? (u.reload ? { crossbow: u.reload } : {})
function load(u: Unit, id: string, left: number) {
  const current = { ...loads(u) }
  if (left > 0) current[id] = left
  else delete current[id]
  u.loads = current
  u.reload = Object.values(current).reduce((n, v) => n + v, 0)
}
function reload(u: Unit, action: string) {
  const id = action === 'reload' ? Object.keys(loads(u))[0] : action.slice('reload-'.length)
  if (!loads(u)[id]) throw Error('Already loaded.')
  load(u, id, loads(u)[id] - 1)
}
export const learnedBlasts = (s: Live) =>
  gifted(s) ? spellsOf(s).filter((sp) => sp.name.startsWith('Blast (')) : []
// Older fights recorded spent supplies on the unit only. Once the actor has
// a stock list it is the sole source of remaining quantities across scenes.
export const remaining = (s: Live, id: string, u: Unit) =>
  Math.max(
    0,
    count(s, id) -
      (s.stock.length
        ? 0
        : ordnance(s)?.ammunition?.id === id
          ? u.shots
          : (u.thrown ?? []).filter((k) => k === weaponKey(id)).length),
  )

export function options(f: Fight, r: Roster, pc: string, foe: string) {
  const t = turn(f, r),
    s = r.pc[pc],
    n = r.npc[foe]
  const solo = pc === foe && !t.reacting && !t.targets.some((k) => hostile(f, r, pc, k))
  if (
    !s ||
    !t.pcs.includes(pc) ||
    (!solo && (!n || !t.targets.includes(foe) || !hostile(f, r, pc, foe)))
  )
    return []
  const u = unit(f, t.reacting ? foe : pc)
  const opts: { key: string; label: string }[] = []
  const add = (key: string, label: string) => opts.push({ key, label })
  const prisoner = captor(f, r, pc)
  const heldNpc = captor(f, r, foe)
  if (t.reacting) {
    if (heldNpc) {
      if (heldNpc === pc) add('npc-thrash', 'Enemy thrashes · resist with Strength')
      add('pass', 'Enemy stays restrained')
      return opts
    }
    if (captive(f, r, foe)) {
      add('pass', 'Maintain restraint')
      return opts
    }
    if (!attacksFull(f, r, pc) && (t.phase === 'Response' || t.attackers.includes(foe))) {
      if (!heldFast(s) && !noDodge(s)) add('defend', 'Defend · Agility')
      if (!t.volley || !opts.length) add('take', 'Take the hit')
      const defender = unit(f, pc)
      if (
        !heldFast(s) &&
        !prisoner &&
        !t.volley &&
        trait(s, 'Riposte') &&
        !defender.used?.includes('Riposte') &&
        s.stress < 4
      ) {
        for (const a of actions(s).attacks)
          if (
            !a.ranged &&
            ['melee', 'strength'].includes(a.skill) &&
            !physicalLimits(s, a).length &&
            !defender.broken.includes(weaponKey(a.weapon!.id)) &&
            (a.weapon!.id === 'unarmed' || remaining(s, weaponKey(a.weapon!.id), defender) > 0)
          ) {
            add('riposte-' + a.id, 'Riposte · ' + a.name + ' (GM ruling)')
          }
      }
    }
    if (t.volley) return opts
    if (
      !prisoner &&
      !heldFast(s) &&
      !captive(f, r, pc) &&
      (t.phase === 'Response' || t.attackers.includes(foe))
    )
      add('npc-restrain', 'Enemy restrains · resist with Strength')
    if (u.reload) add('reload', 'Enemy reloads')
    add('pass', 'Enemy moves or holds')
  } else if (heldFast(s)) {
    add('held', 'Held by magic · lose action')
  } else if (s.panic) {
    add('panic', 'Extreme terror · lose action')
  } else if (losesAction(s, u)) {
    add('skip', 'Lose action · recover')
    if (s.damage === 1 && trait(s, 'Resilient') && s.stress < 4)
      add('resist-stun', 'Resilient · Strength')
  } else if (prisoner) {
    add('thrash', 'Thrash free · Strength')
    add('pass', 'Remain restrained')
  } else if (captive(f, r, pc)) {
    add('pass', 'Maintain restraint')
    add('release', 'Release captive')
  } else {
    for (const a of solo ? [] : actions(s).attacks) {
      const w = a.weapon!
      const key = weaponKey(w.id)
      if (
        u.broken.includes(key) ||
        (key !== 'unarmed' && !remaining(s, key, u)) ||
        loads(u)[key] ||
        (w.ammunition && !remaining(s, w.ammunition.id, u))
      )
        continue
      add(a.id, a.name + ' · ' + a.rating + '%')
    }
    if (u.follow && f.bonus === pc) {
      const chain = u.follow
      const rapid = actions(s).attacks.find((a) => a.id === chain)?.ranged
      const attacks = opts
        .filter((a) => a.key === chain || (!rapid && a.key === 'weapon-unarmed'))
        .map((a) => ({ ...a, label: (rapid ? 'Rapid Shot' : 'Mayhem') + ' · ' + a.label }))
      return [...attacks, { key: 'decline', label: 'Decline extra attack' }]
    }
    if (!solo && !heldNpc && !captive(f, r, foe)) add('restrain', 'Restrain · Strength')
    if (!solo && !ambushing(f)) add('escape', 'Escape pursuit · Agility')
    if (u.thrown?.some((id) => !u.broken.includes(id))) add('retrieve', 'Recover a thrown weapon')
    for (const e of s.effects)
      if (e.id === 'keenness' && e.thrown && !u.broken.includes(weaponKey(e.item)))
        add('retrieve-' + e.item, 'Recover enchanted ' + e.item)
    Object.entries(loads(u)).forEach(([id, left], i) =>
      add(i ? 'reload-' + id : 'reload', 'Reload ' + id + ' · ' + left + ' left'),
    )
    if (!solo && learnedBlasts(s).length)
      for (const [key, b] of Object.entries(blasts)) add(key, b.label)
    for (const held of s.prepared) {
      const sp = spellsOf(s).find((p) => p.id === held.id)
      if (sp) add('cancel-' + sp.id, 'Cancel prepared ' + sp.name)
    }
    if (Object.keys(r.pc).some((k) => k !== pc && side(f, r, k) === side(f, r, pc))) {
      add('aid', 'First aid · Lore')
      if (trait(s, 'Stitches')) add('aid-craft', 'First aid · Craft (Stitches)')
    }
    add('task', 'Test a skill')
    for (const sp of actions(s).specials.filter((a) => a.daily && !s.dailyUses?.includes(a.daily)))
      add(sp.id, sp.name)
    add('sprint', 'Sprint · move on the map')
    add('pass', 'Move, ready or other action')
    if (gifted(s) && spellsOf(s).length) add('spell', 'Record a manual spell ruling')
  }
  return opts
}

export function preview(f: Fight, r: Roster, m: Move) {
  const { pc, foe, action } = m,
    s = r.pc[pc],
    n = r.npc[foe]
  const choice = options(f, r, pc, foe).find((o) => o.key === action)
  if (
    !choice &&
    (['take', 'defend'].includes(action) || action?.startsWith('riposte-')) &&
    attacksFull(f, r, pc)
  )
    throw Error('This soldier has already faced the required attacks this round.')
  if (!choice) throw Error('Choose an available action for this turn.')
  let attack = actions(s).attacks.find((a) => a.id === action)
  const arm = n
    ? combatArms(n, unit(f, foe).unhorsed)[m.arm]
    : { name: '', hit: 0, crit: 0, range: 0, reload: 0, pierce: false, notes: '' }
  if (
    !arm ||
    !Number.isInteger(m.arm) ||
    !Number.isInteger(m.adjust) ||
    Math.abs(m.adjust) > 3 ||
    !Number.isFinite(m.distance) ||
    m.distance < 0
  )
    throw Error('Check the weapon and circumstances.')
  const riposte = action.startsWith('riposte-')
    ? actions(s).attacks.find((a) => 'riposte-' + a.id === action)
    : undefined
  const defending = action === 'defend' || action === 'take' || !!riposte
  const grappling = ['restrain', 'npc-restrain', 'thrash', 'npc-thrash'].includes(action)
  const opening = ambushing(f)
  const restrained = captor(f, r, pc)
  const enemyHeld = captor(f, r, foe)
  const reply = !!n && !opening && !enemyHeld && !captive(f, r, foe) && canRespond(unit(f, foe), n)
  const u = unit(f, pc),
    v = unit(f, foe)
  const aid = action === 'aid' || action === 'aid-craft'
  const spell = Object.hasOwn(blasts, action) ? blasts[action as keyof typeof blasts] : null
  let test: Test | undefined = attack ?? actions(s).specials.find((a) => a.daily && a.id === action)
  if (grappling || action === 'escape') {
    const skill = grappling ? 'strength' : 'agility'
    test = { id: action, skill, name: choice.label, rating: s.skills[skill].rating, detail: '' }
  }
  if (action === 'defend') test = actions(s).specials.find((a) => a.id === 'dodge')
  if (aid) {
    const skill = action === 'aid-craft' ? 'craft' : 'lore'
    test = { ...actions(s).checks.find((a) => a.id === skill)!, id: action }
  }
  if (action === 'task') {
    test = actions(s).checks.find((a) => a.id === (m.skill ?? 'agility'))
    if (!test) throw Error('Choose a skill.')
  }
  const following =
    u.follow && f.bonus === pc && attack ? (attack.ranged ? 'Rapid Shot' : 'Mayhem') : ''
  if (following && attack) test = { ...attack, risk: following }
  if (riposte) test = { ...riposte, risk: 'Riposte', weapon: undefined }
  if (action === 'resist-stun')
    test = {
      ...actions(s).checks.find((t) => t.skill === 'strength')!,
      id: action,
      risk: 'Resilient',
    }
  const original = test
  const feats =
    test && !aid
      ? techniques(s, test, true).filter(
          (k) => k !== 'Dual Weapons' || !!s.stock.length || !u.thrown?.includes('dagger'),
        )
      : []
  if (m.feat && !feats.includes(m.feat)) throw Error('This combat feat is unavailable.')
  if (test) test = technique(s, test, m.feat, true)
  if (attack) attack = test
  const fixed = test && (test.risk || test.take || requiredRisk(s, test))
  const reasons: string[] = [],
    errors: string[] = []
  if (action === 'task' && test) {
    errors.push(...physicalLimits(s, test))
    if (activeInjuries(s).includes('Head') && ['lore', 'alertness'].includes(test.skill))
      reasons.push('Head injury prevents reading and standing watch.')
  }
  const factors = test ? traitFactors(s, original ?? test, m.context) : { plus: [], minus: [] }
  const plus: string[] = [...factors.plus],
    minus = test ? [...snags(s, test.skill, true), ...factors.minus] : []
  if (test && s.battleEdge) plus.push('Company victory')
  if (test && test.skill !== 'luck' && s.approach)
    (s.approach.carry > 0 ? plus : minus).push('Previous approach')
  if (action === 'resist-stun' && s.magnitude) plus.push('Magnitude')
  if (action === 'sprint') {
    const limit = movementLimit(s, 'sprint')
    if (limit) errors.push(limit)
    reasons.push(
      'Move the token up to about 30 yards on foot or 60 mounted. Confirm the path with the GM.',
    )
  }
  if (action === 'escape') {
    if (n && has(n, 'Hunter')) minus.push('Hunter')
    reasons.push('Success · withdraw to Reserve. Failure · remain in the fight.')
  }
  if (grappling) {
    if ((action === 'restrain' || action === 'npc-restrain') && m.distance > 10)
      errors.push('Move into fighting range to restrain.')
    if (action === 'restrain' && usableArms(s) <= Number(usesShield(s)))
      errors.push('Free a hand to restrain the opponent.')
    if (action === 'thrash' && restrained !== foe) errors.push('Select the captor to thrash free.')
    reasons.push(
      action === 'thrash'
        ? 'Success breaks the hold.'
        : action === 'npc-thrash'
          ? 'Failure frees the captive.'
          : action === 'npc-restrain'
            ? 'Failure leaves you restrained.'
            : 'Success restrains the target until released or free.',
    )
  }
  if (attack && opening) plus.push('Ambush')
  if (defending && opening) minus.push('Surprised')
  if (attack && enemyHeld) plus.push('Restrained target')
  if (defending && restrained) minus.push('Restrained')
  const reach = forceRange(s, attack?.weapon?.ammunition?.id)
  if (reach) {
    if (m.distance <= reach) plus.push('Force')
    else
      reasons.push('Beyond Force range · ' + reach + ' yd. Firing still spends the enchanted shot.')
  }
  const impaired = !!(
    n &&
    (n.exhausted ||
      n.sick ||
      enchant(n, 'affliction') ||
      enchant(n, 'light-talent')?.amount ||
      enchant(n, 'illusion')?.note === 'Overwhelming')
  )
  if ((attack || defending) && impaired) plus.push('Impaired opponent')
  // A soldier's own Edge (a shield, for example) is not an enemy Snag.
  const enemyShotBlocked =
    defending && !!(impaired || m.enemySnag || (arm.range && m.distance > arm.range))
  if (test?.risk === 'Specialist' && !plus.includes('Specialist')) plus.push('Specialist')
  const distant = !!(attack?.ranged && m.distance > 10 && trait(s, 'Bad Sight'))
  if (distant && !minus.includes('Bad Sight')) minus.push('Bad Sight')
  if (attack && trait(s, 'Green')) minus.push('Green')
  if (fixed) reasons.push(fixed + ' · Risk 1 stress.')
  if (test?.risk && s.stress >= 4) errors.push('Cannot risk stress while Broken.')
  if (riposte && m.distance > 10) errors.push('Riposte needs an attacker in fighting range.')
  if (test?.daily) {
    const group = m.recipients ?? []
    if (
      !Array.isArray(group) ||
      !group.length ||
      new Set(group).size !== group.length ||
      group.some(
        (k) => !Object.hasOwn(r.pc, k) || side(f, r, k) !== side(f, r, pc) || !able(r.pc[k]),
      )
    )
      errors.push('Select eligible participants on the same side.')
    reasons.push('Once per day. Each eligible participant relieves 1 stress on success.')
    if (test.daily === 'Cook') reasons.push('Confirm supplies are available.')
  }
  if (action === 'task' && test) reasons.push('Skill · ' + test.name)
  if (m.feat === 'Dual Weapons') reasons.push('Confirm a light off-hand weapon is ready.')
  if (m.trueName && (attack || defending))
    reasons.push('True name · +2 damage, bypass the named sorcerer’s spells.')
  if (attack?.extraDamage) reasons.push('+1 damage on a hit.')
  if (m.feat === 'Nimble')
    reasons.push('Succeed within Agility to reduce hits by one until your next action.')
  let name = choice.label
  if (aid) {
    const patient = r.pc[m.patient]
    if (
      !patient ||
      side(f, r, m.patient) !== side(f, r, pc) ||
      m.patient === pc ||
      patient.damage < 2 ||
      patient.damage > 4 ||
      patient.treated
    )
      errors.push('Choose another untreated Wounded, Maimed or Dying soldier.')
    if (patient && dyingComplete(patient)) errors.push(confirmDying)
    if (patient?.late && patient.infection)
      reasons.push('One hour has passed. Infection will remain.')
    reasons.push('Costs the medic 1 stress. Mark Treated even on a miss.')
    if (m.distance > 1.5) reasons.push('Move into reach of the patient before treating.')
  }
  let called = !!(attack || defending) && m.stance === 'called'
  const careful = !!attack && m.stance === 'careful'
  const momentum =
    !trait(s, 'Reluctant') && (side(f, r, pc) === 'company' ? f.momentum : f.otherMomentum)
  const bonus = attack && momentum && m.momentum === 'damage' ? 1 : 0
  const enemyShield =
    !!n && !opening && !enemyHeld && n.damage !== 1 && !heldFast(n) && has(n, 'Shield')
  if (attack || defending) {
    if (has(n, 'Green')) plus.push('Green')
    if (defending && has(n, 'Wary')) plus.push('Wary')
    if (defending && has(n, 'Overpowering')) minus.push('Overpowering')
    if (
      usesShield(s) &&
      !restrained &&
      !(defending && opening) &&
      s.damage !== 1 &&
      !attack?.ranged &&
      (!attack || attack.weapon?.id === 'unarmed' || usableArms(s) >= 2)
    )
      plus.push('Shield')
    if (attack && enemyShield) minus.push('Enemy shield')
    if (attack && momentum && !bonus) plus.push('Momentum')
    const short = quality(arm.name.toLowerCase().replaceAll(' ', '-'), 'Short')
    if (attack?.weapon?.id === 'unarmed' && arm.name !== 'Unarmed') minus.push('Unarmed')
    if (
      attack &&
      !attack.ranged &&
      quality(attack.weapon?.id, 'Short') &&
      !short &&
      !['Fangs', 'Claws', 'Unarmed'].includes(arm.name)
    )
      minus.push('Short')
    if (
      attack &&
      !attack.ranged &&
      short &&
      attack.weapon?.id !== 'unarmed' &&
      !quality(attack.weapon?.id, 'Short')
    )
      plus.push('Longer weapon')
    const ranges = attack?.ranged ? attack.detail.match(/^(\d+)(?:\/(\d+))?/) : null
    const base = attack?.ranged ? Number(ranges?.[1] ?? 10) : defending ? arm.range : 0
    const max = attack?.ranged ? Number(ranges?.[2] ?? base) : base ? base * 3 : 0
    if (base && m.distance > max) errors.push('Outside maximum range. Move the token first.')
    else if (base && m.distance > base) (defending ? plus : minus).push('Long range')
    if (!base && m.distance > 10) errors.push('Beyond fighting range. Move the token first.')
    if (defending && !opening && v.reload && arm.reload)
      errors.push('Reload or choose another weapon.')
    if (attack) errors.push(...physicalLimits(s, attack))
    if (defending && m.enemySnag) plus.push('Enemy Snag')
    if (called && defending) {
      if (enemyShotBlocked) {
        called = false
        errors.push('An enemy called shot requires no existing Snag.')
      } else plus.push('Enemy called shot')
    }
    if (attack && !attack.ranged && reply && arm.range)
      errors.push('Select a melee counter weapon.')
  }
  if (m.adjust) (m.adjust > 0 ? plus : minus).push(...Array(Math.abs(m.adjust)).fill('GM'))
  if ((attack || defending) && has(n, 'Canny') && plus.length) {
    plus.pop()
    reasons.push('Canny cancels one Edge.')
  }
  if (called && attack) {
    if (minus.length) {
      called = false
      errors.push('A called shot requires no existing Snag.')
    } else minus.push('Called shot')
  }
  if (test) {
    if (plus.length) reasons.push('Edge · ' + plus.join(', '))
    if (minus.length) reasons.push('Snag · ' + minus.join(', '))
  }
  let net = plus.length - minus.length
  let mode: Mode =
    net < 0
      ? m.pay && canRoll(s, 'pay', net) && !aid && !fixed
        ? 'pay'
        : 'snag'
      : net >= 3
        ? 'free'
        : net > 0 &&
            (m.edge || fixed === 'Specialist') &&
            canRoll(s, 'edge') &&
            !aid &&
            (!fixed || fixed === 'Specialist')
          ? 'edge'
          : 'normal'
  let magic: Request | undefined
  if (action.startsWith('cancel-')) {
    magic = { action: 'cancel', id: action.slice('cancel-'.length), choices: basic }
    reasons.push(
      'Spend one action to cancel the preparation.' + (s.focus.id ? ' End concentration.' : ''),
    )
  }
  if (spell) {
    if (s.field === 'unstable')
      errors.push('Use Cast from Spells to pay the field cost and assign the bonus on an odd roll.')
    const learned = learnedBlasts(s)
    const selected =
      m.blastId === undefined
        ? (learned.find((sp) => !s.spent.includes(sp.id)) ?? learned[0])
        : learned.find((sp) => sp.id === m.blastId)
    if (!selected) throw Error('Choose a learned Blast energy.')
    const { id } = selected
    try {
      dampened(spellAreas(r, id), m.sourceArea)
    } catch (err) {
      errors.push((err as Error).message)
    }
    name = spell.label.replace('Blast', selected.name)
    magic = {
      action: 'cast',
      id,
      choices: {
        ...basic,
        target: foe,
        pressure: m.pressure,
        sourceArea: m.sourceArea,
        ingredient: spell.hit > 1,
        exertion: spell.hit === 3 || spell.range === 20,
        spend: { damage: spell.hit - 1, range: spell.range === 20 ? 1 : 0 },
      },
    }
    if (m.distance > spell.range)
      errors.push('Beyond spell range. Move closer or extend the Blast.')
    try {
      const control = spellPlan(s, id, magic.choices)
      if (control.test) {
        net = control.net
        if (control.advantages.length) reasons.push('Edge · ' + control.advantages.join(', '))
        if (control.causes.length) reasons.push('Snag · ' + control.causes.join(', '))
        if (m.pay && control.options.includes('pay')) magic.choices.mode = 'pay'
        else if (!m.edge && control.options.includes('normal')) magic.choices.mode = 'normal'
      }
      ;({ test, mode } = magicTest(s, magic))
    } catch (e) {
      errors.push((e as Error).message)
    }
    reasons.push(
      'Ignores armour.' +
        (magic.choices.ingredient ? ' Spend ingredient.' : '') +
        (magic.choices.exertion ? ' Risk 1 stress.' : ''),
    )
  }
  const w = attack?.weapon
  const pierce =
    !!w && (called || quality(w.id, 'Piercing') || (quality(w.id, 'Piercing with Edge') && net > 0))
  if (m.hook && (!quality(w?.id, 'Hooked') || v.unhorsed))
    errors.push('Choose a hooked weapon and a mounted foe.')
  if (m.hook) reasons.push('Hooked · pull the rider down and limit the hit to Stunned.')
  if (w && quality(w.id, 'Mounted')) reasons.push('Mounted only. On foot choose Lance (afoot).')
  if (called && quality(w?.id, 'Precise')) reasons.push('Precise · another +1 damage.')
  if (w?.ammunition)
    reasons.push(w.ammunition.name + ' · ' + remaining(s, w.ammunition.id, u) + ' available.')
  if (w && reloadTime(w.id)) {
    const left = reloadTime(w.id) - Number(m.feat === 'Rapid Reload')
    reasons.push(
      left
        ? 'Reload · ' + left + (left === 1 ? ' action' : ' actions') + ' after firing.'
        : 'No reload action after this shot.',
    )
  }
  if ((defending || (attack && !attack.ranged && reply)) && wornArmour(s))
    reasons.push(
      'Your armour · ' +
        wornName(s) +
        (wornArmour(s)?.id === 'light-armour' ? ' · protects on odd rolls only.' : ''),
    )
  const striking = w ?? riposte?.weapon
  const attackBonus =
    bonus +
    Number(opening && !!attack) +
    (attack?.extraDamage ?? 0) +
    (attack && m.trueName ? 2 : 0) +
    Number(called) +
    Number(called && quality(w?.id, 'Precise')) +
    Number(enemyShield)
  // A Riposte uses the defence roll. Only the weapon and ongoing stance carry over.
  const inflict = (critical: boolean) =>
    damage.indexOf((critical ? striking?.critical : striking?.damage) ?? '') +
    keen(s, striking?.ammunition?.id ?? striking?.id ?? '') +
    (riposte ? Number(has(n, 'Shield')) - Number(u.careful) : attackBonus - Number(careful))
  const incomingStep = (critical: boolean) =>
    (critical ? arm.crit : arm.hit) +
    Number(opening && defending) +
    (defending && m.trueName ? 2 : 0) +
    (n ? keen(n, profileFor(n).weapons[m.arm].name) : 0) +
    Number(defending && called) -
    Number(defending ? u.careful : careful) -
    Number(defending && !!u.nimble)
  const enemyPierce = !!(arm.pierce || (defending && called) || (arm.name === 'Spear' && net < 0))
  const victim =
    n && m.trueName && attack
      ? { ...n, effects: n.effects?.filter((e) => e.source !== (r.refs?.[foe] ?? foe)) }
      : n
  const strikeTarget = (value: number, piercing: boolean) => {
    const next = strike(victim, value, piercing, !!attack && called)
    return m.hook ? Math.min(next, Math.max(1, victim.damage)) : next
  }
  const prediction = (critical: boolean) => {
    const next = strikeTarget(inflict(critical), pierce)
    return next === n.damage ? 'Stopped' : damage[next]
  }
  const impact = attack ? { hit: prediction(false), critical: prediction(true) } : undefined
  if (attack && impact) {
    if (reply && !attack.ranged && attacksFull(f, r, pc))
      reasons.push(
        'Already faced all required attacks. A miss still triggers the automatic melee counter (p. 14).',
      )
    if (pierce) reasons.push('Piercing.')
    reasons.push(
      !reply
        ? opening
          ? 'Ambush · +1 damage and no reply.'
          : 'Miss · no reply available.'
        : attack.ranged
          ? 'Miss · immediate enemy response.'
          : 'Miss · automatic ' + arm.name.toLowerCase() + ' hit. No dodge.',
    )
  }
  if (defending)
    reasons.push(
      arm.name +
        ' · ' +
        damage[arm.hit] +
        ' / ' +
        damage[arm.crit] +
        (opening ? ' · Ambush +1 damage' : '') +
        (arm.ignoreArmour ? ' · Ignores armour' : enemyPierce ? ' · Piercing' : '') +
        (u.careful ? ' · Careful −1' : '') +
        (u.nimble ? ' · Nimble −1' : ''),
    )
  return {
    name,
    impact,
    // The GM confirms special inscriptions and any nonstandard counter weapon.
    standardAttack:
      !!attack && !m.trueName && m.arm === combatArms(n, v.unhorsed).findIndex((a) => !a.range),
    victim,
    strikeTarget,
    grappling,
    reply,
    called,
    enemyShotBlocked,
    test,
    mode,
    errors,
    reasons,
    feats,
    fixed,
    riposte,
    following,
    situations: original
      ? circumstances(s, original).filter((x) => !distant || x.name !== 'Bad Sight')
      : [],
    net,
    magic,
    spell,
    aid,
    momentum,
    attack,
    defending,
    arm,
    pierce,
    inflict,
    incomingStep,
    enemyPierce,
    careful,
  }
}

type Updates = Record<string, Patch & Partial<Enemy>>
export type Result = {
  approach?: Live['approach']
  fight: Fight
  changes: Updates
  title: string
  outcome: string
  lines: string[]
  offer: boolean
}
const clamp = (n: number) => Math.min(5, Math.max(0, n))
function spendGuard(f: Fight, r: Roster, id: string, attack: boolean, t: ReturnType<typeof turn>) {
  const key = side(f, r, id) === 'company' ? 'alliedGuards' : 'guards'
  f[key] = t[key] - Number(has(r.npc[id], 'Guarded') && attack)
}
// A fall can also send an Unsteady ally running. Each retreat can dislodge
// another Fearful ally. Only active NPCs on the same side are eligible.
function morale(f: Fight, r: Roster, id: string, changes: Updates, lines: string[], fell: boolean) {
  const team = side(f, r, id)
  const flee = (trait: 'Unsteady' | 'Fearful') => {
    const ally = Object.keys(r.npc).find(
      (k) =>
        k !== id &&
        side(f, r, k) === team &&
        !out({ ...r.npc[k], ...changes[k] }) &&
        !captor(f, r, k) &&
        has(r.npc[k], trait),
    )
    if (!ally) return false
    changes[ally] = { ...changes[ally], retreated: true }
    lines.push(trait + ' · ' + r.names[ally] + ' retreats.')
    return true
  }
  if (fell) flee('Unsteady')
  while (flee('Fearful')) {
    /* resolve each retreat once */
  }
}
// Resolve all victims first. A second casualty in the same area cannot also flee.
export function resolveFalls(f: Fight, r: Roster, changes: Updates, lines: string[]) {
  clearRestraints(f, r, changes)
  for (const [k, patch] of Object.entries(changes)) {
    const n = r.npc[k]
    if (patch.damage === undefined || !active(side(f, r, k))) continue
    const fell = n
      ? !out(n) && down({ ...n, damage: patch.damage })
      : r.pc[k]?.damage < 4 && patch.damage >= 4
    if (fell) {
      const flee = !!n?.withdrawWounded && patch.damage === 2
      if (flee) patch.retreated = true
      lines.push(r.names[k] + (flee ? ' retreats wounded.' : ' is out of the fight.'))
      morale(f, r, k, changes, lines, !flee)
    }
  }
  clearRestraints(f, r, changes)
}
export function skip(f: Fight, k: string) {
  const u = unit(f, k)
  if (f.bonus === k) f.bonus = ''
  else if (u.spent) u.skip = true
  else u.spent = true
  if (f.pending === k) f.pending = ''
}
export function spellWound(
  f: Fight,
  r: Roster,
  k: string,
  hit: number,
  changes: Updates,
  lines: string[],
  combat: boolean,
) {
  const patch = changes[k] ?? {}
  const n = r.npc[k]
  if (n) {
    const target = { ...n, ...patch }
    const next = strike(target, hit, true, true)
    if (next === target.damage) {
      lines.push(r.names[k] + ' · hit stopped')
      return
    }
    changes[k] = { ...patch, damage: next, ...(n.magicFocus ? { magicFocus: '' } : {}) }
    if (combat) skip(f, k)
    lines.push(r.names[k] + ' · ' + damage[next])
  } else {
    const target = { ...r.pc[k], ...patch }
    const h = incoming(target, hit, true, undefined, true)
    if (!h.after) return
    changes[k] = { ...patch, ...interrupt(target, h.changes) }
    // Stunned already requires Skip (or Resilient) on the next available action.
    // Spending it immediately as well would make a ready soldier lose two turns.
    if (combat && h.next > 1 && h.next < 4) {
      skip(f, k)
      const u = unit(f, k)
      u.seenWounds = h.changes.woundCount ?? target.woundCount
      u.fieldWound = false
      if (h.changes.actionOwed && !u.skip) changes[k].actionOwed = false
    }
    if (h.next !== target.damage && (h.next === 3 || h.next === 4))
      lines.push('Resolve the hit location on Wounds.')
    const unchanged = h.next === target.damage ? damage[h.after] + ' hit · remains ' : ''
    lines.push(r.names[k] + ' · ' + unchanged + damage[h.next])
  }
}
// The board shortcuts, prepared releases and the full planner share this resolution.
export function spellAreas(r: Roster, spell: string) {
  return dampeningAreas(
    [...Object.values(r.pc), ...Object.values(r.npc)],
    spell === 'fire-talent' ? 'fire' : spell.slice('blast-'.length),
  )
}
export function applyBlast(
  f: Fight,
  r: Roster,
  caster: string,
  id: string,
  spell: string,
  c: Choices,
  power: number,
  changes: Updates,
  lines: string[],
  combat: boolean,
) {
  const target = { ...(r.pc[id] ?? r.npc[id]), ...changes[id] }
  const reduction = spellReduction(target, power, caster === id, c.taglock && c.tag === id)
  const label = r.names[id] + ' · '
  if (reduction === null) {
    lines.push(label + 'resisted')
    return
  }
  if (dampened(spellAreas(r, spell), c.sourceArea)) {
    lines.push(label + 'energy dampened · ' + spellAreas(r, spell).get(c.sourceArea!))
    return
  }
  if (reduction)
    lines.push(
      label + 'Resistance removes ' + reduction + ' points · check secondary effects with GM.',
    )
  const steps = c.spend.damage ?? 0
  const points = steps > 4 ? 4 + 2 * (steps - 4) : steps
  spellWound(f, r, id, 1 + Math.min(4, Math.max(0, points - reduction)), changes, lines, combat)
}
export function resolve(
  f: Fight,
  r: Roster,
  m: Move,
  dice: number[] = [],
  rescue = false,
  first?: number[],
): Result {
  requireOpening(f, r)
  const p = preview(f, r, m)
  if (first && p.aid && r.pc[m.pc].stress > 0) throw Error('First aid already costs 1 stress.')
  if (p.errors.length) throw Error(p.errors.join(' '))
  if (!p.test && dice.length) throw Error('No dice required.')
  const { pc, foe, action } = m,
    s = r.pc[pc],
    n = r.npc[foe],
    t = turn(f, r)
  const fight = structuredClone(f)
  fight.opening ||= 'checked'
  const u = unit(fight, pc),
    v = unit(fight, foe)
  const changes: Updates = {}
  const lines: string[] = []
  const magic = p.magic && resolveMagic(s, p.magic, dice, rescue, first)
  const roll = !magic && p.test ? resolveTest(s, p.test, p.mode, dice, p.net, first) : null
  if (first && !magic)
    lines.push('Stubborn · ' + first.join(', ') + ' failed. Retried for 1 stress.')
  if (p.fixed) lines.push(p.fixed + ' · Risk 1 stress.')
  if (roll) lines.push(...p.reasons.filter((x) => x.startsWith('Snag ·') || x.startsWith('Edge ·')))
  if (roll)
    lines.push(
      p.test!.name +
        ' ' +
        p.test!.rating +
        '% · ' +
        modes[p.mode] +
        ' · ' +
        dice.join(', ') +
        (dice.length > 1 ? ' → ' + dice[roll.kept] : ''),
    )
  let outcome = magic?.outcome ?? roll?.outcome ?? p.name
  const companySide = side(f, r, pc) === 'company'
  if (companySide && p.attack && roll) countAttack(fight, roll.ok)
  if (fight.war && companySide && !ambushing(f)) {
    if (p.attack && roll) noteAttack(u, roll.ok)
    if (p.defending || (p.attack && !p.attack.ranged && !roll?.ok && p.reply))
      u.attacksFaced = (u.attacksFaced ?? 0) + 1
  }
  const momentumKey = companySide ? 'momentum' : 'otherMomentum'
  const subject = t.reacting ? r.names[foe] : r.names[pc]
  const target = p.aid ? r.names[m.patient] : t.reacting ? r.names[pc] : r.names[foe]
  const title =
    subject +
    (p.attack || p.defending || p.grappling || p.spell || p.aid ? ' → ' + target : '') +
    ' · ' +
    (p.attack?.name ?? p.name)
  const endsFocus = t.reacting
    ? action === 'defend' || !!p.riposte || p.grappling
    : action !== 'spell' && action !== 'decline'
  const patch = magic?.changes ?? (endsFocus ? interrupt(s, roll?.changes ?? {}) : {})
  if (!t.reacting && action !== 'decline') Object.assign(patch, endBoost(s))
  if (Object.keys(patch).length) changes[pc] = patch
  if (!magic && endsFocus && s.focus.id) lines.push('Concentration ends.')
  if (roll?.changes['skills.' + p.test!.skill + '.advancement'])
    lines.push('Mark ' + p.test!.skill + ' for advancement.')
  if (roll?.critical)
    lines.push(
      roll.ok
        ? 'GM · Relieve 1 stress if danger fell and the soldier is not Sick.'
        : 'GM · Add 1 stress if danger increased.',
    )
  if (magic) lines.push(...magic.lines)
  function wound(critical: boolean) {
    const harm = incoming(
      {
        ...s,
        stress: patch.stress ?? s.stress,
        effects:
          m.trueName && p.defending
            ? s.effects.filter((e) => e.source !== (r.refs?.[pc] ?? pc))
            : (patch.effects ?? s.effects),
      },
      clamp(p.incomingStep(critical)),
      p.enemyPierce,
      roll ? dice[roll.kept] : m.odd ? 1 : 2,
      p.arm.ignoreArmour || (p.defending && p.called),
    )
    if (!harm.after) {
      lines.push('Armour stops the hit.')
      return
    }
    if (action === 'take' && s.focus.id) {
      Object.assign(patch, interrupt(s, harm.changes))
      lines.push('Damage ends concentration.')
    } else Object.assign(patch, harm.changes)
    if (harm.changes.woundCount !== undefined) u.seenWounds = harm.changes.woundCount
    if (harm.next > 0 && harm.next < 4) {
      u.skip = true
      u.fieldWound = false
    }
    if (harm.next >= 3 && harm.next <= 4 && harm.changes.damage && roll) {
      const where = location(dice[roll.kept])
      patch.injuries = Array.from(new Set([...activeInjuries(s), where]))
      lines.push(
        'Location · ' +
          where +
          (where === 'Head' ? ' · Unconscious. GM decides when they wake.' : ''),
      )
      if (where === 'Head') {
        patch.unconscious = true
        patch.prepared = []
      }
    }
    if (harm.next >= 3 && harm.next <= 4 && harm.changes.damage && !roll)
      lines.push('No defence roll. Determine the hit location on the Wounds sheet.')
    if (harm.next === 5) patch.prepared = []
    changes[pc] = patch
    const unchanged = harm.next === s.damage ? damage[harm.after] + ' hit · remains ' : ''
    lines.push(r.names[pc] + ' · ' + unchanged + damage[harm.next] + ' after ' + p.arm.name + '.')
  }

  function hit(value: number, piercing: boolean) {
    const next = p.strikeTarget(value, piercing)
    if (m.hook) {
      v.unhorsed = true
      lines.push('Hooked · ' + r.names[foe] + ' pulled from horseback.')
    }
    if (next !== n.damage)
      changes[foe] = { damage: next, ...(n.magicFocus ? { magicFocus: '' } : {}) }
    if (next === 1 && !n.damage && v.spent) v.skip = true
    v.spent = true
    lines.push(
      r.names[foe] +
        ' · ' +
        (next === n.damage ? 'Hit stopped' : damage[next]) +
        ' · action spent.',
    )
  }

  const use = (name: string) => {
    u.used = [...(u.used ?? []), name]
  }
  if (!t.reacting && action !== 'decline') u.nimble = false
  if (p.test?.risk === 'Nimble' && roll?.ok && dice[roll.kept] <= s.skills.agility.rating) {
    u.nimble = true
    lines.push('Nimble · Reduce incoming damage by 1 until the next action.')
  }
  if (t.reacting) {
    fight.pending = ''
    v.spent = true
    if (t.volley) u.spent = true
    else if (t.phase === 'Enemies')
      spendGuard(fight, r, foe, p.defending || action === 'npc-restrain', t)
    if (action === 'npc-restrain' && !roll?.ok) {
      u.heldBy = foe
      lines.push(r.names[pc] + ' restrained by ' + r.names[foe] + '.')
    }
    if (action === 'npc-thrash' && !roll?.ok) {
      delete v.heldBy
      lines.push(r.names[foe] + ' breaks free.')
    }
    if (action === 'reload') v.reload--
    if (n.magicFocus) changes[foe] = { ...changes[foe], magicFocus: '' }
    if (p.defending) {
      v.reload = p.arm.reload || v.reload
      if (p.riposte) use('Riposte')
      if (roll?.ok) {
        if (p.riposte) {
          const w = p.riposte.weapon!
          hit(
            p.inflict(roll.critical),
            w.notes.includes('Piercing') && (!w.notes.includes('with Edge') || p.net > 0),
          )
          lines.push('Riposte · Hit with ' + w.name + '.')
        }
        fight[momentumKey] = true
        if (roll.critical && !ambushing(f)) {
          fight.bonus = pc
          lines.push('Take an immediate extra action.')
        }
        lines.push('Avoided the hit · Momentum.')
      } else wound(!!roll?.critical)
    }
  } else {
    if (t.phase === 'Extra action') fight.bonus = ''
    else u.spent = true
    if (action !== 'decline') u.careful = p.careful
    if (p.following) use(p.following)
    u.follow = ''
    if (action === 'resist-stun') {
      u.skip = false
      changes[pc] = { ...patch, damage: 0 }
      if (roll?.ok) {
        if (t.phase === 'Extra action') fight.bonus = pc
        else u.spent = false
        lines.push('Resilient · Act now.')
      } else lines.push('Lost the action. Stunned clears.')
    }
    if (action === 'restrain' && roll?.ok) {
      v.heldBy = pc
      lines.push(r.names[foe] + ' restrained by ' + r.names[pc] + '.')
    }
    if (action === 'release') {
      const id = captive(f, r, pc)!
      delete unit(fight, id).heldBy
      lines.push('Released ' + r.names[id] + '.')
    }
    if (action === 'thrash' && roll?.ok) {
      delete u.heldBy
      lines.push(r.names[pc] + ' breaks free.')
    }
    if (action === 'escape' && roll?.ok) {
      u.side = 'reserve'
      lines.push(r.names[pc] + ' escapes to Reserve.')
    }
    if (action === 'panic') changes[pc] = { ...patch, panic: false }
    if (action === 'skip') {
      u.skip = false
      u.fieldWound = false
      if (s.actionOwed) changes[pc] = { ...patch, actionOwed: false }
      u.seenWounds = s.woundCount ?? 0
      if (s.damage === 1) changes[pc] = { ...patch, damage: 0 }
    }
    if (action === 'reload' || action.startsWith('reload-')) reload(u, action)
    if (action.startsWith('retrieve-')) {
      const e = s.effects.find((e) => e.thrown && action === 'retrieve-' + e.item)!
      changes[pc] = { ...patch, ...recoverWeapon(s, e) }
      lines.push('Recovered enchanted ' + e.item + '.')
    }
    if (action === 'retrieve' && u.thrown) {
      const index = u.thrown.findIndex((id) => !u.broken.includes(id))
      const [id] = u.thrown.splice(index, 1)
      changes[pc] = { ...patch, ...quantity(s, id, remaining(s, id, unit(f, pc)) + 1) }
      lines.push('Recovered ' + id + '.')
    }
    if (p.attack && roll) {
      const weapon = p.attack.weapon!
      const key = weaponKey(weapon.id)
      fight[momentumKey] = roll.ok
      if (p.momentum)
        lines.push('Spent Momentum · ' + (m.momentum === 'edge' ? 'Edge' : '+1 damage'))
      const spendId =
        weapon.ammunition?.id ?? (p.attack.ranged && (roll.ok || !roll.critical) ? key : '')
      const left = spendId ? remaining(s, spendId, u) - 1 : 0
      if (spendId) {
        Object.assign(
          patch,
          weapon.ammunition
            ? spendShot({ ...s, ...patch }, spendId, left)
            : throwWeapon({ ...s, ...patch }, spendId, left),
        )
        changes[pc] = patch
        lines.push((weapon.ammunition?.name ?? weapon.name) + ' remaining · ' + left)
      }
      if (weapon.ammunition) u.shots++
      if (p.attack.ranged && !weapon.ammunition && (roll.ok || !roll.critical)) {
        if (!keen(s, key)) u.thrown = [...(u.thrown ?? []), key]
        lines.push(weapon.name + ' thrown. Recover it before reusing it.')
      }
      if (reloadTime(key) && (roll.ok || !roll.critical))
        load(u, key, reloadTime(key) - Number(p.test?.risk === 'Rapid Reload'))
      if (roll.ok) {
        if (companySide && attackGoal(fight)) fight.hits++
        hit(p.inflict(roll.critical), p.pierce)
        lines.push('Gain Momentum. ' + describe(fight))
        const again =
          p.attack.skill === 'shooting' && !reloadTime(key)
            ? 'Rapid Shot'
            : p.attack.skill === 'melee' && twoHanded(p.attack)
              ? 'Mayhem'
              : ''
        if (
          again &&
          !ambushing(f) &&
          trait(s, again) &&
          !u.used?.includes(again) &&
          (patch.stress ?? s.stress) < 4 &&
          (!p.attack.ranged || left > 0)
        ) {
          u.follow = action
          fight.bonus = pc
          lines.push(again + ' · Choose another attack or decline.')
        }
      } else {
        if (roll.critical && p.attack.ranged) {
          u.broken.push(key)
          lines.push(weapon.name + ' lost for this fight.')
        }
        if (p.reply) {
          if (p.attack.ranged) {
            fight.pending = foe
            lines.push('Resolve ' + r.names[foe] + '’s action now.')
          } else {
            v.spent = true
            if (n.magicFocus) changes[foe] = { ...changes[foe], magicFocus: '' }
            lines.push('Automatic counterattack. No dodge.')
            wound(roll.critical)
          }
        } else lines.push('No response · foe cannot act.')
      }
    }
    if (magic && p.spell) {
      if (magic.awry) lines.push('GM resolves the miscast. No automatic hit.')
      else {
        const { id, choices } = p.magic!
        applyBlast(
          fight,
          r,
          pc,
          foe,
          id,
          choices,
          choices.spend.damage + choices.spend.range,
          changes,
          lines,
          true,
        )
        if (changes[foe]?.damage !== undefined)
          lines.push('GM may award an objective success for magic.')
      }
    }
    if (p.test?.daily && roll) {
      lines.push('Participants · ' + m.recipients!.map((k) => r.names[k]).join(', '))
      if (roll.ok)
        for (const k of m.recipients!) {
          const patient = r.pc[k]
          const stress = changes[k]?.stress ?? patient.stress
          if (!sick(patient) && stress > patient.stressFloor && stress < 5) {
            changes[k] = { ...changes[k], stress: relieveStress(patient, stress) }
            lines.push(r.names[k] + ' · Relieve 1 stress.')
          }
        }
    }
    if (p.aid && roll) {
      const a = r.pc[m.patient]
      lines.push('Patient · ' + r.names[m.patient] + ' · ' + m.distance + ' yd')
      patch.stress = Math.max(
        s.stress >= 4 ? s.stress : 0,
        Math.min(4, (patch.stress ?? s.stress) + 1),
      )
      changes[pc] = patch
      const patient = firstAid(a, roll)
      if (patient.damage === 0) {
        unit(fight, m.patient).skip = false
        unit(fight, m.patient).fieldWound = false
        unit(fight, m.patient).seenWounds = a.woundCount ?? 0
      }
      if (patient.scarPending)
        lines.push('Stabilised at Maimed. Resolve the lasting flaw under Care.')
      if (a.unconscious) lines.push('Still unconscious. The GM decides when they wake.')
      if (sick(a) && roll.ok && a.damage === 2 && roll.critical)
        lines.push('Sick · The patient remains Wounded.')
      changes[m.patient] = patient
      lines.push(
        'Patient treated.' +
          (roll.ok
            ? a.late
              ? ' Infection remains.'
              : ' Infection cleared.'
            : roll.critical
              ? ' Patient is Sick.'
              : ''),
      )
    }
  }
  if (!magic && changes[pc]?.stress !== undefined && changes[pc].stress !== s.stress)
    lines.push('Stress · ' + stresses[s.stress] + ' → ' + stresses[changes[pc].stress!])
  resolveFalls(fight, r, changes, lines)
  if (attackGoal(fight) && fight.hits >= fight.goal)
    lines.push('Objective achieved · ' + brief(fight).name)
  fight.revision++
  fight.last =
    title + (dice.length ? ' · ' + dice.join(' / ') : '') + (p.test || magic ? ' · ' + outcome : '')
  return {
    fight,
    changes,
    title,
    outcome,
    lines,
    offer: !!magic?.offer,
    approach: p.test && p.test.skill !== 'luck' ? s.approach : undefined,
  }
}

export function advance(f: Fight, r: Roster): Result {
  requireOpening(f, r)
  if (turn(f, r).phase !== 'Round over') throw Error('Resolve the remaining actions first.')
  const fight = structuredClone(f),
    changes: Updates = {}
  clearRestraints(fight, r)
  fight.opening = 'checked'
  if (!ambushing(f) && f.war && f.war.resolved !== f.round)
    throw Error('Resolve the Company round first.')
  if (fight.war) Object.assign(fight.war, { caster: '', power: 0, contribution: '' })
  const losses = settleRanks(fight)
  fight.attacks = { hit: 0, miss: 0 }
  fight.round++
  fight.revision++
  fight.guards = -1
  fight.alliedGuards = -1
  fight.bonus = fight.pending = ''
  for (const u of fight.units) {
    delete u.anchorReviews
    delete u.attackResult
    delete u.tally
    delete u.attacksFaced
    const expiry = tick(r.pc[u.id] ?? r.npc[u.id], 5)
    if (expiry.effects || expiry.anchors) changes[u.id] = expiry
    u.used = []
    u.follow = ''
    if (!active(side(f, r, u.id))) continue
    const n = r.npc[u.id]
    if (r.pc[u.id]?.unconscious && !u.spent) {
      u.skip = false
      u.seenWounds = r.pc[u.id].woundCount ?? 0
      u.fieldWound = false
      if (r.pc[u.id].actionOwed) changes[u.id] = { ...changes[u.id], actionOwed: false }
    }
    u.spent = !!n && u.skip
    if (n) {
      if (!n.retreated) delete u.pursued
      if (n.damage === 1 && !u.skip) changes[u.id] = { ...changes[u.id], damage: 0 }
      u.skip = false
    }
  }
  fight.last = (losses ? losses + ' · ' : '') + 'Round ' + fight.round + ' · ' + describe(fight)
  return {
    fight,
    changes,
    title: 'Round ' + fight.round,
    outcome: 'Soldiers act first',
    lines: [losses, describe(fight) + (fight.momentum ? ' Momentum carries over.' : '')].filter(
      Boolean,
    ),
    offer: false,
  }
}

// The book gives players the opposed rolls. For other pairings the GM records
// the table's ruling, including NPC-on-NPC losses, without inventing ratings.
export type Ruling = {
  actor: string
  target: string
  action: 'hold' | 'retreat' | 'hit' | 'miss' | 'reload'
  severity: number
  piercing: boolean
  bypass?: boolean
  odd?: boolean
}
export function referee(f: Fight, r: Roster, m: Ruling): Result {
  const t = turn(f, r),
    { actor, target, action } = m
  const eligible = t.reacting ? t.targets : t.pcs
  if (!eligible.includes(actor)) throw Error('Choose someone with an action this turn.')
  const fight = structuredClone(f),
    u = unit(fight, actor),
    changes: Updates = {}
  const labels = {
    hold: 'Move or hold',
    retreat: 'Retreat',
    hit: 'Hit',
    miss: 'Miss',
    reload: 'Reload',
  }
  fight.opening ||= 'checked'
  if ((captor(f, r, actor) || captive(f, r, actor)) && action !== 'hold')
    throw Error('Resolve the restraint first.')
  if (!Object.hasOwn(labels, action)) throw Error('Unknown ruling.')
  if (u.follow && f.bonus === actor) throw Error('Take or decline the extra attack first.')
  if (r.pc[actor] && losesAction(r.pc[actor], u)) throw Error('Resolve the lost action first.')
  const attack = action === 'hit' || action === 'miss'
  const npc = r.npc[actor]
  if (attack && attacksFull(f, r, target))
    throw Error('This soldier has already faced the required attacks this round.')
  if (attack && (!hostile(f, r, actor, target) || ![...t.company, ...t.foes].includes(target)))
    throw Error('Choose an active opponent.')
  if (t.volley) {
    if (!attack || !t.pcs.includes(target))
      throw Error('Resolve the attack on a surprised soldier.')
    unit(fight, target).spent = true
  } else if (npc && t.phase === 'Enemies') {
    if (attack && !t.attackers.includes(actor)) throw Error('No attacks remaining.')
    spendGuard(fight, r, actor, attack, t)
  }
  if (t.phase === 'Extra action') fight.bonus = ''
  else u.spent = true
  if (t.phase === 'Response') fight.pending = ''
  if (!npc) {
    u.careful = false
    u.nimble = false
    const patch = interrupt(r.pc[actor], endBoost(r.pc[actor]))
    if (Object.keys(patch).length) changes[actor] = patch
  }
  if (npc?.magicFocus) changes[actor] = { magicFocus: '' }
  if (action === 'reload') {
    if (!u.reload) throw Error('Already loaded.')
    if (npc) u.reload--
    else reload(u, 'reload')
  }
  const lines: string[] = []
  if (action === 'retreat') {
    if (npc) {
      changes[actor] = { ...changes[actor], retreated: true }
      morale(f, r, actor, changes, lines, false)
    } else u.side = 'reserve'
  }
  if (attack && !npc && side(f, r, actor) === 'company') countAttack(fight, action === 'hit')
  if (fight.war && attack && !ambushing(f)) {
    if (side(f, r, actor) === 'company' && !npc) noteAttack(u, action === 'hit')
    if (r.pc[target]) unit(fight, target).attacksFaced = (unit(fight, target).attacksFaced ?? 0) + 1
  }
  if (attack && !npc) {
    const key = side(f, r, actor) === 'company' ? 'momentum' : 'otherMomentum'
    fight[key] = action === 'hit'
    if (action === 'hit' && key === 'momentum' && attackGoal(f)) fight.hits++
  }
  if (action === 'hit') {
    const victim = unit(fight, target)
    if (!Number.isInteger(m.severity) || m.severity < 1 || m.severity > 5)
      throw Error('Choose damage.')
    const hit = m.severity + Number(ambushing(f))
    if (r.npc[target]) {
      const next = strike(r.npc[target], clamp(hit), m.piercing, m.bypass)
      if (next === 1 && victim.spent) victim.skip = true
      changes[target] = {
        damage: next,
        ...(r.npc[target].magicFocus && next !== r.npc[target].damage ? { magicFocus: '' } : {}),
      }
      victim.spent = true
    } else {
      const s = r.pc[target],
        h = incoming(s, clamp(hit), m.piercing, m.odd ? 1 : 2, m.bypass)
      if (h.after) {
        changes[target] = interrupt(s, h.changes)
        if (h.next < 4) {
          victim.skip = true
          victim.fieldWound = false
        }
        victim.seenWounds = h.changes.woundCount ?? s.woundCount
      }
    }
    lines.push(r.names[target] + ' · ' + damage[changes[target]?.damage ?? r.pc[target]?.damage])
  }
  resolveFalls(fight, r, changes, lines)
  const title = r.names[actor] + ' · ' + labels[action] + (attack ? ' → ' + r.names[target] : '')
  fight.last = [title, ...lines].join(' · ')
  fight.revision++
  return { fight, changes, title, outcome: labels[action], lines, offer: false }
}
