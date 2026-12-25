import { slug, type Skill } from './tables'
export const arms = ['Sword', 'Mace', 'Warhammer', 'Battleaxe']
export const tools = ['Shovel', 'Maul', 'Pick', 'Brush hook', 'Wood axe']
export const armour = ['Chainmail', 'Brigandine']
export const specials: Record<string, number> = {
  Shield: 10,
  Halberd: 6,
  Pollaxe: 6,
  Greataxe: 6,
  Spear: 6,
  Pike: 10,
  Crossbow: 10,
  'Heavy bow': 3,
  'Hunting bow': 2,
  Javelin: 6,
  Sling: 1,
  'Mechanical tools': 6,
  'Surgeon’s tools': 5,
}
export const bothHands = [
  'Halberd',
  'Pollaxe',
  'Pike',
  'Greataxe',
  'Heavy bow',
  'Hunting bow',
  'Crossbow',
]
export const ammunition: Record<string, string> = {
  Crossbow: 'Bolts',
  'Heavy bow': 'Arrows',
  'Hunting bow': 'Arrows',
  Sling: 'Stone bullets',
}
export function unavailable(name: string, oneArm: boolean, surgeon: boolean) {
  if (oneArm && (bothHands.includes(name) || name === 'Shield'))
    return 'One Arm prevents use of a shield or two-handed weapon.'
  if (!surgeon && name === 'Surgeon’s tools') return 'Requires Surgeon.'
}
function item(name: string, weightLb: number, quantity = 1, equipped = false) {
  const contents: Record<string, string> = {
    'Surgeon’s tools': 'Includes medicines',
    'Full waterskin': 'One gallon',
    Chainmail: 'Over a gambeson',
    Brigandine: 'Over a gambeson',
  }
  return {
    id: slug(name),
    name,
    quantity,
    weightLb,
    equipped,
    ...(contents[name] ? { notes: contents[name] } : {}),
  }
}
export const spearThrow = { notes: 'Piercing with Edge. Throw with Agility', range: 'Melee / 10 yd' }
const maimed = 'Maimed',
  wounded = 'Wounded'
function weapon(
  name: string,
  skill: Skill,
  damage: string,
  critical: string,
  notes = '',
  range = 'Melee',
  ammo = '',
  quantity = 1,
) {
  return {
    id: slug(name),
    name,
    skill,
    damage,
    critical,
    range,
    notes,
    ammunition: ammo ? { id: slug(ammo), name: ammo, quantity: 20 } : null,
    quantity,
  }
}
export function loadout(
  main: string,
  tool: string,
  mail: string,
  special: string,
  worn: boolean,
  shield: boolean,
  oneArm: boolean,
) {
  const ammo = ammunition[special]
  const items = [
    item('Black tabard', 1),
    item('Dagger', 1),
    item('Pack, cloak & clothes', 8),
    item('Day’s rations', 6, 3),
    item('Full waterskin', 9),
    item('Rope (10 yd)', 10),
    item('First aid pouch', 1),
  ]
  if (mail) items.push(item(mail, 40, 1, worn))
  if (main) items.push(item(main, 3, 1, true))
  if (tool) items.push(item(tool, 5))
  if (special) items.push(item(special, specials[special], special === 'Javelin' ? 3 : 1, shield))
  if (ammo) items.push(item(ammo, 2, 20))
  const weapons = [
    weapon('Unarmed', 'strength', 'Stunned', maimed, 'Snag vs armed'),
    weapon('Dagger', 'melee', wounded, 'Dying', 'Short. Throw with Agility', 'Melee / 10 yd'),
  ]
  if (main)
    weapons.push(
      ['Mace', 'Warhammer'].includes(main)
        ? weapon(main, 'melee', wounded, 'Dying', 'Piercing, heft')
        : weapon(
            main,
            'melee',
            maimed,
            'Slain',
            main === 'Battleaxe' && !oneArm ? 'Heft with both hands' : 'One hand',
          ),
    )
  if (ammo)
    weapons.push(
      weapon(
        special,
        'shooting',
        wounded,
        'Slain',
        special === 'Crossbow'
          ? 'Piercing, reload 1 action'
          : special === 'Heavy bow'
            ? 'Piercing, heavy, awkward'
            : special === 'Sling'
              ? 'Awkward'
              : 'Two hands',
        special === 'Heavy bow' ? '100/300 yd' : special === 'Crossbow' ? '80/240 yd' : '50/150 yd',
        ammo,
      ),
    )
  if (special === 'Javelin')
    weapons.push(weapon(special, 'shooting', maimed, 'Slain', 'Piercing, heavy', '20/60 yd', '', 3))
  if (special === 'Spear')
    weapons.push(weapon(special, 'melee', wounded, 'Dying', spearThrow.notes, spearThrow.range))
  if (special === 'Spear' && !oneArm)
    weapons.push(weapon('Spear (2H)', 'melee', maimed, 'Slain', spearThrow.notes, spearThrow.range))
  if (['Halberd', 'Pollaxe', 'Greataxe', 'Pike'].includes(special))
    weapons.push(
      weapon(
        special,
        'melee',
        special === 'Greataxe' ? 'Dying' : maimed,
        'Slain',
        special === 'Pike'
          ? 'Reach, heavy, awkward'
          : special === 'Greataxe'
            ? 'Heavy, impact, awkward'
            : 'Piercing, reach, hooked, awkward',
      ),
    )
  return {
    items,
    weapons,
    armour: {
      type: mail ? 'medium' : 'none',
      name: mail,
      equipped: !!mail && worn,
      shield: shield && special === 'Shield',
    },
  }
}

// Derived at display time so the original attack skill remains in portable files.
export function attackProfile(w: { name: string; skill: Skill }, skill: number, strength: number) {
  const limited = ['Pike', 'Greataxe', 'Heavy bow', 'Javelin'].includes(w.name) && strength < skill
  return {
    skill: limited ? ('strength' as const) : w.skill,
    rating: limited ? strength : skill,
  }
}
