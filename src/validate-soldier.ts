import type { Soldier } from './schema'
import {
  cap,
  skills,
  slug,
  tables,
  resolve,
  extraFeats,
  phobias,
  officer,
  inherent,
} from './rules/tables'
import { spells, spellIssue } from './rules/spells'
import { unavailable, specials, arms, tools, armour, loadout, spearThrow } from './rules/gear'
import { policy } from './rules/rulings'

export const check = (ok: unknown, msg: string) => {
  if (!ok) throw Error(msg)
}
const same = (a: unknown, b: unknown) => {
  const order = (_: string, x: unknown) =>
    typeof x === 'object' && x && !Array.isArray(x)
      ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b)))
      : x
  return JSON.stringify(a, order) === JSON.stringify(b, order)
}
// Upgrade only the precise legacy values, preserving all other fields for validation.
export function updateRuleText(s: Soldier) {
  return {
    ...s,
    spells: s.spells.map((spell) =>
      spell.name === 'Abjuration' &&
      spell.effects === 'Ward against ghosts and lesser demons. Combat ends the ward.'
        ? { ...spell, effects: spells.find((candidate) => candidate.name === 'Abjuration')!.effects }
        : spell,
    ),
    weapons: s.weapons.map((w) =>
      w.name === 'Spear (2H)' && w.notes === 'Piercing with Edge' && w.range === 'Melee'
        ? { ...w, ...spearThrow }
        : w,
    ),
  }
}
export function validate(s: Soldier) {
  s = updateRuleText(s)
  const has = (label: string) => s.feats.some((f) => f.name === label)
  const one = s.flaws.some((f) => f.name === 'One Arm')
  const bg = tables.background.rows.find((o) => o.label === s.background)
  const h = tables.highlight.rows.find((o) => o.label === s.highlight.name)
  const a = [...tables.assignment.rows, officer].find((o) => o.label === s.assignment)
  check(
    bg &&
      h &&
      a &&
      resolve(tables.site, s.service).label === s.site &&
      s.age > s.service + policy.baseAge &&
      s.age <= s.service + policy.baseAge + 10,
    'Invalid background, history or service.',
  )
  check(
    s.codes.background === slug(s.background) &&
      s.codes.assignment === slug(s.assignment) &&
      s.codes.veteran === slug(s.veteran) &&
      s.codes.site === slug(s.site) &&
      s.codes.highlight === 'highlight-' + h!.end,
    'History IDs and labels disagree.',
  )
  check(
    inherent.includes(s.background)
      ? s.veteran === s.background
      : tables.veteran.rows.some((o) => o.label === s.veteran),
    'Invalid veteran history.',
  )
  const followups = []
  if (h!.end === 19) followups.push(tables.hero)
  const deed = h!.end === 19 ? tables.hero.rows.find((o) => o.label === s.highlight.outcomes[0]) : h
  if (deed?.end === 5) followups.push(tables.duty)
  if (deed?.end === 15) followups.push(tables.cost, tables.leader)
  if (deed?.end === 16) followups.push(tables.rival)
  if (deed?.end === 17) followups.push(tables.crime)
  check(
    s.highlight.outcomes.length === followups.length &&
      followups.every((t, i) => t.rows.some((o) => o.label === s.highlight.outcomes[i])),
    'Missing or invalid highlight outcome.',
  )
  const changes = skills.map(
    (k, i) =>
      s.skills[k].rating -
      bg!.ratings![i] -
      [...h!.bonus!, ...a!.bonus!].filter((v) => v === k).length * 10,
  )
  check(
    changes.every((n, i) => n === 0 || (n === 10 && s.skills[skills[i]].rating <= 70)) &&
      changes.filter(Boolean).length === 3,
    'Skill totals do not match the three increases.',
  )
  check(s.feats.length === s.flaws.length, 'A bonus feat needs a second flaw.')
  for (const [list, pool] of [
    [s.feats, [...tables.feat.rows, ...extraFeats]],
    [s.flaws, tables.flaw.rows],
  ] as const) {
    for (const f of list) {
      check(
        f.id === slug(f.name) &&
          pool.some((r) => r.label === f.name && !r.skip) &&
          (f.name === 'Sorcerer' || list.filter((x) => x.id === f.id).length === 1),
        'Invalid trait or duplicate selection.',
      )
      if (f.name === 'Initiate' || f.name === 'Specialist')
        check(f.choices[0] === 'GM approved', 'Missing GM approval.')
      if (f.name === 'Specialist')
        check(f.choices.length === 3 && skills.map(cap).includes(f.choices[1]), 'Incomplete specialty.')
      if (f.name === 'Driven') check(f.choices[0], 'Missing vow.')
      if (f.name === 'Phobia') check(phobias.includes(f.choices[0]), 'Missing fear.')
    }
  }
  if (has('Sorcerer')) check(policy.eligibility.includes(s.background), 'Unqualified Sorcerer.')
  const n = s.feats.reduce((n, f) => n + (f.name === 'Sorcerer' ? 5 : f.name === 'Initiate' ? 2 : 0), 0)
  check(
    n === s.spells.length && (!(has('Trick Bag') || has('Spell Expert')) || n > 0),
    'Spell entitlement does not match feats.',
  )
  const known: typeof spells = []
  for (const spell of s.spells) {
    const source = spells.find((o) => o.id === spell.id)
    if (
      !source ||
      !same({ ...spell, prepared: false, outOfIngredients: false, magnitude: null }, source) ||
      spellIssue(source, known)
    )
      throw Error('Unknown spell, duplicate or missing prerequisite.')
    known.push(source)
  }
  const expert = s.feats.find((f) => f.name === 'Spell Expert')
  if (expert)
    check(
      s.spells.some((o) => o.name === expert.choices[0]),
      'Expertise requires a known spell.',
    )
  const items = s.items.map((i) => i.name),
    special = items.filter((k) => Object.hasOwn(specials, k))
  const main = arms.find((n) => items.includes(n)),
    tool = tools.find((n) => items.includes(n))
  check(
    main &&
      tool &&
      (s.armour.type === 'none' || armour.includes(s.armour.name)) &&
      special.length === 1 &&
      !unavailable(special[0], one, has('Surgeon')),
    'Missing or ineligible equipment.',
  )
  const kit = loadout(main!, tool!, s.armour.name, special[0], s.armour.equipped, s.armour.shield, one)
  check(
    kit.armour.shield === s.armour.shield &&
      same(kit.items, s.items) &&
      same(kit.weapons, s.weapons) &&
      s.weightLb === s.items.reduce((v, i) => v + i.weightLb, 0) + s.coins.cp / 16,
    'Equipment, weapons or weights disagree.',
  )
  return s
}
