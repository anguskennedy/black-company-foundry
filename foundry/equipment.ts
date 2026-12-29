import { slug } from '../src/rules/tables'
import { armour, loadout, specials, tools } from '../src/rules/gear'
import type { Live, Test } from './play'
import type { Soldier } from '../src/schema'

// The actor's immutable enlistment remains the source for issued weapons.
// Additional profiles are keyed by the stack they consume, including alternate grips.
type Weapon = Soldier['weapons'][number]
type Quality =
  | 'Short'
  | 'Thrown'
  | 'Precise'
  | 'Piercing'
  | 'Heft'
  | 'Awkward'
  | 'Reach'
  | 'Hooked'
  | 'Heavy'
  | 'Impact'
  | 'Two hands'
  | 'Piercing with Edge'
  | 'Mounted'
type Profile = Weapon & { qualities: Quality[]; reload: number; stack: string }
const profiles: Record<string, Profile> = {}
const severity = ['', 'Stunned', 'Wounded', 'Maimed', 'Dying', 'Slain']
function arm(
  names: string,
  hit: number,
  qualities: Quality[] = [],
  range = 0,
  ammo = '',
  reload = 0,
  stack = '',
) {
  for (const name of names.split('|')) {
    const id = slug(name)
    const skill = range ? 'shooting' : 'melee'
    profiles[id] = {
      id,
      name,
      stack: stack || id,
      skill,
      quantity: 1,
      damage: severity[hit],
      critical: severity[range && hit === 2 && name !== 'Hand crossbow' ? 5 : Math.min(5, hit + 2)],
      range: range
        ? range + '/' + range * 3 + ' yd'
        : qualities.includes('Thrown')
          ? 'Melee / 10 yd'
          : 'Melee',
      ammunition: ammo ? { id: slug(ammo), name: ammo, quantity: 20 } : null,
      notes: [...qualities, reload ? 'Reload ' + reload : ''].filter(Boolean).join(', '),
      qualities,
      reload,
    }
  }
}
arm('Club', 1)
arm('Dagger|Knife|Handaxe|Hatchet', 2, ['Short', 'Thrown'])
arm('Mercy dagger|Shortsword', 2, ['Short', 'Precise'])
arm('Mace|Warhammer', 2, ['Piercing', 'Heft'])
arm('Spear', 2, ['Piercing with Edge', 'Thrown'])
arm('Sword|Battleaxe', 3)
arm('Lance', 4, ['Piercing', 'Mounted'])
arm('Quarterstaff', 2, ['Two hands'])
arm('Spear (2H)', 3, ['Two hands', 'Piercing with Edge', 'Thrown'], 0, '', 0, 'spear')
arm('Longsword', 3, ['Two hands', 'Heft'])
arm('Battleaxe (2H)', 3, ['Two hands', 'Heft'], 0, '', 0, 'battleaxe')
arm('Halberd|Pollaxe|Poleaxe|Polehammer', 3, [
  'Two hands',
  'Piercing',
  'Awkward',
  'Reach',
  'Hooked',
])
arm('Glaive|Fauchard|Voulge|War scythe', 3, ['Two hands', 'Awkward', 'Reach'])
arm('Pike', 3, ['Two hands', 'Awkward', 'Reach', 'Heavy'])
arm('Lance (afoot)', 3, ['Two hands', 'Awkward', 'Reach', 'Heavy'], 0, '', 0, 'lance')
arm('Greataxe|Bardiche|Long axe|Greatsword', 4, ['Two hands', 'Awkward', 'Heavy', 'Impact'])
arm('Rock', 1, [], 10)
arm('Javelin', 3, ['Piercing', 'Heavy'], 20)
arm('Hand crossbow', 2, [], 10, 'Bolts')
arm('Sling', 2, ['Awkward'], 50, 'Stone bullets')
arm('Hunting bow', 2, ['Two hands'], 50, 'Arrows')
arm('Light crossbow', 2, ['Two hands'], 50, 'Bolts')
arm('Crossbow', 2, ['Two hands', 'Piercing'], 80, 'Bolts', 1)
arm('Heavy bow', 2, ['Two hands', 'Piercing', 'Heavy', 'Awkward'], 100, 'Arrows')
arm('Composite bow', 2, ['Two hands', 'Piercing', 'Heavy'], 100, 'Arrows')
arm('Arbalest', 3, ['Two hands', 'Piercing', 'Awkward'], 100, 'Bolts', 3)
export const weaponKey = (id: string) => profiles[id]?.stack ?? id
export const quality = (id: string | undefined, q: Quality) =>
  !!id && !!profiles[id]?.qualities?.includes(q)
