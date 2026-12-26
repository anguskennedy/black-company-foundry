import { cap, skills, type Skill } from '../src/rules/tables'
import { absorb, enchant, exposure, dampeningAreas, dampened } from './arcana'
import { fieldPlan, initialField, type Party } from './campaign'
import { wornArmour } from './equipment'
import {
  able,
  activeInjuries,
  damage,
  incoming,
  modes,
  resolveTest,
  stresses,
  movementLimit,
  location,
  type Movement,
  type Live,
} from './play'
import { interrupt, type Patch } from './sorcery'
import { circumstances, trait } from './traits'

export type Mission = {
  name: string
  goal: number
  progress: number
  approach: 'ordinary' | 'best' | 'worst'
  skill: Skill
}
export type RecordBook = {
  finds?: import('./stores').Find[]
  lastDeal?: number
  played?: import('./session').Played[]
  session?: import('./session').Session
  lastSession?: number
  grants?: { player: string; actor: string; before: number | null }[]
  revision: number
  duty: string[]
  objective: Mission | null
  carryRevision?: number
  carry: number
  history: string[]
}
export const approachFor = (book: RecordBook) =>
  book.carry ? { carry: book.carry, revision: book.carryRevision ?? book.revision } : undefined
export const newBook = (): RecordBook => ({
  revision: 0,
  duty: [],
  objective: null,
  carry: 0,
  history: [],
})
export function record(
  book: RecordBook,
  line: string,
  changes: Partial<RecordBook> = {},
): RecordBook {
  return { ...book, ...changes, revision: book.revision + 1, history: [...book.history, line] }
}
export function objective(book: RecordBook, name: string, goal: number) {
  if (book.objective) throw Error('Close the current objective first.')
  if (!name.trim() || name.length > 80 || !Number.isInteger(goal) || goal < 1 || goal > 999)
    throw Error('Enter an objective and a target from 1 to 999.')
  return record(book, 'Started · ' + name.trim() + ' · ' + goal + ' required', {
    objective: { name: name.trim(), goal, progress: 0, approach: 'ordinary', skill: 'stealth' },
  })
}
export function progress(book: RecordBook, change: 1 | -1 | 'abandon' | 'complete') {
  const o = book.objective
  if (!o) throw Error('No current objective.')
  if (change === 'abandon' || change === 'complete') {
    if (change === 'complete' && o.progress < o.goal)
      throw Error('Reach the target before completing the objective.')
    return record(
      book,
      (change === 'complete' ? 'Achieved' : 'Abandoned') +
        ' · ' +
        o.name +
        ' · ' +
        o.progress +
        '/' +
        o.goal,
      { objective: null },
    )
  }
  const n = o.progress + change
  if (![1, -1].includes(change) || n < 0 || n > o.goal) throw Error('Check progress.')
  return record(book, o.name + ' · ' + n + '/' + o.goal, { objective: { ...o, progress: n } })
}
export function approach(book: RecordBook, skill: Skill, how: Mission['approach']) {
  if (!book.objective || !skills.includes(skill) || !['best', 'worst', 'ordinary'].includes(how))
    throw Error('Choose an objective and skill.')
  return record(
    book,
    how === 'ordinary' ? 'Approach cleared' : cap(skill) + ' · ' + how + ' approach',
    { objective: { ...book.objective, skill, approach: how } },
  )
}
export const method = (skill: Skill) =>
  ['alertness', 'guile', 'lore', 'stealth'].includes(skill)
    ? 'Covert'
    : ['command', 'craft', 'insight', 'power'].includes(skill)
      ? 'Overt'
      : 'Forceful'
export const scope = (n: number) => (n === 1 ? 'Brief' : n <= 4 ? 'Extended' : 'Prolonged')
type Effect = { hit?: number; condition?: 'Exhausted' | 'Sick'; note?: string }
const wound = (hit: number): Effect => ({ hit })
const note = (text: string): Effect => ({ note: text })
const safe: Effect = {},
  tired: Effect = { condition: 'Exhausted' },
  sick: Effect = { condition: 'Sick' }
const ill = (hit: number): Effect => ({ condition: 'Sick', hit })
// Rows follow the four grades returned by grade(), from critical failure to critical success.
type Outcomes = [Effect, Effect, Effect, Effect]
const exposureRow: Outcomes = [ill(2), sick, tired, safe]
const fatigue: Outcomes = [sick, tired, safe, safe]
const impact = (level: number): Outcomes =>
  [level + 1, level, level - 1, level - 2].map((n) => wound(Math.min(5, n))) as Outcomes
