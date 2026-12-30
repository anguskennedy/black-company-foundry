import { enchant, heldFast, sick, exposure } from './arcana'
import { featsOf, flawsOf, gifted, spellsOf, relieveStress } from './service'
import { focusRituals, rituals, spells } from '../src/rules/spells'
import {
  able,
  activeInjuries,
  blocked,
  rollOptions,
  rollModifiers,
  canRetry,
  damage,
  modes,
  resolveTest,
  snags,
  stresses,
  type Live,
  type Mode,
  type Test,
} from './play'

export type Spell = Live['enlistment']['spells'][number]
export type Patch = Partial<Live> & Record<string, unknown>
export type Choices = {
  assistants?: string[]
  assistanceBonus?: number
  target?: string
  structure?: string
  targets?: string[]
  exemptions?: { actors?: string[]; objects?: string; site?: string }
  fireLevel?: number
  fireSource?: string
  tag?: string
  note?: string
  item?: string
  ruling?: number
  adjust?: number
  counterId?: string
  fireLuck?: Record<string, { pc?: string; risk?: boolean; enemy?: boolean }>
  alteration?: string
  revisions?: Record<string, number>
  distance?: number
  willing?: boolean
  trigger?: string
  activation?: 'condition' | 'item'
  sourceArea?: string
  affected?: string
  blendWith?: string
  partner?: string
  simultaneous?: boolean
  keyed?: 'taglock' | 'name'
  sacrificeSlot?: number
  masks?: string[]
  time: number
  ingredient: boolean
  exertion: boolean
  exhaust: boolean
  helpers: number
  taglock: boolean
  dark: boolean
  expert: boolean
  spend: Record<string, number>
  pressure: boolean
  subtle: boolean
  unseen: boolean
  link: boolean
  skin: boolean
  mode: Mode | 'auto'
}
export const basic: Choices = {
  time: 0,
  ingredient: false,
  exertion: false,
  exhaust: false,
  helpers: 0,
  taglock: false,
  dark: false,
  expert: false,
  spend: {},
  pressure: false,
  subtle: false,
  unseen: false,
  link: false,
  skin: false,
  mode: 'auto',
}
export type Action =
  'cast' | 'prepare' | 'release' | 'cancel' | 'end' | 'sleep' | 'scrounge' | 'sense' | 'abandon'
// Keep the identity and wording of a true-name condition at the table.
export function publicChoices(c: Choices): Choices {
  if (c.keyed !== 'name') return c
  return { ...c, trigger: 'Private condition agreed with the GM', note: undefined }
}
export type Bonus = Record<string, number>
export type Request = { action: Action; id: string; choices: Choices; bonus?: Bonus }

const time = [
  '1 round',
  '5 rounds',
  '2 minutes',
  '10 minutes',
  '1 hour',
  '5 hours',
  '1 day',
  '1 week',
  '1 month',
  '6 months',
  '2 years',
  '10 years',
  '20 years',
  '50 years',
  '100 years',
]
const miles = [
  '1 mile',
  '2 miles',
  '5 miles',
  '10 miles',
  '20 miles',
  '50 miles',
  '100 miles',
  '200 miles',
]
const range = ['10 yd', '20 yd', '50 yd', '100 yd', '200 yd', '500 yd', '1,000 yd', ...miles]
const radius = ['1 yd', '2 yd', '5 yd', ...range.slice(0, 12)]
const potentRadius = Array.from({ length: 15 }, (_, i) => i + 1 + ' yd')
const blast = [
  ...damage.slice(1),
  'Slain + Smashing',
  'Slain + Crushing',
  'Slain + Shattering',
  'Slain + Devastating',
]
export const augmentationLimit = 14
const numbers = Array.from({ length: augmentationLimit + 1 }, (_, i) => String(i))
const potent = [
  'Blast',
  'Dampening',
  'Elements',
  'Abjuration',
  'Fire Talent',
  'Hold',
  'Pain',
  'Protection',
  'Resistance',
  'Healing',
  'Animation',
  'Conjuring',
]
type Cost = { label: string; options: { value: string; cost: number }[] }
const scale = (label: string, values: string[], cost = (i: number) => i): Cost => ({
  label,
  options: values.map((value, i) => ({ value, cost: cost(i) })),
})
const add = (label: string, value: string) => scale(label, ['No', value])
const extend = (start: string, steps: string[]) => [start, ...steps.slice(steps.indexOf(start) + 1)]
const firstTwo = (i: number) => (i ? i + 1 : 0)

