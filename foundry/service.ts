import { policy } from '../src/rules/rulings'
import { catalogue, stockCatalogue, wornId, weaponKey } from './equipment'
export { weaponKey } from './equipment'
import { floor, sick } from './arcana'
import type { Live } from './play'
import { skills, cap, slug, feats, extraFeats, flaws, type Skill } from '../src/rules/tables'
import { spells, spellIssue } from '../src/rules/spells'
import type { Soldier } from '../src/schema'

type Feature = Soldier['feats'][number] & { injury?: boolean }
export type Stack = { id: string; name: string; quantity: number; lb: number }
export type Advance = { skill: Skill; rating: number; roll: number; gain: number; dice: number[] }
export type Service = {
  debts: import('./stores').Debt[]
  savingsPeriods: number
  stock: Stack[]
  armourId: string
  wallet: number[]
  serviceFeats: Feature[]
  serviceFlaws: Feature[]
  seasoned: boolean
  learned: string[]
  languages: string[]
  honours: string[]
  review: Advance[]
  squadSession: number
  sessions: number
  sessionAwards: boolean[]
  stressFloor: number
  trauma: string
  recovery: string
  panic: boolean
  late: boolean
  scarPending: boolean
  headMinutes: number
  restReady: boolean
  days: number
  weakenedDays: number
}
export function serviceDefaults(): Service {
  return {
    debts: [],
    savingsPeriods: 0,
    stock: [],
    armourId: '',
    wallet: [],
    serviceFeats: [],
    serviceFlaws: [],
    seasoned: false,
    learned: [],
    languages: [],
    honours: [],
    review: [],
    squadSession: 0,
    sessions: 0,
    sessionAwards: [],
    stressFloor: 0,
    trauma: '',
    recovery: '',
    panic: false,
    late: false,
    scarPending: false,
    headMinutes: 0,
    restReady: false,
    days: 0,
    weakenedDays: 0,
  }
}
export const featsOf = (s: Live): Feature[] => (s.seasoned ? s.serviceFeats : s.enlistment.feats)
export const gifted = (s: Live) => featsOf(s).some((x) => ['Sorcerer', 'Initiate'].includes(x.name))
export const flawsOf = (s: Live): Feature[] => (s.seasoned ? s.serviceFlaws : s.enlistment.flaws)
export const strengthLocked = (s: Live) => flawsOf(s).some((x) => x.name === 'Weakened')
export const spellsOf = (s: Live) => [
  ...s.enlistment.spells,
  ...spells.filter((sp) => s.learned.includes(sp.id)),
]
export const allFeats = [...feats, ...extraFeats]
const effects: Record<string, string> = {
  Weakened: 'Lose 1 Strength every 30 days down to 30. Strength cannot increase.',
  Tainted: 'Mundanes feel unease. Sorcerers may sense the taint.',
  Hobbled: 'Half speed. Take 1 stress for ten minutes at full speed.',
  Deaf: 'Cannot hear.',
  Fearful: 'Snag when resisting terror.',
  Miserable: 'After a failed terror test, resolve dissociation with the GM.',
  Deathwish: 'After a failed guilt test, resolve reckless behaviour with the GM.',
  Hateful: 'After a failed outrage test, resolve violence with the GM.',
  'Blind Rage': 'Unfair attacks provoke fury. Take 1 stress to regain control.',
  Bloodless: 'Agree the lasting effect of this trauma with the GM.',
}
export function addFlaw(s: Live, name: string, choice = '', injury = false) {
  const effect = flaws.find((t) => t.label === name)?.hint ?? effects[name]
  if (!effect || (name === 'Phobia' && !choice.trim()))
    throw Error('Choose a flaw and describe any phobia.')
  if (flawsOf(s).some((x) => x.name === name)) throw Error('Already has this flaw.')
  return {
    seasoned: true,
    serviceFeats: featsOf(s),
    serviceFlaws: [
      ...flawsOf(s),
      { name, id: slug(name), effect, choices: choice.trim() ? [choice.trim()] : [], injury },
    ],
    ...(name === 'Weakened' ? { weakenedDays: 0 } : {}),
    ...(name === 'One Arm' ? { shield: false } : {}),
  }
}
export const milestoneKinds = [
  'Skill',
  'Feat',
  'Remove flaw',
  'Language',
  'Spell',
  'Magic item',
] as const
export const needsBackground = (s: Live) => !policy.eligibility.includes(s.enlistment.background)
export type Milestone = {
  exception?: boolean
  kind: (typeof milestoneKinds)[number]
  value: string
  replace: number
  detail: string
}
export function milestone(s: Live, m: Milestone): Record<string, unknown> {
  const v = m.value.trim(),
    fs = featsOf(s),
    bad = flawsOf(s)
  if (s.damage === 5 || s.review.length || !v || v.length > 120)
    throw Error('Choose one benefit after reviewing advancement.')
  let description = m.kind + ' · ' + v
  let patch: Record<string, unknown> = {}
  switch (m.kind) {
    case 'Skill': {
      const key = skills.find((k) => k === v)
      if (!key || s.skills[key].rating > 70) throw Error('Choose a skill at 70 or lower.')
      if (key === 'strength' && strengthLocked(s))
        throw Error('Weakened prevents increasing Strength.')
      patch['skills.' + key + '.rating'] = s.skills[key].rating + 10
      description = cap(key) + ' +10'
      break
    }
    case 'Feat': {
      if (v === 'Sorcerer' && needsBackground(s)) {
        if (m.exception !== true)
          throw Error('Sorcerer requires a Priest, Shaman or Sorcerer background.')
        description += ' · GM background exception'
      }
      const row = allFeats.find((f) => f.label === v)
      const keep = fs.filter((_, i) => i !== m.replace)
      if (
        !row ||
        keep.length >= 3 ||
        keep.some((x) => x.name === v) ||
        (m.replace !== -1 && !fs[m.replace])
      )
        throw Error('Choose a new feat. The limit is three.')
      if (
        ['Trick Bag', 'Spell Expert'].includes(v) &&
        !keep.some((x) => ['Initiate', 'Sorcerer'].includes(x.name))
      )
        throw Error('Requires Initiate or Sorcerer.')
      if (v === 'Spell Expert' && !spellsOf(s).some((x) => x.name === m.detail))
        throw Error('Choose a known spell.')
      if (v === 'Specialist' && !skills.some((x) => cap(x) === m.detail))
        throw Error('Choose a skill.')
      if (m.replace >= 0) description += ' for ' + fs[m.replace].name
      const choices = ['Specialist', 'Spell Expert'].includes(v) ? [m.detail] : []
      patch = {
        seasoned: true,
        serviceFeats: [...keep, { name: v, id: slug(v), effect: row.hint, choices, injury: false }],
        serviceFlaws: bad,
      }
      break
    }
    case 'Remove flaw':
      if (!bad.some((t) => t.name === v)) throw Error('Choose a current flaw.')
      patch = {
        seasoned: true,
        serviceFeats: fs,
        serviceFlaws: bad.filter((t) => t.name !== v),
        ...(v === 'Weakened' ? { weakenedDays: 0 } : {}),
      }
      break
    case 'Language':
      if (
        [...s.enlistment.languages, ...s.languages].some((l) => l.toLowerCase() === v.toLowerCase())
      )
        throw Error('Already known.')
      patch.languages = [...s.languages, v]
      break
    case 'Spell': {
      const sp = spells.find((x) => x.name === v)
      if (!sp || !fs.some((t) => ['Initiate', 'Sorcerer'].includes(t.name)))
        throw Error('Choose a spell for a caster.')
      const issue = spellIssue(sp, spellsOf(s))
      if (issue) throw Error(issue)
      patch.learned = [...s.learned, sp.id]
      break
    }
    case 'Magic item':
      break
    default:
      throw Error('Unknown milestone.')
  }
  return { ...patch, honours: [...s.honours, description] }
}

