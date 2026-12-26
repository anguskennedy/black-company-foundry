import { enchant, sick } from './arcana'
import { featsOf, flawsOf, count } from './service'
import type { Live, Test } from './play'
import { quality, reloadTime, equipmentContexts, weaponsFor, weaponKey } from './equipment'
import { cap, type Skill } from '../src/rules/tables'

export function trait(s: Live, name: string) {
  return featsOf(s).find((t) => t.name === name) ?? flawsOf(s).find((t) => t.name === name)
}
export const twoHanded = (t: Test) => quality(t.weapon?.id, 'Two hands')
export const reliefFlaws = [
  'Arrogant',
  'Cavalier',
  'Curious',
  'Driven',
  'Drunk',
  'Greedy',
  'The Itch',
  'Lawyer',
  'Lazy',
  'Obsessive',
  'Shy',
  'Smart-Ass',
  'Vindictive',
]
export function relief(s: Live, name: string) {
  if (!trait(s, name) || !reliefFlaws.includes(name)) throw Error('Choose a flaw on this soldier.')
  if (sick(s) || s.stress <= s.stressFloor || s.stress >= 5)
    throw Error('Stress relief is unavailable.')
  return { stress: s.stress - 1 }
}

export const daily = ['Cook', 'Dirges', 'Inspiring', 'Storyteller']
const abilities: [string, Skill, string, 'risk' | 'take' | 'exposure'][] = [
  ['Cook', 'craft', 'Supply a meal for the group', 'risk'],
  ['Dirges', 'power', 'Lead the battle song', 'risk'],
  ['Inspiring', 'insight', 'Rally companions', 'risk'],
  ['Storyteller', 'insight', 'Relieve listeners', 'risk'],
  ['Storyteller', 'lore', 'Relieve listeners', 'risk'],
  ['Runner', 'strength', 'March or give chase', 'risk'],
  ['Linguist', 'lore', 'Understand a language', 'take'],
  ['Treachery', 'guile', 'Ambush outside combat', 'risk'],
  ['Visions', 'insight', 'Seek a vision', 'take'],
  ['Phobia', 'command', 'Resist exposure', 'exposure'],
]
export function traitTests(s: Live): Test[] {
  return abilities.flatMap(([name, skill, detail, cost]) => {
    const item = trait(s, name)
    if (!item) return []
    const once = daily.includes(name)
    return [
      {
        id: 'feat-' + item.id + '-' + skill,
        name: name + ' · ' + cap(skill),
        skill,
        rating: s.skills[skill].rating,
        detail: [
          detail,
          ...item.choices,
          once ? 'Once per day' : '',
          cost === 'take' ? 'Take 1 stress' : 'Risk 1 stress',
        ]
          .filter(Boolean)
          .join(' · '),
        daily: once ? name : undefined,
        risk: cost === 'risk' ? name : undefined,
        take: cost === 'take' ? name : undefined,
        exposure: cost === 'exposure',
      },
    ]
  })
}