type Danger = { name: string; skill: Skill; outcomes: Outcomes; other?: Skill; movement?: Movement }
const danger = (name: string, skill: Skill, outcomes: Outcomes, other?: Skill): Danger => ({
  name,
  skill,
  outcomes,
  other,
})
const move = (name: string, movement: Movement, skill: Skill): Danger => ({
  ...danger(name, skill, [
    note('Failed · GM rules on the danger'),
    note('Failed · GM rules on the danger'),
    note('Succeeded'),
    note('Succeeded'),
  ]),
  movement,
})
export const hazards: Record<string, Danger> = {
  march: danger('Forced march', 'strength', fatigue),
  patrol: danger('Patrol unfamiliar terrain', 'command', fatigue),
  fall10: danger('Fall 10 ft or from horseback', 'strength', impact(2)),
  fall20: danger('Fall 20 ft or falling rocks', 'strength', impact(3)),
  fall30: danger('Fall 30 ft', 'strength', impact(4)),
  fall40: danger('Fall 40 ft or more', 'strength', impact(5)),
  fire: danger('Minor fire', 'agility', impact(2)),
  major: danger('Major fire', 'agility', impact(3)),
  oil: danger('Engulfed in fire or burning oil', 'agility', impact(4)),
  poison: danger('Disease or poison', 'strength', exposureRow),
  exotic: danger('Expert or exotic poison', 'strength', [ill(3), ill(2), sick, tired]),
  deprivation: danger('Thirst, starvation or lack of sleep', 'strength', exposureRow),
  freezing: danger('Freezing', 'strength', exposureRow, 'lore'),
  drowning: danger('Drowning in a storm', 'strength', [wound(2), wound(1), safe, safe]),
  crush: danger('Suffocation in a crowd', 'strength', [wound(2), wound(1), safe, safe]),
  forage: danger('Find food and water', 'alertness', [
    { ...sick, note: 'Nothing found' },
    note('Nothing found'),
    note('Feed four for two days'),
    note('Feed four for five days'),
  ]),
  shelter: danger('Build or repair shelter', 'craft', [
    note('Greater exposure'),
    note('Greater exposure'),
    note('Less exposure'),
    note('Less exposure'),
  ]),
  mob: danger('Face an angry mob', 'power', [
    note('Attacked'),
    note('Attacked'),
    note('Avoid a fight'),
    note('Avoid a fight'),
  ]),
  jump: move('Jump', 'jump', 'agility'),
  climb: move('Climb', 'climb', 'agility'),
  swim: move('Swim', 'swim', 'agility'),
  lift: move('Lift a heavy load', 'lift', 'strength'),
  breath: move('Hold your breath', 'breath', 'strength'),
}
export type Attempt = {
  pc: string
  hazard: string
  sourceArea?: string
  skill: Skill
  participants: string[]
  edge: boolean
  pay: boolean
  adjust: number
  armour: boolean
  context?: string[]
}
export const initialAttempt: Attempt = {
  pc: '',
  hazard: '',
  skill: 'stealth',
  participants: [],
  edge: true,
  pay: false,
  adjust: 0,
  armour: false,
}
function hazardPatch(s: Live, e: Effect, die: number, armour: boolean, base: Patch = {}) {
  let p: Patch = { ...base }
  if (e.condition === 'Exhausted') Object.assign(p, exposure(s, 'Exhausted'))
  if (e.condition === 'Sick') p['conditions.Sick'] = true
  if (e.hit) {
    const hit = incoming({ ...s, stress: p.stress ?? s.stress }, e.hit, false, die, !armour)
    if (hit.after) {
      const where = location(die)
      if ((hit.next === 3 || hit.next === 4) && hit.changes.damage) {
        hit.changes.injuries = [...new Set([...activeInjuries(s), where])]
        if (where === 'Head') {
          hit.changes.unconscious = true
          hit.changes.headMinutes = 0
        }
      }
      p = interrupt(
        {
          ...s,
          conditions: { ...s.conditions, Sick: !!p['conditions.Sick'] || s.conditions.Sick },
        },
        { ...p, ...hit.changes },
      )
    }
  }
  absorb(s, p)
  return p
}
function describe(e: Effect, p: Patch) {
  return (
    [
      e.note,
      p['conditions.Sick'] ? 'Sick' : p['conditions.Exhausted'] ? 'Exhausted' : '',
      p.damage !== undefined ? damage[p.damage] : e.hit ? 'Hit stopped' : '',
    ]
      .filter(Boolean)
      .join(' · ') || 'Unaffected'
  )
}
export function hazardAreas(party: Party, hazard: string) {
  const energy = ['fire', 'major', 'oil'].includes(hazard)
    ? 'fire'
    : hazard === 'freezing'
      ? 'cold'
      : ''
  return dampeningAreas(
    Object.values(party)
      .filter((x) => !x.combat)
      .map((x) => x.s),
    energy,
  )
}
export function planAttempt(book: RecordBook, party: Party, m: Attempt) {
  const { pc, hazard, skill } = m
  const s = party[pc]?.s
  const o = book.objective
  if (!s || !able(s)) throw Error('Choose a soldier who can act.')
  if (
    typeof hazard !== 'string' ||
    !skills.includes(skill) ||
    !Array.isArray(m.participants) ||
    ![m.edge, m.pay, m.armour].every((b) => typeof b === 'boolean')
  )
    throw Error('Check the field options.')
  const danger = hazard && Object.hasOwn(hazards, hazard) ? hazards[hazard] : undefined
  if (hazard && (!danger || (skill !== danger.skill && skill !== danger.other)))
    throw Error('Check the hazard and its test.')
  if (!danger && (!o || o.progress >= o.goal))
    throw Error('Start an objective or finish the current one.')
  if (danger?.movement) {
    const limit = movementLimit(s, danger.movement)
    if (limit) throw Error(limit)
  }
  const participants = danger ? [pc] : m.participants
  if (participants.some((k) => !party[k] || party[k].combat))
    throw Error('Choose soldiers outside combat.')
  if (danger && (m.participants.length !== 1 || m.participants[0] !== pc))
    throw Error('Each soldier faces the hazard separately.')
  const how = !danger && o?.skill === skill ? o.approach : 'ordinary'
  const plus: string[] = [],
    minus: string[] = []
  if (book.carry) (book.carry > 0 ? plus : minus).push('Previous approach')
  if (how === 'worst') minus.push('Worst approach')
  if (hazard === 'march') {
    if (wornArmour(s)?.stifling) minus.push('Stifling')
    if (trait(s, 'Ailing')) minus.push('Ailing')
  }
  if (['swim', 'drowning'].includes(hazard) && trait(s, 'Can’t Swim')) minus.push('Can’t Swim')
  if (hazard === 'forage' && trait(s, 'Landwise')) plus.push('Landwise')
  if (hazard === 'shelter' && enchant(s, 'shaping')) plus.push('Shaping')
  // Judge the risk before rolling, even if only a critical failure can cause damage.
  if (s.magnitude && skill === 'strength' && danger?.outcomes.some((e) => e.hit))
    plus.push('Magnitude')
  // A victim can resist harm while held. Actual movement and active tasks remain blocked.
  const passive = [
    'fall10',
    'fall20',
    'fall30',
    'fall40',
    'fire',
    'major',
    'oil',
    'poison',
    'exotic',
    'deprivation',
    'freezing',
    'drowning',
    'crush',
  ].includes(hazard)
  const automatic = [...plus, ...minus]
  const context = m.context ?? []
  if (!Array.isArray(context) || context.some((k) => automatic.includes(k)))
    throw Error('Check the selected circumstances.')
  const plan = fieldPlan(
    party,
    pc,
    { ...initialField, participants, skill, edge: m.edge, pay: m.pay, adjust: m.adjust, context },
    { plus, minus, passive, hazard: !!danger },
  )
  const options = circumstances(s, plan.test).filter((x) => !automatic.includes(x.name))
  const title = danger?.name ?? o!.name
  const notes = plan.notes
  if (danger?.outcomes.some((x) => x.hit) && s.worn)
    notes.push(m.armour ? 'Apply worn armour by agreement.' : 'Ignore worn armour.')
  if (how !== 'ordinary')
    notes.push(
      how === 'best'
        ? 'The GM supplies bonus intelligence, even on failure.'
        : 'Intelligence may be unreliable, even on success.',
    )
  const outcomes = danger?.outcomes.map((e) => {
    const show = (die: number) => describe(e, hazardPatch(s, e, die, m.armour))
    const odd = show(1),
      even = show(2)
    return odd === even ? odd : odd + ' (odd) / ' + even + ' (even)'
  })
  const areas = hazardAreas(party, hazard)
  const covered = dampened(areas, m.sourceArea)
  if (areas.size && !covered) notes.push('Source outside Dampening · confirm with GM')
  return { ...plan, title, how, danger, outcomes, options, covered }
}
// p. 3. The GM decides what twice the achievement means for an ordinary
// objective. A named hazard already has its own critical outcome.
export type FieldBenefit = { kind: 'double' | 'quick' | 'story'; detail?: string }
export function attempt(
  book: RecordBook,
  party: Party,
  m: Attempt,
  dice: number[],
  first?: number[],
  benefit?: FieldBenefit,
) {
  const { test, mode, net, notes, title, how, danger, covered } = planAttempt(book, party, m)
  if (covered) {
    if (dice.length || first) throw Error('A dampened source requires no roll.')
    const summary = party[m.pc].name + ' · ' + title + ' · no harm'
    return {
      book: record(book, summary, {}),
      pending: false,
      patch: {} as Patch,
      summary,
      lines: ['Source inside Dampening · ' + hazardAreas(party, m.hazard).get(m.sourceArea!)],
    }
  }
  const s = party[m.pc].s
  const roll = resolveTest(s, test, mode, dice, net, first)
  const die = dice[roll.kept]
  const effect = danger?.outcomes[(roll.ok ? 2 : 1) + (roll.critical ? (roll.ok ? 1 : -1) : 0)]
  const patch = hazardPatch(s, effect ?? {}, die, m.armour, roll.changes)
  const o = book.objective
  const critical = !danger && !!o && roll.ok && roll.critical
  if (benefit && (!critical || !['double', 'quick', 'story'].includes(benefit.kind)))
    throw Error('Choose a benefit for a critical field success.')
  const detail = benefit?.detail?.trim().slice(0, 160)
  const award =
    benefit?.kind === 'double'
      ? 'Double achievement'
      : benefit?.kind === 'quick'
        ? 'Half the time'
        : benefit?.kind === 'story'
          ? 'Greater achievement' + (detail ? ' · ' + detail : '')
          : ''
  const next =
    !danger && o
      ? {
          ...o,
          progress: Math.min(
            o.goal,
            o.progress + Number(roll.ok) + Number(benefit?.kind === 'double'),
          ),
          approach: o.skill === m.skill ? ('ordinary' as const) : o.approach,
        }
      : o
  const carry = how === 'best' && roll.ok ? 1 : how === 'worst' && !roll.ok ? -1 : 0
  const pending = critical && !benefit
  const result = effect
    ? describe(effect, patch)
    : pending
      ? 'Awaiting decision · currently ' + o!.progress + '/' + o!.goal
      : next!.progress + '/' + next!.goal + ' successes'
  const summary =
    party[m.pc].name +
    ' · ' +
    title +
    ' · ' +
    cap(m.skill) +
    ' ' +
    die +
    ' · ' +
    roll.outcome +
    ' · ' +
    result +
    (award ? ' · ' + award : '')
  const lines = [
    cap(m.skill) + ' ' + test.rating + '% · ' + modes[mode] + ' · ' + dice.join(' / '),
    ...notes,
    ...roll.hints,
  ]
  if (pending)
    lines.push('GM chooses double progress, half the time or greater narrative achievement.')
  if (carry) lines.push(carry > 0 ? 'Edge on the next skill test.' : 'Snag on the next skill test.')
  if (patch.injuries)
    lines.push('Hit location · ' + location(die) + (patch.unconscious ? ' · Unconscious' : ''))
  if (patch.stress !== undefined) lines.push('Stress · ' + stresses[patch.stress])
  if (patch['skills.' + m.skill + '.advancement'])
    lines.push('Mark ' + cap(m.skill) + ' for advancement.')
  return {
    pending,
    book: record(book, summary, {
      objective: next,
      carry,
      carryRevision: book.revision + 1,
      ...(m.hazard === 'forage' && roll.ok
        ? {
            finds: [
              ...(book.finds ?? []),
              { source: party[m.pc].name, days: roll.critical ? 5 : 2, meals: [] },
            ],
          }
        : {}),
    }),
    patch,
    summary,
    lines,
  }
}
