import type { Live } from './play'
import type { Choices } from './sorcery'
import type { Enemy } from './enemies'
import { count, quantity, weaponKey } from './service'

export type Effect = {
  id: string
  source: string
  casting?: string
  caster: string
  name: string
  power: number
  spend?: Record<string, number>
  details: string
  duration: string
  seconds: number
  amount: number
  item: string
  thrown?: boolean
  rangeYards?: number
  note: string
  muted: boolean
  boosted: boolean
}
export type Anchor = {
  id: string
  choices: Choices
  condition: string
  activation?: 'condition' | 'item'
  days: number
  permanent: boolean
  later: number
  power?: number
  // Days already credited against this anchor’s lifetime, including earlier improvements.
  workedDays?: number
  work?: { required: number; sessions: { days: number; helpers: string[] }[] }
}
export type Blend = Anchor & { partner?: string; round?: number; encounter?: string }
export type Mystic = {
  fireFocus: string
  effects: Effect[]
  magnitude: number
  field: string
  veiled: boolean
  severed: boolean
}
export type Wizardry = Mystic & {
  battleEdge: boolean
  anchors: Anchor[]
  resilience: number
  resilientFocus: boolean
  questionsLeft: number
  spirit: string
  drainedPower: number
  drainedStrength: number
  guilt: boolean
  blends: Blend[]
}
export const arcanaDefaults = (): Wizardry => ({
  fireFocus: '',
  effects: [],
  magnitude: 0,
  field: 'ordinary',
  veiled: false,
  severed: false,
  battleEdge: false,
  anchors: [],
  resilience: 0,
  resilientFocus: false,
  questionsLeft: 0,
  spirit: '',
  drainedPower: 0,
  drainedStrength: 0,
  guilt: false,
  blends: [],
})
export const effectsOf = (a?: Partial<Mystic>) => a?.effects ?? []
export const enchant = (a: Partial<Mystic>, id: string) => effectsOf(a).find((e) => e.id === id)
// p. 46. A row identifies an area, never immunity for the bearer.
export function dampeningAreas(people: Partial<Mystic>[], energy: string) {
  const areas = new Map<string, string>()
  for (const person of people)
    for (const e of effectsOf(person)) {
      if (e.id !== 'dampening-' + energy || !(e.seconds > 0 || e.duration === 'Concentration'))
        continue
      const ref = e.casting ?? e.source + '/' + e.id
      if (!areas.has(ref)) areas.set(ref, e.caster + ' · ' + e.details)
    }
  return areas
}
export function dampened(areas: Map<string, string>, source?: string) {
  if ((!areas.size && !source) || source === 'outside') return false
  if (!source || !areas.has(source))
    throw Error('Confirm the source against the current Dampening area with the GM.')
  return true
}
// A null result means the spell cannot affect this target. Zero is an unopposed hit.
export function spellReduction(a: Partial<Mystic>, power: number, self: boolean, tagged: boolean) {
  if (a.field === 'dead') return null
  if (self) return 0
  if ((a.magnitude ?? 0) * 2 > power) return null
  const resistance = tagged ? undefined : enchant(a, 'resistance')
  if (resistance && resistance.amount >= power) return null
  return resistance?.amount ?? 0
}
export const heldFast = (a: Partial<Mystic>) => !!enchant(a, 'hold') || !!enchant(a, 'sleep')
export const ward = (a: Partial<Mystic>) => {
  const e = enchant(a, 'protection')
  return e ? e.amount + Number(e.boosted) : 0
}
export function endBoost(s: Partial<Mystic>) {
  const rows = effectsOf(s)
  return rows.some((e) => e.boosted)
    ? { effects: rows.map((e) => (e.boosted ? { ...e, boosted: false } : e)) }
    : {}
}
export const keenness = (a: Partial<Mystic>, item: string) =>
  effectsOf(a).find((e) => e.id === 'keenness' && weaponKey(e.item) === weaponKey(item))
export function keen(a: Partial<Mystic>, item: string) {
  const effect = keenness(a, item)
  return effect && !effect.thrown ? effect.amount : 0
}
export const sick = (s: Live) => s.conditions.Sick || !!enchant(s, 'affliction')
// A casting cost can already have applied an exposure in this same action.
export function exposure(s: Live, c: 'Drunk' | 'Exhausted', pending: Record<string, unknown> = {}) {
  const prior =
    (pending['conditions.Drunk'] ?? s.conditions.Drunk) ||
    (pending['conditions.Exhausted'] ?? s.conditions.Exhausted)
  return { [prior ? 'conditions.Sick' : 'conditions.' + c]: true }
}
export const floor = (s: Live) =>
  Math.max(s.stressFloor, Number(s.anchors.filter((x) => !x.permanent).length > 2 * s.magnitude))
export const distanceYards = (str: string) =>
  parseFloat(str.replaceAll(',', '')) * (str.includes('mile') ? 1760 : 1)
