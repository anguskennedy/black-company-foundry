import type { Skill } from './tables'

// Player-facing summaries. Source locators stay in the tables and GM guide.
export const skillUses: Record<Skill, string> = {
  agility: 'Dodge a blow, climb a wall, ride, swim or throw a dagger.',
  alertness: 'Spot an ambush, stand watch, track a trail or find water.',
  command: 'Seize the initiative, steady the ranks or organise an attack.',
  craft: 'Fix gear, pick a lock, cook or build siege engines.',
  guile: 'Bluff a guard, pass in disguise or create a diversion.',
  insight: 'Read motives, catch a lie, sway someone or handle animals.',
  lore: 'Give first aid, read old texts or make sense of a new language.',
  power: 'Resist sorcery, endure guilt or control a spell.',
  stealth: 'Slip past sentries, hide in shadows or vanish into a crowd.',
  strength: 'Brawl, lift a burden, keep marching or recover from wounds.',
  melee: 'Fight up close with a blade, axe or polearm.',
  shooting: 'Hit a distant target with a bow, sling, crossbow or javelin.',
}

export function armNotes(oneArm: boolean): Record<string, string> {
  const crushing =
    'Wounded on a hit, Dying on a critical. Pierces medium armour. Risk 1 stress for an extra damage step.'
  const cutting = 'Maimed on a hit, Slain on a critical. Armour reduces the damage.'
  return {
    Sword: cutting + (oneArm ? '' : ' Works with a shield.'),
    Mace: crushing,
    Warhammer: crushing + ' Same rules as the mace.',
    Battleaxe:
      cutting +
      (oneArm
        ? ' One Arm rules out the two-handed grip.'
        : ' Grip it with both hands to risk 1 stress for an extra damage step.'),
  }
}
export const toolUses: Record<string, string> = {
  Shovel: 'Dig trenches or burial pits in loose ground.',
  Maul: 'Drive stakes or break up timber.',
  Pick: 'Break through hard ground or stone.',
  'Brush hook': 'Clear dense undergrowth and thorny tracks.',
  'Wood axe': 'Fell trees or split firewood.',
}
export const armourLooks: Record<string, string> = {
  Chainmail: 'A shirt of interlocking metal rings over a padded gambeson.',
  Brigandine: 'Overlapping metal plates riveted inside a coat, worn over a gambeson.',
}
export function specialNotes(oneArm: boolean, ratings: Record<Skill, number>): Record<string, string> {
  const polearm =
    'Maimed, Slain on a critical. Pierces medium armour. Can trade damage for Stunned to unhorse a rider. Edge beside two other reach weapons. Two hands, Snag in close quarters or on horseback.'
  const heavy = (skill: 'melee' | 'shooting') =>
    'Heavy · attack at ' +
    Math.min(ratings[skill], ratings.strength) +
    '% using the lower of ' +
    (skill === 'melee' ? 'Melee' : 'Shooting') +
    ' and Strength.'
  return {
    Shield:
      'Edge on melee attacks and Agility to avoid blows. Occupies a hand and blocks casting gestures.',
    Halberd: polearm,
    Pollaxe: polearm,
    Greataxe:
      'Dying, Slain on a critical. Edge against tight formations. Two hands, Snag in tight spaces or on horseback. ' +
      heavy('melee'),
    Spear:
      'Wounded in one hand, Dying on a critical. Pierces medium armour with an Edge. Throw up to 10 yd with Agility.' +
      (oneArm ? '' : ' Two hands deal Maimed, Slain on a critical.'),
    Pike:
      'Maimed, Slain on a critical. Edge beside two other reach weapons. Two hands, Snag in tight spaces or on horseback. ' +
      heavy('melee'),
    Crossbow:
      'Wounded, Slain on a critical · 80/240 yd. Pierces medium armour. Takes both hands and one action to reload.',
    'Heavy bow':
      'Wounded, Slain on a critical · 100/300 yd. Pierces medium armour. Two hands, Snag in tight spaces or on horseback. ' +
      heavy('shooting'),
    'Hunting bow':
      'Wounded, Slain on a critical · 50/150 yd. No reload action. Needs both hands and lacks piercing.',
    Javelin:
      'Maimed, Slain on a critical · 20/60 yd. Pierces medium armour. Only three throws before you need to recover them. ' +
      heavy('shooting'),
    Sling:
      'Wounded, Slain on a critical · 50/150 yd. Needs one hand. Snag in tight spaces or on horseback.',
    'Mechanical tools': 'For fine repairs and work on mechanisms. This uses your one special issue.',
    'Surgeon’s tools':
      'Medicines and instruments for surgery. Useful for treating a dying comrade with Lore.',
  }
}
