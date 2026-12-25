import { z } from 'zod'
export const str = z.string().max(3000)
export const name = z.string().trim().min(1).max(240)
const id = z.string().regex(/^[a-z0-9-]{1,90}$/)
const int = z.int().nonnegative()
const skill = z.strictObject({ rating: z.int().min(30).max(99), advancement: z.boolean() })
const skillSet = z.strictObject({
  agility: skill,
  alertness: skill,
  command: skill,
  craft: skill,
  guile: skill,
  insight: skill,
  lore: skill,
  power: skill,
  stealth: skill,
  strength: skill,
  melee: skill,
  shooting: skill,
})
const trait = z.strictObject({ id, name, effect: name, choices: z.array(name).max(3) })
const object = { id, name, quantity: z.int().min(1).max(100) }
const weapon = z.strictObject({
  ...object,
  skill: skillSet.keyof(),
  damage: name,
  critical: name,
  range: name,
  ammunition: z.strictObject(object).nullable(),
  notes: str,
})
const spell = z.strictObject({
  id,
  name,
  root: str,
  energy: str,
  page: z.int().min(43).max(56),
  casting: name,
  range: name,
  target: name,
  duration: name,
  effects: name,
  components: z.array(name).max(2),
  augmentations: int,
  magnitude: z.int().positive().nullable(),
  prepared: z.boolean(),
  outOfIngredients: z.boolean(),
})
const empty = z.array(z.string()).length(0)
export const version = {
  schemaVersion: z.literal(1),
  rulesVersion: z.literal('3.1-20261109'),
  soldierId: z.uuid(),
  exportedAt: z.iso.datetime(),
}
export const soldierSchema = z.strictObject({
  format: z.literal('black-company.soldier'),
  ...version,
  purpose: z.literal('share'),
  codes: z.strictObject({ background: id, veteran: id, site: id, highlight: id, assignment: id }),
  nickname: name,
  rank: str,
  platoon: str,
  service: z.int().min(1).max(20),
  age: z.int().min(22).max(50),
  site: name,
  background: name,
  veteran: name,
  highlight: z.strictObject({ name, outcomes: z.array(name).max(2), story: name }),
  assignment: name,
  complaint: name,
  motivation: name,
  languages: z.array(name).min(1).max(6),
  appearance: str,
  scars: str,
  friends: str,
  enemies: str,
  publicNotes: str,
  skills: skillSet,
  luck: z.literal(50),
  feats: z.array(trait).min(1).max(2),
  flaws: z.array(trait).min(1).max(2),
  items: z
    .array(z.strictObject({ ...object, weightLb: int, equipped: z.boolean(), notes: str.optional() }))
    .min(1)
    .max(20),
  weightLb: z.number().positive(),
  armour: z.discriminatedUnion('type', [
    z.strictObject({ type: z.literal('medium'), name, shield: z.boolean(), equipped: z.boolean() }),
    z.strictObject({
      type: z.literal('none'),
      name: z.literal(''),
      shield: z.boolean(),
      equipped: z.literal(false),
    }),
  ]),
  weapons: z.array(weapon).min(3).max(6),
  coins: z.strictObject({ cp: z.int().min(1).max(100), sp: int, gp: int }),
  spells: z.array(spell).max(10),
  state: z.strictObject({
    stress: z.literal('No stress'),
    damage: z.literal('No damage'),
    conditions: empty,
    injuries: empty,
    infection: z.literal(false),
    treated: z.literal(false),
    dyingSuccess: z.literal(0),
    dyingFailure: z.literal(0),
  }),
})
export type Soldier = z.infer<typeof soldierSchema>