// pp. 39–40. Enter only capacities that the spell actually has. Special effects
// outside these scales have a separate, GM-agreed point cost.
export function capacities(sp: Spell, base: string, ritual: boolean, magnitude = 0) {
  const fields: Record<string, Cost> = {}
  const weight = [
    '10 lb',
    '25 lb',
    '80 lb',
    '230 lb',
    '700 lb',
    '1 ton',
    '3 tons',
    '10 tons',
    '30 tons',
    '100 tons',
    '300 tons',
    '1,000 tons',
    '3,000 tons',
    '10,000 tons',
    '30,000 tons',
  ]
  const potentMass = [
    '1 oz',
    '2 oz',
    '4 oz',
    '8 oz',
    '1 lb',
    '2 lb',
    '5 lb',
    '10 lb',
    '20 lb',
    '50 lb',
    '100 lb',
    '200 lb',
    '500 lb',
    '1,000 lb',
    '1 ton',
  ]
  if (['Animation', 'Conjuring'].includes(base)) fields.mass = scale('Mass', potentMass.slice(2))
  if (['Force', 'Earth Talent'].includes(base)) fields.mass = scale('Mass', weight)
  if (base === 'Shaping') fields.mass = scale('Mass per action', potentMass.slice(6))
  if (base === 'Earth Talent')
    fields.earth = scale('Material', ['Soil', 'Clay', 'Soften stone', 'Shape stone'], (i) =>
      Math.min(2, i),
    )
  if (base === 'Water Talent') {
    fields.volume = scale('Liquid', [
      '1 gallon',
      '3 gallons',
      '10 gallons',
      '30 gallons',
      '100 gallons',
      '300 gallons',
      '1,000 gallons',
      '3,000 gallons',
      '10,000 gallons',
    ])
    fields.fog = scale('Fog radius', extend('10 yd', radius))
  }
  if (base === 'Illusion')
    for (const [key, label] of Object.entries({
      senses: 'Five senses',
      detail: 'Convincing',
      animation: 'Animated',
      alter: 'Alter an illusion',
    }))
      fields[key] = add(label, label)
  if (base === 'Protection')
    fields.protect = scale(
      'Damage reduction',
      numbers.map((_, i) => '−' + (i + 1)),
    )
  if (base === 'Keenness')
    fields.keen = scale(
      'Damage',
      numbers.map((_, i) => '+' + (i + 1)),
      (i) => 2 * i,
    )
  if (base === 'Fire Talent') fields.fire = scale('Fire', ['Minor', 'Major', 'All-consuming'])
  if (base === 'Light Talent')
    fields.flash = scale('Flash', [
      'Glow',
      'Daze',
      ...numbers.slice(1).map((n) => 'Blind ' + n + ' rounds'),
    ])
  if (base === 'Necromancy') {
    fields.future = scale('Horizon', time.slice(6))
    fields.questions = scale(
      'Questions',
      numbers.map((_, i) => String(i + 1)),
    )
  }
  if (base === 'Scrying') {
    fields.contact = add('Two-way contact', 'Two-way contact')
    fields.conduit = scale('Cast through scrying', ['No', 'Ordinary', 'I', 'II', 'III', 'IV'])
  }
  if (base === 'Thaumaturgy')
    fields.options = scale(
      'Alterations',
      numbers.map((_, i) => String(i + 1)),
    )
  if (base === 'Blast') fields.damage = scale('Damage', blast, (i) => (i > 4 ? 4 + (i - 4) * 2 : i))
  if (base === 'Resistance' || base === 'Dispel') fields.counter = scale('Remove', numbers)
  if (range.includes(sp.range)) fields.range = scale('Range', extend(sp.range, range))
  else if (['Compulsion', 'Pain', 'Shaping'].includes(base))
    fields.range = scale('Range', ['Touch', ...range], firstTwo)
  const steps = potent.includes(base) ? potentRadius : radius
  if (sp.target.endsWith(' yd radius'))
    fields.area = scale('Radius', extend(sp.target.replace(' radius', ''), steps))
  else if (sp.target === '1 target' || base === 'Animal Charm' || base === 'Animation')
    fields.area = scale('Radius', ['Single', ...steps], firstTwo)
  if (fields.area || sp.target.endsWith(' yd radius'))
    fields.exempt = scale('Exemption points · GM', numbers)
  if (time.includes(sp.duration)) fields.duration = scale('Duration', extend(sp.duration, time))
  if (base === 'Sense') fields.duration = scale('Duration', ['Concentration', ...time], firstTwo)
  if (base === 'Fire Talent')
    fields.duration = scale('Duration', ['Instant', 'Concentration'], (i) => i * 2)
  if ((!ritual || magnitude) && sp.casting === '1 hour')
    fields.faster = scale('Casting', ['1 hour', '10 minutes', '2 minutes', '5 rounds', '1 action'])
  if (!ritual && sp.components.includes('Words') && base !== 'Blast')
    fields.words = add('Omit words', 'Omit')
  if (base === 'Blast') fields.gestures = add('Omit gestures', 'Omit')
  if (base === 'Charm' && magnitude >= 3) fields.gestures = add('Omit gestures', 'Omit')
  fields.anchor = scale('Anchor', ['None', ...time.slice(6)])
  fields.blend = add('Blend spells', 'Blended')
  fields.mute = add('Hide from Sense', 'Muted')
  fields.other = scale('GM effects', numbers)
  return fields
}