export function forceRange(s: Live, ammo?: string) {
  const force = enchant(s, 'force')
  if (!ammo || force?.item !== ammo) return 0
  // Earlier versions only recorded the range in the spell description.
  const yards = force.rangeYards ?? distanceYards(force.details?.split(' · ')[0] ?? '')
  return Number.isFinite(yards) && yards > 0 ? yards : 0
}
export const seconds = (label: string) => {
  const unit = label.split(' ')[1]
  const scale: Record<string, number> = {
    round: 5,
    minute: 60,
    hour: 3600,
    day: 86400,
    week: 604800,
    month: 2592000,
    year: 31536000,
  }
  return (parseInt(label) || 0) * (scale[unit?.replace(/s$/, '')] || 0)
}
// Older saves store days. Subtract in whole seconds so short advances cannot drift.
export function ageAnchors(s: Live, elapsed: number): Pick<Partial<Live>, 'anchors' | 'stress'> {
  if (!s.anchors.some((x) => !x.permanent)) return {}
  const anchors = s.anchors.flatMap((x) => {
    if (x.permanent) return [x]
    const remaining = Math.round(x.days * 86400) - elapsed
    return remaining > 0 ? [{ ...x, days: remaining / 86400 }] : []
  })
  if (s.damage === 5 || sick(s) || s.stress === 5 || anchors.length === s.anchors.length)
    return { anchors }
  const charged = (list: Anchor[]) =>
    Math.max(0, list.filter((x) => !x.permanent).length - 2 * s.magnitude)
  const stress = Math.max(
    floor({ ...s, anchors }),
    s.stress - (charged(s.anchors) - charged(anchors)),
  )
  return stress === s.stress ? { anchors } : { anchors, stress }
}
export function tick(a: Live | Enemy, elapsed: number) {
  const rows = effectsOf(a)
  const effects = rows
    .map((e) => (e.seconds > 0 ? { ...e, seconds: Math.max(0, e.seconds - elapsed) } : e))
    .filter((e) => e.seconds > 0 || e.duration === 'Concentration')
  return {
    ...(rows.some((e) => e.seconds > 0) ? { effects } : {}),
    ...('anchors' in a ? ageAnchors(a, elapsed) : {}),
  }
}
// A shot can also end another combatant's concentration.
export const guidedShot = (s: Partial<Mystic>) =>
  effectsOf(s).find((e) => e.id === 'force' && e.item && e.duration === 'Concentration')

// One enchanted projectile is spent on the next shot from this stack, hit or miss.
export function spendShot(s: Live, id: string, left: number) {
  const stock = quantity(s, id, left)
  const effects = s.effects.filter((e) => e.item !== id || !['keenness', 'force'].includes(e.id))
  return effects.length === s.effects.length ? stock : { ...stock, effects }
}
// A thrown enchanted weapon is already out of stock. Its own spell record
// tracks retrieval so expiry cannot destroy a spare or leave a recoverable copy.
export function throwWeapon(s: Live, id: string, left: number) {
  const stock = quantity(s, id, left)
  const e = keenness(s, id)
  if (!e || e.thrown) return stock
  return { ...stock, effects: s.effects.map((x) => (x === e ? { ...x, thrown: true } : x)) }
}
export function recoverWeapon(s: Live, e: Effect) {
  if (e.id !== 'keenness' || !e.thrown || !s.effects.includes(e))
    throw Error('Choose a thrown enchanted weapon.')
  const id = weaponKey(e.item)
  return {
    ...quantity(s, id, count(s, id) + 1),
    effects: s.effects.map((x) => (x === e ? { ...x, thrown: false } : x)),
  }
}
export function crumble(s: Live, removed: Effect[], stock = s.stock) {
  let next = { ...s, stock }
  for (const e of removed) {
    if (e.id !== 'keenness' || !e.item || e.item === 'unarmed') continue
    const id = weaponKey(e.item)
    const left = count(next, id)
    // Shooting or throwing can spend the weapon in this same update.
    // Retrieval can also end the wielder's own concentration.
    const before = count(s, id)
    if (!left || left < before || (e.thrown && left === before)) continue
    next = { ...next, ...quantity(next, id, left - 1) }
  }
  return next.stock !== stock ? { stock: next.stock } : {}
}
export function absorb(
  s: Live,
  patch: Record<string, unknown>,
  source: 'ordinary' | 'trauma' = 'ordinary',
) {
  const delta = Number(patch.stress) - s.stress
  if (
    delta > 0 &&
    (patch.stress !== 5 || source === 'trauma') &&
    s.resilience < s.magnitude &&
    patch.resilience === undefined
  ) {
    const n = Math.min(delta, s.magnitude - s.resilience)
    patch.resilience = s.resilience + n
    patch.stress = Math.max(
      floor({ ...s, anchors: (patch.anchors as Anchor[]) ?? s.anchors }),
      s.stress + delta - n,
    )
  }
}
export const magnitudeSense = (a: number, b: number) =>
  ['10 yd', '20 yd', '50 yd', '100 yd', '300 yd', '1,000 yd', '2 miles', '6 miles', '20 miles'][
    a + b
  ]
export const mysticFields = ['ordinary', 'enhancing', 'impeding', 'unstable', 'dead']