// Only offer circumstances the character actually has. The player confirms the fiction.
const situations: [string, string, string, number][] = [
  ['Etiquette', 'guile insight lore', 'Aristocracy', 1],
  ['Haggler', 'guile insight', 'Money at stake', 1],
  ['Hard Drinker', 'strength', 'Withstand intoxicants', 1],
  ['Horseborn', 'agility insight', 'Horses or mules', 1],
  ['Interrogator', 'command insight', 'Interrogate', 1],
  ['Joker', 'guile insight', 'Use humour', -1],
  ['Landwise', 'alertness', 'Find supplies or shelter', 1],
  ['Musical', 'guile insight', 'Use music', 1],
  ['Streetwise', 'guile insight lore', 'Low society', 1],
  ['Survivor', 'strength', 'Recovery or illness (GM ruling)', 1],
  ['Trick Bag', 'alertness luck', 'Arcane ingredients', 1],
  ['Ailing', 'strength', 'Resist exhaustion', -1],
  ['Bad Sight', '*', 'Clear sight beyond 10 yd', -1],
  ['Can’t Swim', '*', 'Swim', -1],
  ['Gullible', 'insight', 'Detect deception', -1],
  ['Hideous', '*', 'Unmasked persuasion or first impression', -1],
  ['Sour', 'guile insight', 'Strangers, except intimidation', -1],
  ['Unhinged', 'command guile insight', 'Persuasion or trust', -1],
  ['Guilty', '*', 'Intimidation', -1],
]
export function circumstances(s: Live, t: Test) {
  const list = situations
    .filter(
      ([name, skills]) => trait(s, name) && (skills === '*' || skills.split(' ').includes(t.skill)),
    )
    .map(([name, , label, value]) => ({ name, label, value }))
    .concat(equipmentContexts(s, t))
  if (['aid', 'stitches', 'surgery', 'medicine', 'rest', 'recover'].includes(t.id)) {
    list.push(
      { name: 'Low supplies or bad conditions', label: 'GM confirms one Snag', value: -1 },
      { name: 'Expert treatment and nursing', label: 'GM confirms one Edge', value: 1 },
    )
  }
  // Named hazards and recovery tests know their purpose. Only ask on open-ended tasks.
  if (t.id === t.skill || t.id === 'group') {
    if (t.skill === 'craft' && enchant(s, 'shaping'))
      list.push({ name: 'Shaping', label: 'Build or repair', value: 1 })
    if (t.skill === 'strength' && s.magnitude)
      list.push({ name: 'Magnitude', label: 'Withstand or recover from damage', value: 1 })
  }
  return list
}
export function edges(s: Live, t: Test) {
  const plus: string[] = []
  if (t.skill === 'luck' && trait(s, 'Lucky')) plus.push('Lucky')
  if (t.risk === 'Specialist') plus.push('Specialist')
  return plus
}
export function requiredRisk(s: Live, t: Test) {
  return t.skill === 'alertness' && trait(s, 'Nervous') ? 'Nervous' : t.exposure ? 'Phobia' : ''
}
export function techniques(s: Live, t: Test, combat: boolean) {
  const opts: string[] = []
  const add = (key: string) => {
    if (trait(s, key)) opts.push(key)
  }
  if (t.risk || t.take || requiredRisk(s, t)) return []
  const spec = trait(s, 'Specialist')
  if (spec?.choices[0]?.toLowerCase() === t.skill) add('Specialist')
  if (quality(t.weapon?.id, 'Heft')) opts.push('Heft')
  if (t.id === 'escape') add('Runner')
  if (!combat) return opts
  if (t.weapon || t.id === 'dodge') add('Nimble')
  if (!t.weapon) return opts
  if (t.weapon.id === 'sling') add('Catch This!')
  if (t.skill === 'melee' && !t.ranged && !quality(t.weapon.id, 'Heavy')) add('Heavy Hitter')
  if (t.weapon.id === 'unarmed') add('Scrapper')
  if (t.skill === 'shooting' && reloadTime(t.weapon.id)) add('Rapid Reload')
  if (['unarmed', 'dagger', 'hatchet', 'handaxe', 'knife'].includes(t.weapon.id))
    add('Vicious Fighter')
  if (
    !s.shield &&
    !t.ranged &&
    !twoHanded(t) &&
    t.weapon.id !== 'unarmed' &&
    !trait(s, 'One Arm') &&
    !(s.damage >= 3 && s.injuries.some((i) => i.endsWith(' arm'))) &&
    weaponsFor(s).some(
      (w) =>
        count(s, w.id) > 0 &&
        weaponKey(w.id) !== weaponKey(t.weapon!.id) &&
        w.id !== 'unarmed' &&
        w.skill === 'melee' &&
        !quality(w.id, 'Two hands') &&
        [w.id, t.weapon!.id].some((id) => ['dagger', 'hatchet', 'handaxe', 'knife'].includes(id)),
    )
  )
    add('Dual Weapons')
  return opts
}
export function technique(s: Live, t: Test, selected?: string, combat = false): Test {
  if (!selected) return t
  if (!techniques(s, t, combat).includes(selected))
    throw Error('This feat does not apply to this test.')
  const skill =
    selected === 'Heavy Hitter' || selected === 'Runner'
      ? 'strength'
      : selected === 'Scrapper'
        ? 'agility'
        : t.skill
  return {
    ...t,
    skill,
    rating: skill === 'luck' ? 50 : s.skills[skill].rating,
    risk: selected,
    extraDamage: ['Dual Weapons', 'Vicious Fighter', 'Catch This!', 'Heft'].includes(selected)
      ? 1
      : 0,
  }
}
export function traitFactors(s: Live, t: Test, chosen: string[] = []) {
  const plus = edges(s, t),
    minus: string[] = []
  const available = circumstances(s, t)
  if (!Array.isArray(chosen) || chosen.some((k) => !available.some((x) => x.name === k)))
    throw Error('Check the selected circumstances.')
  for (const x of available) if (chosen.includes(x.name)) (x.value > 0 ? plus : minus).push(x.name)
  return { plus, minus }
}