export const psychicBlocked = (s: Live) =>
  !gifted(s) ||
  s.veiled ||
  s.severed ||
  s.field === 'dead' ||
  sick(s) ||
  s.conditions.Exhausted ||
  s.damage >= 3 ||
  s.stress >= 4
// A soldier can keep learned and prepared spells after a change of feats.
// Recheck the current soldier whenever a spell would actually be used.
export function castingBlock(s: Live) {
  if (!gifted(s)) return 'Casting requires Sorcerer or Initiate.'
  if (s.severed || s.veiled || s.field === 'dead') return 'Power is unavailable.'
  if (heldFast(s)) return 'Held by magic.'
  if (!able(s)) return 'Incapacitated.'
  if (activeInjuries(s).includes('Head')) return 'Head injury prevents casting.'
}
const spellById = (s: Live, id: string) => {
  const sp = spellsOf(s).find((p) => p.id === id)
  if (!sp) throw Error('Choose a learned spell.')
  return sp
}
// An item can give its user focus without teaching them the spell (p. 57).
export const concentrating = (s: Live) =>
  spellsOf(s).find((p) => p.id === s.focus.id) ?? spells.find((p) => p.id === s.focus.id)
// Older preparations and active rituals recorded purchases in the description.
// They did not record previous answers. The GM checks these against table notes.
const purchasedQuestions = (details: string) =>
  Math.max(1, Math.min(augmentationLimit + 1, Number(details.match(/Questions (\d+)/)?.[1] ?? 1)))
export const remainingQuestions = (s: Live) =>
  s.focus.id === 'necromancy' ? s.questionsLeft || purchasedQuestions(s.focus.details) : 0
export function beginFocus(id: string, details: string, spend?: Choices['spend']): Patch {
  const focus = { id, details }
  if (id !== 'necromancy') return { focus }
  const questionsLeft = spend ? 1 + (spend.questions ?? 0) : purchasedQuestions(details)
  return { focus, questionsLeft }
}
const relieve = relieveStress
const gain = (n: number) => (n >= 4 ? n : n + 1)

// Combine the concentration cost with any stress already incurred by the hit or action.
export function interrupt(s: Live, patch: Patch = {}, unconscious = false): Patch {
  const sp = concentrating(s)
  const changes = { ...patch }
  if (sp) {
    changes.focus = { id: '', details: '' }
    if (sp.id === 'fire-talent') changes.fireFocus = ''
    if (sp.id === 'necromancy') changes.questionsLeft = 0
    if (s.resilientFocus) changes.resilientFocus = false
    else if (focusRituals.includes(sp.name)) changes.stress = relieve(s, patch.stress ?? s.stress)
  }
  // Dying can mean conscious but incapacitated (pp. 9, 37).
  if ((unconscious || patch.unconscious || patch.damage === 5) && s.prepared.length)
    changes.prepared = []
  return changes
}