export const reloadTime = (id: string) => profiles[id]?.reload ?? 0
export function weaponsFor(s: Live): Weapon[] {
  const list = [...s.enlistment.weapons]
  const ids = new Set(list.map((x) => x.id))
  const stacks = new Set((s.stock.length ? s.stock : s.enlistment.items).map((x) => x.id))
  for (const w of Object.values(profiles)) {
    if (stacks.has(w.stack) && !ids.has(w.id)) list.push(w)
  }
  return list
}
export const armours = [
  {
    id: 'light-armour',
    name: 'Light armour',
    normal: 1,
    piercing: 0,
    agility: false,
    stifling: false,
  },
  {
    id: 'medium-armour',
    name: 'Medium armour',
    normal: 1,
    piercing: 0,
    agility: false,
    stifling: false,
  },
  {
    id: 'heavy-armour',
    name: 'Heavy armour',
    normal: 2,
    piercing: 1,
    agility: true,
    stifling: true,
  },
  {
    id: 'medium-plate',
    name: 'Medium plate',
    normal: 2,
    piercing: 1,
    agility: false,
    stifling: false,
  },
  { id: 'heavy-plate', name: 'Heavy plate', normal: 3, piercing: 2, agility: true, stifling: true },
  { id: 'full-plate', name: 'Full plate', normal: 3, piercing: 3, agility: true, stifling: false },
]
export function armourFor(id: string) {
  if (id === 'chainmail' || id === 'brigandine') return armours[1]
  return armours.find((x) => x.id === id)
}
export const wornId = (s: Live) => s.armourId || slug(s.enlistment.armour.name)
export const wornArmour = (s: Live) => (s.worn ? armourFor(wornId(s)) : undefined)
export const wornName = (s: Live) =>
  s.worn
    ? s.stock.find((x) => x.id === wornId(s))?.name ||
      (!s.armourId && s.enlistment.armour.name) ||
      wornArmour(s)?.name ||
      'Medium armour'
    : 'Unarmoured'
export function protection(s: Live, piercing: boolean, die?: number) {
  const a = wornArmour(s)
  if (!a || (a.id === 'light-armour' && (!die || die % 2 === 0))) return 0
  return piercing ? a.piercing : a.normal
}
export function armourNote(id: string) {
  const a = armourFor(id)
  if (!a) return ''
  return [
    '−' + a.normal + ' ordinary',
    a.piercing ? '−' + a.piercing + ' vs piercing' : 'No protection vs piercing',
    a.id === 'light-armour' ? 'Odd rolls only' : 'Stealth Snag · No sprinting or swimming',
    a.agility ? 'Agility Snag' : '',
    a.stifling ? 'Snag to resist exhaustion' : '',
    'Blocks casting gestures',
  ]
    .filter(Boolean)
    .join(' · ')
}
type Entry = { id: string; name: string; group: string; lb?: number; detail: string }
export const catalogue: Entry[] = [
  ...Object.values(profiles)
    .filter((w) => w.stack === w.id)
    .map((w) => ({
      id: w.id,
      name: w.name,
      group: w.skill === 'shooting' ? 'Ranged' : 'Melee',
      lb:
        w.id === 'javelin'
          ? 2
          : (
              { Sword: 3, Mace: 3, Warhammer: 3, Battleaxe: 3, Dagger: 1, ...specials } as Record<
                string,
                number
              >
            )[w.name],
      detail: [
        w.damage + ' / ' + w.critical,
        w.range,
        w.notes,
        w.ammunition?.name ? 'Requires ' + w.ammunition.name.toLowerCase() : '',
      ]
        .filter(Boolean)
        .join(' · '),
    })),
  ...armours.map((a) => ({
    id: a.id,
    name: a.name,
    group: 'Armour',
    lb: a.id === 'medium-armour' ? 40 : undefined,
    detail: armourNote(a.id),
  })),
  {
    id: 'shield',
    name: 'Shield',
    group: 'Armour',
    lb: 10,
    detail: 'One free hand · Edge in melee and defence',
  },
  ...['Arrows', 'Bolts', 'Stone bullets'].map((name) => ({
    name,
    id: slug(name),
    group: 'Ammunition',
    lb: 0.1,
    detail: 'Shared by weapons using this ammunition.',
  })),
]
// Keep issue weights and IDs identical to the portable Soldier's starting kit.
const kit = (tool = '', mail = '', special = '') =>
  loadout('', tool, mail, special, false, false, false).items
