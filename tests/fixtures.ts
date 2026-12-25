import { createDraft, derive, record, type Draft } from '../src/rules/engine'
export const fixture = {
  agility: 60,
  alertness: 60,
  command: 50,
  craft: 50,
  guile: 40,
  insight: 70,
  lore: 30,
  power: 50,
  stealth: 50,
  strength: 50,
  melee: 70,
  shooting: 60,
}
export const spellbook = [
  'Blast (Fire)',
  'Dampening (Fire)',
  'Charm',
  'Animal Charm',
  'Resistance',
  'Obscurement',
  'Elements',
  'Wind Talent',
  'Sense',
  'Scrying',
]
export function example(caster = false, custom: Record<string, string | number> = {}): Draft {
  const answers: Record<string, string | number> = {
    background: caster ? 99 : 25,
    veteran: 63,
    highlight: 15,
    cost: 7,
    leader: 3,
    assignment: 8,
    skill1: 'Melee',
    skill2: 'Guile',
    skill3: 'Stealth',
    feat: caster ? 'Sorcerer' : 89,
    flaw: 18,
    extra: caster ? 'Take a second flaw' : 'No, one is enough',
    bonusflaw: 85,
    bonusflawFear: 'Heights',
    bonusfeat: 'Sorcerer',
    complaint: 9,
    site: 12,
    age: 4,
    motive: 8,
    offence: 2,
    nickname: caster ? 'Flint' : 'Stitch',
    region: 'Kale',
    style: 'Female',
    given: caster ? 15 : 6,
    weapon: 'Sword',
    tool: 'Shovel',
    special: caster ? 'Crossbow' : 'Surgeon’s tools',
    armour: 'Chainmail',
    worn: caster ? 'Carry it' : 'Wear it',
    coin: 42,
    ...Object.fromEntries(spellbook.map((n, i) => ['spell' + (i + 1), n])),
    ...custom,
  }
  let d = {
    ...createDraft(),
    id: caster ? '139be9db-e638-437c-b60a-af722448238b' : '2d1fead7-7e76-46e9-8341-07fb71b1cf2a',
  }
  for (let i = 0; i < 80; i++) {
    const q = derive(d).pending[0]
    if (!q)
      return {
        ...record(d, 'privateNotes', 'Private-only reminder', 'write'),
        step: 'review',
        finished: true,
      }
    const v = answers[q.key]
    if (!v || q.answer) throw Error(q.key + ' ' + q.reason)
    d = record(
      d,
      q.key,
      String(v),
      typeof v === 'number' ? 'manual' : q.free && !q.die ? 'write' : 'choice',
    )
  }
  throw Error('Unfinished')
}