export function incompatibleEffects(c: Choices) {
  const { flash, duration, fog, volume, faster } = c.spend
  if (
    c.spend.exempt &&
    !c.exemptions?.actors?.length &&
    !c.exemptions?.objects?.trim() &&
    !c.exemptions?.site
  )
    return 'Select the exemptions for these points.'
  if (flash && duration) return 'Flash is instant.'
  if (fog && volume) return 'Choose either fog or liquid.'
  if (faster && c.time) return 'Choose either extra time or faster casting.'
}
export function describeSpell(
  sp: Spell,
  fields: Record<string, Cost>,
  effects: Record<string, string>,
) {
  const base = sp.name.split(' (')[0]
  const target = effects.area
    ? effects.area + ' radius'
    : effects.mass || effects.volume || (effects.fog ? effects.fog + ' fog' : sp.target)
  const reach = effects.range || sp.range
  const duration = effects.flash ? 'Instant' : effects.duration || sp.duration
  const components = sp.components.filter((k) => !effects[k.toLowerCase()])
  const details = [
    reach !== 'None' ? reach : '',
    target,
    duration,
    base === 'Blast' ? (effects.damage || blast[0]) + ' through armour' : '',
    fields.counter ? 'Remove ' + (effects.counter || 0) + ' augmentations' : '',
    components.join(' + ') || 'No components',
    ...Object.entries(effects)
      .filter(
        ([k]) =>
          ![
            'area',
            'range',
            'damage',
            'counter',
            'words',
            'gestures',
            'duration',
            'faster',
            'mute',
            'other',
          ].includes(k),
      )
      .map(([k, v]) => fields[k].label + ' ' + v),
    effects.mute,
    effects.other && effects.other + ' GM effect points',
  ]
    .filter(Boolean)
    .join(' · ')
  return { target, reach, duration, components, details }
}

