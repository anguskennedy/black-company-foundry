import { ward } from './arcana'
import { damage } from './play'

export type Arm = {
  name: string
  hit: number
  crit: number
  pierce?: boolean
  ignoreArmour?: boolean
  range?: number
  reload?: number
  notes?: string
}
const bow: Arm = { name: 'Crossbow', hit: 3, crit: 5, range: 80, reload: 1, pierce: true }
const halberd: Arm = {
  name: 'Halberd',
  hit: 3,
  crit: 5,
  pierce: true,
  notes: 'Reach · formation may add a Snag to defence.',
}
const spear = { name: 'Spear', hit: 3, crit: 5, notes: 'Piercing with an enemy Edge.' }

export const qualities = {
  Guarded: 'One separate attack per pair of unused Guarded foes.',
  Aggressive: 'One separate attack if the foe still has an action.',
  Cautious: 'Deal one less melee damage and take one less damage.',
  Vulnerable: 'Take one extra damage.',
  Nervous: 'Lower melee damage is included below.',
  Wary: 'Edge to defend against this foe.',
  Green: 'Edge to attack and defend against this foe.',
  Canny: 'Cancels one soldier Edge.',
  Shield: 'Snag to attack. A hit adds one damage step.',
  Armoured: 'Reduce damage by one unless pierced.',
  Blooded: 'Keeps fighting when Wounded.',
  Overpowering: 'Snag to defend against this foe.',
  Unsteady: 'One Unsteady ally retreats when a comrade falls.',
  Fearful: 'One Fearful ally flees when a comrade falls or retreats.',
  Hunter: 'Snag to ambush, detect, pursue or escape it.',
  'Heavy armour': 'Reduce weapon hits by two unless pierced.',
  'Plate armour': 'Reduce weapon hits by two, or one if pierced.',
  // Keep the original stored key for heavy plate on existing knights.
  Plate: 'Heavy plate · reduce weapon hits by two even when pierced.',
  Immense: 'Reduce hits by one even when pierced.',
  Hide: 'Reduce hits by two even when pierced.',
}
export type Quality = keyof typeof qualities
const profile = (name: string, traits: Quality[], ...weapons: Arm[]) => ({ name, traits, weapons })