export const funds = (s: Live) =>
  s.wallet.length ? s.wallet : [s.enlistment.coins.cp, s.enlistment.coins.sp, s.enlistment.coins.gp]
export const inventory = (s: Live): Stack[] =>
  s.stock.length
    ? s.stock
    : s.enlistment.items.map((i) => ({
        id: i.id,
        name: i.name,
        quantity: i.quantity,
        lb: i.weightLb / i.quantity,
      }))
export const count = (s: Live, id: string) =>
  inventory(s).find((x) => x.id === weaponKey(id))?.quantity ?? 0
export const carriedAmmo = (s: Live) =>
  catalogue.filter((entry) => entry.group === 'Ammunition' && count(s, entry.id) > 0)
export function quantity(s: Live, id: string, n: number): Partial<Live> {
  if (!Number.isInteger(n) || n < 0 || n > 99999 || !inventory(s).some((x) => x.id === id))
    throw Error('Check the quantity.')
  return {
    stock: inventory(s).map((i) => (i.id === id ? { ...i, quantity: n } : i)),
    ...(!n && id === 'shield' ? { shield: false } : {}),
    ...(!n && id === wornId(s) ? { worn: false } : {}),
  }
}
// Assign an existing loose stack without duplicating weight or supplies.
export function equipStock(s: Live, id: string, n: number, lb: number, from = ''): Partial<Live> {
  const entry = stockCatalogue.find((x) => x.id === id)
  const items = inventory(s)
  const loose = items.find((x) => x.id === from && x.id.startsWith('loot-'))
  if (!entry || (from && !loose)) throw Error('Choose equipment from the list.')
  if (loose) {
    n = loose.quantity
    lb = loose.lb
  }
  const existing = items.find((x) => x.id === id)
  const total = n + (existing?.quantity ?? 0)
  if (
    !Number.isInteger(n) ||
    n < 1 ||
    total > 99999 ||
    !Number.isFinite(lb) ||
    lb < 0 ||
    lb > 99999
  )
    throw Error('Check the quantity and unit weight.')
  const stack = {
    id,
    name: existing?.name ?? entry.name,
    quantity: total,
    lb: ((existing ? existing.quantity * existing.lb : 0) + lb * n) / total,
  }
  const stock = items.filter((x) => x.id !== from)
  return { stock: existing ? stock.map((x) => (x.id === id ? stack : x)) : [...stock, stack] }
}
export function loot(s: Live, name: string, n: number, lb: number) {
  if (
    !name.trim() ||
    name.length > 60 ||
    !Number.isInteger(n) ||
    n < 1 ||
    n > 99999 ||
    !Number.isFinite(lb) ||
    lb < 0 ||
    lb > 99999
  )
    throw Error('Check the item, quantity and unit weight.')
  const list = inventory(s)
  if (list.some((i) => i.name.toLowerCase() === name.trim().toLowerCase()))
    throw Error('Adjust the existing item.')
  const entry = catalogue.find((x) => x.id === slug(name.trim()))
  if (entry) return equipStock(s, entry.id, n, lb)
  let i = list.length
  while (list.some((x) => x.id === 'loot-' + i)) i++
  return { stock: [...list, { id: 'loot-' + i, name: name.trim(), quantity: n, lb }] }
}
export function cash(s: Live, amount: number, currency: number) {
  const wallet = [...funds(s)]
  if (
    !Number.isInteger(amount) ||
    ![0, 1, 2].includes(currency) ||
    wallet[currency] + amount < 0 ||
    wallet[currency] + amount > 9999999
  )
    throw Error('Check the amount and available coins.')
  wallet[currency] += amount
  return { wallet }
}
export function weight(s: Live) {
  return (
    Math.round(
      100 *
        (inventory(s).reduce((n, i) => n + i.quantity * i.lb, 0) +
          funds(s).reduce((x, y) => x + y, 0) / 16),
    ) / 100
  )
}
export const relieveStress = (s: Live, n = s.stress) =>
  sick(s) || n === 5 ? n : Math.max(floor(s), n - 1)