export function plan(s: Live, id: string, c: Choices = basic, prepare = false, unstable = false) {
  const sp = spellById(s, id)
  const base = sp.name.split(' (')[0]
  const ritual = rituals.includes(base),
    costly = focusRituals.includes(base)
  const expert = featsOf(s).some((f) => f.name === 'Spell Expert' && f.choices.includes(sp.name))
  const fields = capacities(sp, base, ritual, s.magnitude)
  const effects: Record<string, string> = {}
  let used = 0
  for (const [key, index] of Object.entries(c.spend)) {
    if (!Object.hasOwn(fields, key) || !Number.isInteger(index) || !fields[key].options[index])
      throw Error('Choose a valid spell effect.')
    const { cost, value } = fields[key].options[index]
    used += cost
    if (cost) effects[key] = value
  }
  if (['impeding', 'unstable'].includes(s.field)) used++
  const sources: Record<string, number> = {
    Time: c.time,
    Ingredient: +c.ingredient,
    Exertion: +c.exertion,
    Exhaustion: +c.exhaust,
    Assistance: c.helpers + (c.assistanceBonus ?? 0),
    Magnitude: 2 * s.magnitude,
    Field: Number(s.field === 'enhancing'),
    ...(unstable ? { Unstable: 2 } : {}),
    Projection: base === 'Thaumaturgy' && s.focus.id === 'psychic-projection' ? 2 : 0,
    Taglock: c.taglock ? 2 : 0,
    Sacrifice: c.dark ? 2 : 0,
    Expertise: +c.expert,
  }
  if (
    !Number.isInteger(c.time) ||
    c.time < 0 ||
    c.time > 6 ||
    !Number.isInteger(c.helpers) ||
    c.helpers < 0 ||
    c.helpers > 3
  )
    throw Error('Invalid time or assistance.')
  const earned = Object.values(sources).reduce((n, v) => n + v, 0)
  const initial = Math.max(0, time.indexOf(sp.casting))
  const clocks = time.slice(initial, initial + 7)
  clocks[0] = sp.casting
  const casting = effects.faster || clocks[c.time]
  const { target, reach, duration, components, details } = describeSpell(sp, fields, effects)
  const causes = snags(s, 'power')
  const triggers = [
    used && 'augmented',
    prepare && 'preparation',
    c.pressure && 'under pressure',
    c.subtle && 'secret casting',
    (blocked(s) || s.stress === 4) && 'condition',
  ].filter(Boolean)
  const check = !!triggers.length
  const contact = !!(c.skin && reach === 'Touch')
  const advantages = [contact && 'Skin contact', s.battleEdge && 'Company victory'].filter(
    Boolean,
  ) as string[]
  if (s.approach) (s.approach.carry > 0 ? advantages : causes).push('Previous approach')
  const { net, modifiers } = rollModifiers(advantages, causes, c.adjust, c.ruling)
  const options = rollOptions(s, net, !!(c.exertion || costly))
  const mode: Mode = !check ? 'normal' : c.mode === 'auto' ? options[0] : c.mode
  const risk = check && (mode === 'edge' || mode === 'pay')
  const unseen = c.unseen && range.includes(reach) && !(base === 'Scrying' && (c.link || c.taglock))
  const errors: string[] = []
  const block = castingBlock(s)
  if (block) errors.push(block)
  const conflict = incompatibleEffects(c)
  if (conflict) errors.push(conflict)
  if (c.spend.exempt && !target.includes('radius')) errors.push('Exemptions require an area spell.')
  if (
    effects.anchor &&
    (!c.trigger?.trim() ||
      prepare ||
      (s.stress >= 2 && s.anchors.filter((x) => !x.permanent).length >= 2 * s.magnitude))
  )
    errors.push('Specify an anchor trigger, with room for stress. Cast directly.')
  if (effects.anchor && c.keyed && !['name', 'taglock'].includes(c.keyed))
    errors.push('Confirm the key without entering a true name.')
  if (effects.blend && (!c.blendWith || c.blendWith === sp.id || prepare))
    errors.push('Choose a different spell to blend and cast directly.')
  if (effects.blend && effects.anchor) errors.push('Finish the blend before anchoring.')
  if (effects.conduit && !c.helpers) errors.push('Casting through Scrying requires help.')
  if (components.includes('Words') && enchant(s, 'affliction'))
    errors.push('Affliction prevents speech.')
  if (c.ingredient && s.spent.includes(id)) errors.push('Scrounge for this ingredient first.')
  if (c.expert && !expert) errors.push('Spell Expert required.')
  if (earned !== used)
    errors.push(
      earned > used
        ? 'Spend ' + (earned - used) + ' more or reduce sources.'
        : 'Need ' + (used - earned) + ' more points.',
    )
  if (base === 'Scrying' && used && !c.ingredient)
    errors.push('Augmented Scrying needs its ingredient.')
  if (components.includes('Words') && flawsOf(s).some((f) => f.name === 'Mute'))
    errors.push('Mute prevents words of power.')
  if (
    components.includes('Gestures') &&
    (s.worn || s.shield || activeInjuries(s).some((i) => i.endsWith(' arm')))
  )
    errors.push(
      'Gestures blocked by armour, shield or arm injury.' +
        (base === 'Blast' ? ' Spend 1 to omit them.' : ''),
    )
  if (prepare && (time.indexOf(casting) > 3 || s.prepared.some((p) => p.id === id)))
    errors.push(
      time.indexOf(casting) > 3 ? 'Preparation takes at most 10 minutes.' : 'Already prepared.',
    )
  if ((prepare || costly) && s.stress >= 2) errors.push('Cannot take stress voluntarily.')

  if (c.exertion && s.stress >= 4) errors.push('Cannot risk stress while Broken.')
  if ((risk && c.exertion) || (costly && (risk || c.exertion)))
    errors.push('Only one voluntary stress choice per test.')
  if (check && !options.includes(mode))
    errors.push('Choose a legal roll mode for the current Edges and Snags.')
  const test: Test | undefined = check
    ? { id: 'control', name: sp.name, skill: 'power', rating: s.skills.power.rating, detail: '' }
    : undefined
  return {
    sp,
    effects,
    base,
    fields,
    expert,
    clocks,
    earned,
    used,
    casting,
    details,
    duration,
    target,
    reach,
    mode,
    triggers,
    causes,
    advantages,
    modifiers,
    options,
    net,
    sources,
    test,
    costly,
    unseen,
    errors,
    contact,
    canRescue: !risk && !c.exertion && !costly && s.stress < 2,
  }
}