const supplies = [
  ...kit(),
  ...tools.map((name) => kit(name).at(-1)!),
  ...armour.map((name) => kit('', name).at(-1)!),
  ...['Mechanical tools', 'Surgeon’s tools'].map((name) => kit('', '', name).at(-1)!),
]
export const stockCatalogue: Entry[] = [
  ...catalogue,
  ...supplies
    .filter((item) => !catalogue.some((entry) => entry.id === item.id))
    .map((item) => ({
      id: item.id,
      name: item.name,
      group: armour.includes(item.name) ? 'Armour' : 'Supplies',
      lb: item.weightLb / item.quantity,
      detail: [item.notes, armourNote(item.id)].filter(Boolean).join(' · '),
    })),
]

// Paths into Foundry's installed icon library. Use the stable equipment key so
// a GM can rename a template without losing its illustration.
const art: Record<string, string> = {
  club: 'weapons/clubs/club-banded-brown',
  dagger: 'weapons/daggers/dagger-simple-black',
  knife: 'weapons/daggers/knife-green',
  handaxe: 'weapons/axes/axe-battle-black',
  hatchet: 'tools/hand/hatchet-steel-grey',
  'mercy-dagger': 'weapons/daggers/dagger-straight-thin-black',
  shortsword: 'weapons/swords/shortsword-guard',
  mace: 'weapons/maces/mace-flanged-steel-grey',
  warhammer: 'weapons/hammers/hammer-war-rounding',
  spear: 'weapons/polearms/spear-flared-steel',
  sword: 'weapons/swords/sword-guard-worn-brown',
  battleaxe: 'weapons/axes/axe-battle-worn',
  lance: 'weapons/polearms/pike-flared-red',
  quarterstaff: 'weapons/staves/staff-simple-brown',
  longsword: 'weapons/swords/greatsword-crossguard-steel',
  halberd: 'weapons/polearms/halberd-worn-steel',
  pollaxe: 'weapons/axes/axe-hammer-blackened',
  poleaxe: 'weapons/polearms/halberd-crescent-small-spiked',
  polehammer: 'weapons/hammers/hammer-war-spiked',
  glaive: 'weapons/polearms/glaive-simple',
  fauchard: 'weapons/polearms/glaive-hooked-steel',
  voulge: 'weapons/polearms/glaive-simple-hooked',
  'war-scythe': 'weapons/sickles/scythe-curved-steel',
  pike: 'weapons/polearms/spear-flared-worn-grey',
  greataxe: 'weapons/axes/axe-double-simple-worn-black',
  bardiche: 'weapons/polearms/halberd-curved-steel',
  'long-axe': 'weapons/axes/axe-broad-worn',
  greatsword: 'weapons/swords/greatsword-crossguard-silver',

  rock: 'commodities/stone/rock-chunk-grey',
  javelin: 'weapons/polearms/javelin-simple',
  'hand-crossbow': 'weapons/crossbows/handcrossbow-black',
  sling: 'weapons/slings/sling-leather',
  'hunting-bow': 'weapons/bows/shortbow-leather',
  'light-crossbow': 'weapons/crossbows/crossbow-simple-brown',
  crossbow: 'weapons/crossbows/crossbow-loaded-black',
  'heavy-bow': 'weapons/bows/longbow-recurve-brown',
  'composite-bow': 'weapons/bows/bow-recurve-black',
  arbalest: 'weapons/crossbows/crossbow-heavy-black',
  arrows: 'containers/ammunition/arrows-quiver-brown',
  bolts: 'weapons/ammunition/arrows-war-white',
  'stone-bullets': 'weapons/ammunition/shot-round-brown',

  'light-armour': 'equipment/chest/breastplate-quilted-brown',
  'medium-armour': 'equipment/chest/breastplate-banded-leather-brown',
  'heavy-armour': 'equipment/chest/breastplate-banded-steel-grey',
  'medium-plate': 'equipment/chest/breastplate-cuirass-steel-grey',
  'heavy-plate': 'equipment/chest/breastplate-layered-steel-black',
  'full-plate': 'equipment/chest/breastplate-gorget-steel',
  shield: 'equipment/shield/buckler-wooden-boss-steel',
  chainmail: 'equipment/chest/breastplate-scale-grey',
  brigandine: 'equipment/chest/breastplate-rivited-red',

  'black-tabard': 'equipment/back/cloak-heavy-black-red',
  'pack-cloak-clothes': 'containers/bags/pack-leather-brown',
  'days-rations': 'consumables/grains/breadsticks-crackers-wrapped-ration-brown',
  'full-waterskin': 'sundries/survival/waterskin-leather-brown',
  'rope-10-yd': 'sundries/survival/rope-coiled-wrapped-brown',
  'first-aid-pouch': 'containers/bags/pouch-leather-gold-red',
  shovel: 'tools/hand/shovel-spade-steel-brown-grey',
  maul: 'weapons/hammers/hammer-double-wood',
  pick: 'tools/hand/pickaxe-worn-steel-grey',
  'brush-hook': 'tools/hand/sickle-worn-steel-grey',
  'wood-axe': 'weapons/axes/axe-broad-black',
  'mechanical-tools': 'tools/hand/lockpicks-steel-grey',
  'surgeons-tools': 'tools/medical/toolkit-surgical-pink',
}
const legacyIcons: Record<string, string> = {
  Melee: 'sword',
  Ranged: 'target',
  Armour: 'shield',
  Ammunition: 'barrel',
  Supplies: 'item-bag',
}
export const equipmentItems = stockCatalogue.map(({ id, name, group, lb }) => ({
  name,
  group,
  img: 'icons/' + art[id] + '.webp',
  type: 'equipment',
  system: { key: id, lb: lb ?? null, notes: '' },
}))
export function catalogueImage(key: string | null, current: string) {
  const entry = equipmentItems.find((item) => item.system.key === key)
  if (entry && current === 'icons/svg/' + legacyIcons[entry.group] + '.svg') return entry.img
  return current
}
export function missingEquipment(existing: { name: string; system: { key?: string | null } }[]) {
  return equipmentItems.filter(
    ({ name, system }) =>
      !existing.some(
        (item) =>
          item.system.key === system.key || item.name.trim().toLowerCase() === name.toLowerCase(),
      ),
  )
}

export function equipmentContexts(s: Live, t: Test) {
  const id = t.weapon?.id
  const list: { name: string; label: string; value: number }[] = []
  if (quality(id, 'Reach'))
    list.push({ name: 'Reach', label: 'Close formation with 2+ other Reach weapons', value: 1 })
  if (quality(id, 'Impact'))
    list.push({ name: 'Impact', label: 'Enemy in tight formation', value: 1 })
  if (quality(id, 'Awkward'))
    list.push({ name: 'Awkward', label: 'Tight quarters or horseback', value: -1 })
  if (t.skill === 'strength' && !t.weapon && wornArmour(s)?.stifling)
    list.push({ name: 'Stifling', label: 'Resist exhaustion', value: -1 })
  return list
}