// Published NPC weapon severities already include the profile's adjustments (pp. 32–34).
export const profiles = {
  watch: profile(
    'Town watch',
    ['Guarded', 'Nervous', 'Wary', 'Unsteady'],
    { ...spear, hit: 1, crit: 3 },
    { name: 'Hunting bow', hit: 2, crit: 3, range: 50 },
    { name: 'Bludgeon', hit: 1, crit: 3 },
  ),
  regular: profile(
    'Regular infantry',
    ['Guarded', 'Wary', 'Shield'],
    { name: 'Sword', hit: 2, crit: 4 },
    bow,
  ),
  heavy: profile(
    'Heavy infantry',
    ['Guarded', 'Armoured', 'Shield'],
    { name: 'Sword', hit: 3, crit: 5 },
    bow,
  ),
  partisan: profile(
    'Partisan',
    ['Guarded', 'Wary', 'Unsteady'],
    spear,
    {
      name: 'Heavy bow',
      hit: 3,
      crit: 5,
      pierce: true,
      range: 100,
      notes: 'Awkward in close quarters.',
    },
    { name: 'Dagger', hit: 2, crit: 4, notes: 'Short.' },
  ),
  guard: profile('Bodyguard', ['Aggressive', 'Armoured'], halberd, bow),
  elite: profile('Elite heavy infantry', ['Aggressive', 'Armoured', 'Blooded'], halberd, {
    name: 'Arbalest',
    hit: 4,
    crit: 5,
    pierce: true,
    range: 100,
    reload: 3,
  }),
  shock: profile(
    'Shock troop',
    ['Aggressive', 'Armoured', 'Blooded', 'Canny'],
    { name: 'Greataxe', hit: 4, crit: 5, notes: 'Soldiers gain an Edge in close quarters.' },
    { name: 'Javelin', hit: 3, crit: 5, range: 20, pierce: true },
  ),
  rioter: profile(
    'Rioter',
    ['Guarded', 'Green', 'Fearful', 'Nervous'],
    { name: 'Knife', hit: 1, crit: 3, notes: 'Short.' },
    { name: 'Rock', hit: 1, crit: 3, range: 10 },
  ),
  knight: profile(
    'Knight',
    ['Aggressive', 'Plate', 'Overpowering', 'Blooded'],
    { ...halberd, name: 'Poleaxe' },
    { name: 'Lance', hit: 3, crit: 5, pierce: true, notes: 'Mounted.' },
    { name: 'Dagger', hit: 2, crit: 4, notes: 'Short.' },
  ),
  wolf: profile('Wolf or war dog', ['Guarded', 'Hunter'], { name: 'Fangs', hit: 2, crit: 3 }),
  bear: profile('Large predator', ['Aggressive', 'Hunter', 'Immense'], {
    name: 'Claws',
    hit: 3,
    crit: 4,
  }),
  elephant: profile('War elephant', ['Guarded', 'Hunter', 'Hide'], {
    name: 'Trample',
    ignoreArmour: true,
    hit: 4,
    crit: 5,
    pierce: true,
  }),
}
export type Profile = keyof typeof profiles
export type Enemy = Partial<import('./arcana').Mystic> & {
  slots?: string[]
  usedSlots?: number[]
  magicFocus?: string
  exhausted?: boolean
  sick?: boolean
  profile: Profile
  damage: number
  retreated: boolean
  withdrawWounded?: boolean
  notes: string
  customName?: string
  customTraits?: Quality[]
  customWeapons?: Arm[]
}
export function profileFor(n: Enemy) {
  if (!n.customName || !n.customWeapons?.length) return profiles[n.profile]
  const traits = n.customTraits ?? []
  const cautious = traits.includes('Cautious') || traits.includes('Nervous')
  // A ranged-only profile still needs a legal counter at fighting range.
  const arms: Arm[] = n.customWeapons.some((w) => !w.range)
    ? n.customWeapons
    : [...n.customWeapons, { name: 'Unarmed', hit: 1, crit: 3, range: 0 }]
  const weapons = arms.map((w) =>
    cautious && !w.range ? { ...w, hit: Math.max(0, w.hit - 1), crit: Math.max(0, w.crit - 1) } : w,
  )
  return { name: n.customName, traits, weapons }
}
// Keep the selected slot stable for pending rolls and Undo. The token's
// encounter state changes how the knight uses the lance, not the actor's kit.
export function combatArms(n: Enemy, unhorsed = false): Arm[] {
  const profile = profileFor(n)
  if (!unhorsed || profile !== profiles.knight) return profile.weapons
  return profile.weapons.map((w) =>
    w.name === 'Lance'
      ? {
          name: 'Pike',
          hit: 3,
          crit: 5,
          pierce: false,
          notes: 'Unhorsed · use the lance as a pike. Reach.',
        }
      : w,
  )
}
export const has = (n: Enemy, trait: Quality) => profileFor(n).traits.includes(trait)
export const down = (n: Enemy) => n.damage >= (has(n, 'Blooded') ? 3 : 2)
export const out = (n: Enemy) => n.retreated || down(n)
export const armLabel = (w: Arm) =>
  [
    w.name,
    damage[w.hit] + ' / ' + damage[w.crit],
    w.ignoreArmour ? 'Ignores armour' : w.pierce ? 'Piercing' : '',
    w.range ? w.range + '/' + w.range * 3 + ' yd' : '',
    w.reload ? 'Reload ' + w.reload : '',
  ]
    .filter(Boolean)
    .join(' · ')

export function strike(n: Enemy, hit: number, piercing = false, bypass = false) {
  const armour = has(n, 'Hide')
    ? 2
    : has(n, 'Immense')
      ? 1
      : bypass
        ? 0
        : has(n, 'Plate')
          ? 2
          : has(n, 'Plate armour')
            ? piercing
              ? 1
              : 2
            : !piercing && has(n, 'Heavy armour')
              ? 2
              : !piercing && has(n, 'Armoured')
                ? 1
                : 0
  const after = Math.max(
    0,
    hit +
      Number(n.damage === 1) -
      armour -
      ward(n) -
      Number(has(n, 'Cautious')) +
      Number(has(n, 'Vulnerable')),
  )
  return after ? Math.min(5, Math.max(after, n.damage + 1)) : n.damage
}

export const ford: {
  key: string
  name: string
  profile: Profile
  x: number
  y: number
  notes: string
}[] = [
  {
    key: 'wick',
    name: 'Wick',
    profile: 'watch',
    x: 13,
    y: 9,
    notes: 'Block the stepping stones. Fall back to the cart if the line breaks.',
  },
  {
    key: 'brann',
    name: 'Brann',
    profile: 'regular',
    x: 15,
    y: 11,
    notes: 'Hold the southern approach behind the shield.',
  },
  {
    key: 'rusk',
    name: 'Sergeant Rusk',
    profile: 'guard',
    x: 18,
    y: 9,
    notes: 'Keep the Company west of the ford until the courier gets away.',
  },
  {
    key: 'kite',
    name: 'Kite',
    profile: 'partisan',
    x: 22,
    y: 6,
    notes: 'Cover the road with the heavy bow. Switch to spear in close quarters.',
  },
  {
    key: 'sedge',
    name: 'Sedge',
    profile: 'heavy',
    x: 23,
    y: 11,
    notes: 'Guard the cart. A loaded crossbow rests on the rail.',
  },
]