// Sparse additions only. The control test and every source are fixed before
// the roll. Pay the actual difference on the spell's capacity scales (pp. 39–40).
export function extraEffects(s: Live, req: Request) {
  const { choices: c, id, action } = req
  const base = plan(s, id, c, action === 'prepare')
  const one: { key: string; index: number }[] = []
  const candidates: Bonus[] = []
  for (const [key, f] of Object.entries(base.fields)) {
    if (key === 'exempt') continue
    // New anchors and blends require prior contact or a paired casting.
    if ((key === 'anchor' || key === 'blend') && !c.spend[key]) continue
    const from = c.spend[key] ?? 0
    for (let i = from + 1; i < f.options.length; i++) {
      const extra = f.options[i].cost - f.options[from].cost
      if (extra === 2) candidates.push({ [key]: i })
      if (extra === 1) one.push({ key, index: i })
    }
  }
  for (const [i, a] of one.entries())
    for (const b of one.slice(i + 1))
      if (a.key !== b.key) candidates.push({ [a.key]: a.index, [b.key]: b.index })
  return candidates.flatMap((bonus) => {
    const choices = { ...c, spend: { ...c.spend, ...bonus } }
    const next = plan(s, id, choices, action === 'prepare', true)
    if (next.errors.length || next.mode !== base.mode || next.net !== base.net) return []
    const label = Object.entries(bonus)
      .map(([k, i]) => base.fields[k].label + ' · ' + base.fields[k].options[i].value)
      .join(' + ')
    return [{ bonus, label }]
  })
}
export function scroungePlan(s: Live, choice: Choices['mode'], adjust = 0) {
  const sources = ['Lucky', 'Trick Bag'].filter((name) => featsOf(s).some((f) => f.name === name))
  if (s.battleEdge) sources.push('Company victory')
  const { net, modifiers } = rollModifiers(sources, [], adjust)
  const options = rollOptions(s, net)
  const mode =
    choice !== 'auto' && options.includes(choice)
      ? choice
      : options.includes('normal')
        ? 'normal'
        : options[0]
  return { net, modifiers, mode, options }
}

export function magicTest(s: Live, req: Request): { test?: Test; mode: Mode; net?: number } {
  const { id, action, choices: c } = req
  if (!able(s) && !['sleep', 'end'].includes(action))
    throw Error(s.unconscious ? 'Unconscious.' : 'Incapacitated.')
  if (action === 'release') {
    const block = castingBlock(s)
    if (block) throw Error(block)
  }
  if (
    action === 'sense' &&
    (!gifted(s) || s.severed || s.veiled || s.field === 'dead' || heldFast(s))
  )
    throw Error('Magic is unavailable.')
  if (action === 'scrounge' && heldFast(s)) throw Error('Held by magic.')
  const sp = spellById(s, id)
  if (action === 'cast' || action === 'prepare') {
    const p = plan(s, id, c, action === 'prepare')
    if (p.errors.length) throw Error(p.errors.join(' '))
    return { test: p.test, mode: p.mode, net: p.net }
  }
  if (action === 'scrounge') {
    if (!s.spent.includes(id)) throw Error('This spell already has its ingredient.')
    const { mode, net } = scroungePlan(s, c.mode, c.adjust)
    return {
      test: { id: 'scrounge', name: sp.name, skill: 'luck', rating: 50, detail: '' },
      mode,
      net,
    }
  }
  return { mode: 'normal' }
}

export function resolveMagic(
  s: Live,
  req: Request,
  dice: number[] = [],
  rescue = false,
  first?: number[],
) {
  const { id, action, choices: c } = req
  const { test, mode, net } = magicTest(s, req)
  const sp = spellById(s, id)
  if (!test && dice.length) throw Error('No roll is required.')
  if (first && (!test || !canRetry(s, test, mode, first, c.exertion)))
    throw Error('Stubborn is not available.')
  const result = test && resolveTest(s, test, mode, dice, net, first)
  const odd =
    s.field === 'unstable' && result && test?.id === 'control' && dice[result.kept] % 2
      ? dice[result.kept]
      : 0
  let augmented: Choices | undefined
  if (req.bonus !== undefined) {
    if (
      !odd ||
      !req.bonus ||
      !extraEffects(s, req).some(
        ({ bonus }) =>
          Object.keys(bonus).length === Object.keys(req.bonus!).length &&
          Object.entries(bonus).every(([key, n]) => req.bonus![key] === n),
      )
    )
      throw Error('Only an odd kept unstable control roll grants two extra augmentations.')
    augmented = { ...c, spend: { ...c.spend, ...req.bonus } }
  }
  const lines: string[] = []
  let changes: Patch = {}
  let awry = false
  let offer = false
  let title = sp.name
  let outcome = ''
  let stress = s.stress
  if (first) lines.push('Stubborn · ' + first.join(', ') + ' failed. Retried for 1 stress.')
  const drop = () => {
    if (s.focus.id) lines.push('Concentration ends · ' + (concentrating(s)?.name ?? s.focus.id))
    changes = interrupt(s, changes)
    stress = changes.stress ?? stress
  }
  const held = s.prepared.find((p) => p.id === id)
  if (result) {
    if (test?.skill === 'power') {
      const p = plan(s, id, c, action === 'prepare')
      lines.push(...p.modifiers)
    }
    if (s.battleEdge) changes.battleEdge = false
    if (result.changes['skills.power.advancement']) {
      changes['skills.power.advancement'] = true
      lines.push('Mark Power for advancement.')
    }
    lines.push(
      (test?.skill === 'luck' ? 'Luck' : 'Power') +
        ' ' +
        test?.rating +
        '% · ' +
        modes[mode] +
        ' · ' +
        result.outcome +
        ' (' +
        dice.join(', ') +
        (dice.length > 1 ? ' → ' + dice[result.kept] : '') +
        ')',
    )
  }
  switch (action) {
    case 'sense':
      if (psychicBlocked(s)) throw Error('Psychic senses dulled. Cast Sense instead.')
      title = 'Psychic senses'
      outcome = '10 yd · No action'
      lines.push(
        'Check with the GM for nearby sorcerers, active spells and enchantments. Subtle signs may need Alertness.',
      )
      break
    case 'sleep':
      changes = interrupt(s, {}, true)
      stress = changes.stress ?? stress
      title = 'Sleep or unconsciousness'
      outcome = 'Lost all prepared spells'
      lines.push('Preparation stress stays. Concentration ends.')
      break
    case 'end':
      if (!s.focus.id) throw Error('No spell to end.')
      title = concentrating(s)?.name ?? s.focus.id
      changes = interrupt(s)
      stress = changes.stress ?? stress
      outcome = 'Concentration ended'
      break
    case 'release':
    case 'cancel': {
      if (!held) throw Error('This spell is no longer prepared.')
      const release = action === 'release'
      drop()
      changes.prepared = s.prepared.filter((p) => p.id !== id)
      // A prepared ritual exchanges its preparation stress for the same cost of focus.
      if (held.absorbed) {
        if (release && held.focused && focusRituals.includes(sp.name)) changes.resilientFocus = true
        lines.push('Resilience covered the preparation. No stress to return.')
      } else if (release && held.focused && focusRituals.includes(sp.name))
        lines.push('Preparation stress now sustains the ritual until concentration ends.')
      else stress = relieve(s, stress)
      outcome = release ? 'Released · 1 action' : 'Cancelled · 1 action'
      if (release) {
        const details = held.details || plan(s, id).details
        lines.push(details)
        if (!sp.energy || !sp.name.startsWith('Blast')) lines.push(sp.effects)
        if (held.focused)
          Object.assign(
            changes,
            beginFocus(id, details, held.formula ? JSON.parse(held.formula).spend : undefined),
          )
      }
      break
    }
    case 'scrounge': {
      title = 'Scrounge · ' + sp.name
      outcome = result?.ok ? 'Ingredient replenished' : 'Still out of ingredients'
      lines.push(...scroungePlan(s, c.mode, c.adjust).modifiers)
      if (result?.ok) changes.spent = s.spent.filter((key) => key !== id)
      if (result?.changes.stress) stress = gain(stress)
      break
    }
    case 'abandon':
      if (!c.exertion || s.stress >= 4) throw Error('No exertion to pay.')
      drop()
      outcome = 'Casting abandoned'
      stress = gain(stress)
      lines.push('Exertion costs 1 stress.')
      break
    case 'cast':
    case 'prepare': {
      const prepare = action === 'prepare'
      const p = plan(s, id, augmented ?? c, prepare, !!augmented)
      const failed = result && !result.ok
      offer = !!(
        failed &&
        !result.critical &&
        !p.unseen &&
        p.canRescue &&
        (!first || s.stress === 0)
      )
      const saved = offer && rescue
      awry = p.unseen || (!!failed && !saved)
      const stored = prepare && result?.ok && !p.unseen
      drop()
      if (c.ingredient) changes.spent = [...s.spent, id]
      if (c.exhaust) {
        Object.assign(changes, exposure(s, 'Exhausted'))
        lines.push(changes['conditions.Sick'] ? 'Become Sick.' : 'Become Exhausted.')
      }
      if (first) {
        stress = gain(stress)
        if (mode === 'pay' || mode === 'edge' || c.exertion) stress = gain(stress)
        if (saved) stress = gain(stress)
      } else if (result?.changes.stress || (c.exertion && failed) || saved) stress = gain(stress)
      if (result?.critical) stress = result.ok ? relieve(s, stress) : gain(stress)
      if (saved) lines.push('Took 1 stress to keep control.')
      if (p.unseen) lines.push('Unseen target.')
      if (prepare && !stored) lines.push('Preparation failed. The spell is released now.')
      // The last point is the preparation or focus cost. Resilience absorbs only net gains.
      const absorbed = stress >= s.stress && stress - s.stress < s.magnitude - s.resilience
      if (stored) {
        changes.prepared = [
          ...s.prepared,
          {
            id,
            details: p.details,
            focused: p.duration === 'Concentration',
            absorbed,
            formula: JSON.stringify({
              ...(augmented ?? c),
              mode: 'auto',
              ruling: undefined,
              adjust: undefined,
            }),
          },
        ]
        stress = gain(stress)
        outcome = 'Prepared · 1 action to release'
      } else {
        if (p.costly) stress = gain(stress)
        if (p.duration === 'Concentration') {
          Object.assign(changes, beginFocus(id, p.details, (augmented ?? c).spend))
          if (p.costly && absorbed) changes.resilientFocus = true
        }
        outcome = awry
          ? 'Cast awry · GM decides the effect'
          : saved
            ? 'Control regained'
            : result
              ? 'Controlled'
              : 'Cast · No roll'
      }
      lines.push(p.casting + ' · ' + p.details)
      if (p.used)
        lines.push(
          p.used +
            ' aug. · ' +
            Object.entries(p.sources)
              .filter(([, v]) => v)
              .map(([k, v]) => k + ' +' + v)
              .join(' · '),
        )
      if (odd)
        lines.push(
          'Unstable field · kept ' +
            odd +
            (augmented ? ' · 2 extra augmentations spent' : ' · assign 2 extra augmentations'),
        )
      if (c.helpers) lines.push(failed ? 'Each helper takes 1 stress.' : 'Helpers avoid stress.')
      if (c.dark)
        lines.push(
          'Resolve guilt separately. Power failure adds 2 stress. Critical failure also leaves you Tainted.',
        )
      if (c.subtle && !awry) lines.push('Secret beyond 3 yd. Psychic senses may still detect it.')
      if (p.contact) lines.push('Skin contact · Snag to resist.')
      if (p.target.endsWith('radius')) lines.push('Include allies in the area unless exempted.')
      if (p.base === 'Blast' && range.indexOf(p.reach) > 3)
        lines.push(
          'Beyond 100 yd, test Luck to hit. Miss by one tenth the distance. A critical miss veers toward allies.',
        )
      if (p.base !== 'Blast') lines.push(sp.effects)
      break
    }
    default:
      throw Error('Unknown spell action.')
  }
  if (stress !== s.stress) {
    changes.stress = stress
    lines.push('Stress · ' + stresses[s.stress] + ' → ' + stresses[stress])
  } else delete changes.stress
  return { title, outcome, lines, changes, offer, awry, odd, augmented }
}
