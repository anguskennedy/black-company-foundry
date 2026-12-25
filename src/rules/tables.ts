import backgrounds from './backgrounds.json' with { type: 'json' }
import names from './names.json' with { type: 'json' }
import { policy } from './rulings'
export const version = '3.1-20261109'
export const skills = [
  'agility',
  'alertness',
  'command',
  'craft',
  'guile',
  'insight',
  'lore',
  'power',
  'stealth',
  'strength',
  'melee',
  'shooting',
] as const
export type Skill = (typeof skills)[number]
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
export const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’'!]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-$/, '')
export type Row = {
  end: number
  label: string
  hint?: string
  bonus?: Skill[]
  ratings?: number[]
  suggestion?: string
  gm?: boolean
  skip?: string
}
type Entry = [number, string, string?]
const rows = (entries: Entry[]): Row[] => entries.map(([end, label, hint]) => ({ end, label, hint }))
const bonus = (label: string, ...bonus: Skill[]) => ({ label, bonus })
const events = [
  bonus('Held a remote outpost', 'craft', 'shooting'),
  bonus('Endured a wilderness posting', 'lore', 'strength'),
  bonus('Spent months on enemy ground', 'alertness', 'stealth'),
  bonus('Lived undercover behind enemy lines', 'stealth', 'stealth'),
  bonus('Drew a special assignment', 'command', 'power'),
  bonus('Survived an uprising', 'command', 'shooting'),
  bonus('Survived a revolt against terrible odds', 'melee', 'stealth'),
  bonus('Led the assault', 'melee', 'power'),
  bonus('Rode with the cavalry beyond the walls', 'agility', 'insight'),
  bonus('Alone survived a squad massacre', 'agility', 'alertness'),
  bonus('Carried dispatches for headquarters', 'agility', 'command'),
  bonus('Assisted the surgeons at headquarters', 'craft', 'lore'),
  bonus('Took the blame for a disastrous battle', 'guile', 'insight'),
  bonus('Spent months building and breaking siege works', 'craft', 'strength'),
  bonus('Paid for a superior’s mistake', 'alertness', 'insight'),
  bonus('Repeatedly clashed with a superior', 'power', 'stealth'),
  bonus('Served time in prison', 'alertness', 'command'),
  bonus('Became a compulsive gambler', 'guile', 'guile'),
  bonus('Decorated for heroism', 'power', 'power'),
  bonus('Spent quiet years in garrison', 'guile', 'stealth'),
].map((r, i) => ({ ...r, end: i + 1 }))
export const inherent = [policy.noble, 'Brigand', 'Healer', 'Shaman', 'Soldier', 'Sorcerer']
export const regions = [
  'Beryl or Opal',
  'Rebosa',
  'Kale',
  'Weeks',
  'Rail or Rye',
  'Elm or Charm',
  'The Salient',
  'Forsberg or Lords',
]
export const styles = ['Female', 'Male']
// Accept the original private name labels in saved decisions and backups.
export const nameColumn = (s: string) => (s === 'Feminine' ? 'Female' : s === 'Masculine' ? 'Male' : s)
export const nameRows = (region: string, style: string) =>
  Array.from({ length: 20 }, (_, i) => ({
    end: i + 1,
    label: names[i * 2 + styles.indexOf(style)][regions.indexOf(region)],
  }))
export const phobias = [
  'Being alone',
  'Blood',
  'The dead',
  'Enclosure',
  'Fire',
  'Heights',
  'Loud noises',
  'Sickness',
  'Sorcery',
  'Vermin',
]
export const nicknames = [
  'Tin Cup',
  'Knuckles',
  'Sparrow',
  'Bootlace',
  'Rations',
  'Pigeon',
  'Nails',
  'Splinter',
  'Soot',
  'Duchess',
  'Choirboy',
  'Thimble',
  'Pious',
  'Gravy',
  'Velvet',
  'Cinder',
  'Supper',
  'Hush',
  'Tallow',
  'Dimple',
]
export const feats = rows([
  [1, 'Catch This!', 'Risk stress for +1 sling damage.'],
  [4, 'Cook', 'Daily, risk stress on Craft to ease the mess’s stress with a meal.'],
  [7, 'Dirges', 'Daily, risk stress on Power to relieve singers of 1 stress.'],
  [
    8,
    'Disguises',
    'Conceal yourself to escape notice or surprise a foe. Influence test needs GM ruling.',
  ],
  [10, 'Dual Weapons', 'With a light off-hand blade or hatchet, risk stress for +1 damage.'],
  [11, 'Etiquette', 'Edge on Guile, Insight or Lore among nobles.'],
  [15, 'Haggler', 'Edge on Guile or Insight in money matters.'],
  [21, 'Hard Drinker', 'Edge on Strength to withstand intoxicants.'],
  [26, 'Heavy Hitter', 'Risk stress to attack with Strength in place of Melee.'],
  [29, 'Horseborn', 'Edge on Agility or Insight with horses and mules.'],
  [32, 'Inspiring', 'Daily, risk stress on Insight to ease each comrade’s stress by 1.'],
  [35, 'Interrogator', 'Edge on Command or Insight when prying out answers.'],
  [38, 'Joker', 'Humour gives a Snag on Guile or Insight, as printed.'],
  [42, 'Landwise', 'Edge on Alertness to find shelter or provisions.'],
  [45, 'Linguist', 'Take 1 stress to test Lore for a working grasp of an unfamiliar tongue.'],
  [48, 'Lucky', 'Edge on Luck rolls.'],
  [52, 'Mayhem', 'Once a round on a two-handed Melee hit, risk stress to strike again or brawl.'],
  [55, 'Musical', 'Edge on Guile or Insight through music.'],
  [
    56,
    'Nimble',
    'Risk stress on attack or defence. Success within Agility reduces incoming damage by 1 until your turn.',
  ],
  [59, 'Rapid Reload', 'Risk stress on Shooting to cut one reload action.'],
  [
    63,
    'Rapid Shot',
    'Once per round after a hit, risk stress for another shot with a weapon requiring no reload action.',
  ],
  [69, 'Resilient', 'Risk stress on Strength to shake off Stunned.'],
  [69, 'Riposte', 'Once a round, risk stress on Melee or Strength defence to hit back on success.'],
  [72, 'Runner', 'Risk stress on Strength for double marching speed or a chase.'],
  [75, 'Scrapper', 'Risk stress to brawl with Agility.'],
  [77, 'Specialist', 'Agree a narrow use of a skill with the GM. Risk stress for an Edge on that use.'],
  [79, 'Stitches', 'First aid may use Craft in place of Lore.'],
  [81, 'Storyteller', 'Daily, risk stress on Insight or Lore to relieve listeners of 1 stress.'],
  [84, 'Streetwise', 'Edge on Guile, Insight or Lore among low company.'],
  [88, 'Stubborn', 'Take stress to retry a failed skill test, even a stressful one.'],
  [89, 'Surgeon', 'You can perform surgery using Lore.'],
  [92, 'Survivor', 'Edge for recovery and resisting illness. Stamina requires a GM ruling.'],
  [94, 'Toughened', 'Stunned hits cannot worsen harm beyond Stunned.'],
  [96, 'Treachery', 'Risk stress on Guile for an ambush outside combat.'],
  [99, 'Vicious Fighter', 'Risk stress for +1 damage with fists or a light weapon.'],
  [
    100,
    'Visions',
    'Glimpse the future for 1 stress. Seek it with Insight. The GM decides reliability.',
  ],
])
export const extraFeats = rows([
  [0, 'Initiate', 'Learn two spells with GM permission.'],
  [0, 'Sorcerer', 'Learn five spells. Can be selected twice during creation.'],
  [0, 'Spell Expert', 'Designate a known spell for one extra augmentation.'],
  [0, 'Trick Bag', 'Edge on Luck or Alertness for arcane ingredients.'],
])
export const flaws = rows([
  [1, 'Ailing', 'Snag on Strength against exhaustion.'],
  [5, 'Arrogant', 'Ease stress by showing someone up when the chance arises.'],
  [7, 'Bad Sight', 'Snag on clear sight beyond 10 yards.'],
  [13, 'Can’t Swim', 'Snag whenever swimming.'],
  [17, 'Cavalier', 'Ease stress by ignoring a plan or preparations.'],
  [21, 'Curious', 'Ease stress by discovering an important secret you had no right to know.'],
  [26, 'Driven', 'Ease stress when keeping a vow or pursuing a goal brings trouble.'],
  [35, 'Drunk', 'Ease stress when drinking causes trouble for your side.'],
  [41, 'Greedy', 'Ease stress by causing trouble grabbing money.'],
  [44, 'Gullible', 'Snag on Insight against deception.'],
  [46, 'Hideous', 'Snag on persuasion and first impressions unless masked.'],
  [60, 'Illiterate', 'You cannot read or write.'],
  [63, 'Incompetent', 'Snag outside combat on Alertness, Command, Craft and Stealth.'],
  [69, 'The Itch', 'Ease stress through trouble with gambling or carousing.'],
  [71, 'Lawyer', 'Ease stress by turning a challenge or order into a public argument.'],
  [75, 'Lazy', 'Ease stress by dodging hard work at every opportunity.'],
  [76, 'Mute', 'You cannot speak.'],
  [79, 'Nervous', 'Every Alertness test risks stress.'],
  [82, 'Obsessive', 'Ease stress by following the plan despite changed circumstances.'],
  [83, 'One Arm', 'Shields and two-handed weapons cannot be used.'],
  [84, 'One Eye', 'Snag on Shooting.'],
  [86, 'Phobia', 'Test Command when exposed or gain 1 stress.'],
  [87, 'Shy', 'Ease stress by doing all you can to avoid strangers.'],
  [90, 'Smart-Ass', 'Ease stress by darkening the mood or delivering a deserved insult.'],
  [95, 'Sour', 'Snag on Guile or Insight with strangers, except intimidation.'],
  [96, 'Unhinged', 'Snag on Command, Guile or Insight to persuade or gain trust.'],
  [100, 'Vindictive', 'Ease stress by taking disproportionate revenge.'],
])
export type Table = { page: number; sides: number; rows: Row[] }
export const table = (page: number, sides: number, rows: Row[]): Table => ({ page, sides, rows })
const ten = (data: Entry[], page = 22) => table(page, 10, rows(data))
export const tables = {
  background: table(21, 100, backgrounds),
  veteran: table(
    21,
    100,
    rows([
      [40, 'Conscripted for war', 'Pressed into service when an army needed more bodies.'],
      [60, 'City watch', 'Patrolled the streets, broke up fights and guarded the gates.'],
      [80, 'Local militia', 'Took up arms to defend your own people.'],
      [90, 'Guerrilla band', 'Raided supply lines and struck from hiding.'],
      [100, 'Noble’s retinue', 'Served a household as an armed escort or bodyguard.'],
    ]),
  ),
  highlight: table(22, 20, events),
  hero: table(
    22,
    10,
    events.slice(0, 10).map(({ label, end }) => ({
      label,
      end,
      hint: 'Story only. Your award already grants Power +20.',
    })),
  ),
  duty: ten([
    [3, 'Royal guard'],
    [7, 'Courier'],
    [9, 'Abduction'],
    [10, 'Assassination'],
  ]),
  cost: ten([
    [4, 'Nearly got you killed'],
    [6, 'Got squadmates killed'],
    [7, 'Got your best friend killed'],
    [8, 'Got you captured'],
    [10, 'Cost you a fortune'],
  ]),
  leader: ten([
    [5, 'Your platoon'],
    [10, 'Another platoon'],
  ]),
  rival: ten([
    [6, 'Your platoon'],
    [8, 'Another platoon'],
    [10, 'Headquarters'],
  ]),
  crime: ten([
    [1, 'Smuggling'],
    [2, 'Black marketeering'],
    [3, 'Bribery'],
    [4, 'Blackmail'],
    [5, 'Theft'],
    [6, 'Robbery'],
    [7, 'Kidnapping'],
    [9, 'Assault'],
    [10, 'Murder'],
  ]),
  assignment: table(22, 10, [
    { end: 7, ...bonus('Front Lines', 'command', 'melee', 'strength') },
    { end: 8, ...bonus('Skirmishers', 'agility', 'shooting', 'stealth') },
    { end: 9, ...bonus('Support', 'craft', 'guile', 'insight') },
    { end: 10, ...bonus('Headquarters', 'command', 'guile', 'lore') },
  ]),
  feat: table(
    23,
    100,
    feats.map((r) => ({
      ...r,
      end: r.label === 'Resilient' ? policy.riposte - 1 : r.end,
      gm: policy.specialist.includes(r.end),
    })),
  ),
  flaw: table(
    24,
    100,
    [
      ...flaws,
      ...policy.gaps.map((end) => ({
        end,
        label: 'Unassigned',
        skip: 'The printed flaw table skips this number. Roll again.',
      })),
    ].sort((a, b) => a.end - b.end),
  ),
  complaint: ten(
    [
      [1, 'Old wounds, sickness or age'],
      [2, 'Thirst or a hangover'],
      [3, 'Money'],
      [4, 'Men or women'],
      [5, 'Everyone else’s incompetence'],
      [6, 'Know-it-all civilians'],
      [7, 'Being singled out by officers'],
      [8, 'A squadmate’s offence'],
      [9, 'Food or equipment'],
      [10, 'So-called allies'],
    ],
    26,
  ),
  site: table(
    26,
    20,
    rows([
      [6, 'Beryl', 'The great Jewel City'],
      [9, 'Rebosa', 'Farmland and grain roads'],
      [15, 'Kale', 'A crossroads of river and caravan trade'],
      [20, 'Weeks', 'Mines on the coast'],
    ]),
  ),
  motive: table(
    26,
    20,
    rows([
      [2, 'Prove yourself among the hardest soldiers'],
      [3, 'Serve something greater'],
      [5, 'Seek adventure'],
      [6, 'Trade nightmares for pain'],
      [9, 'Fled punishment'],
      [10, 'Forget heartbreak or betrayal'],
      [11, 'Escape debt or obligations'],
      [12, 'Tired of civilian lies'],
      [14, 'Love the rush of battle'],
      [15, 'Peace is lonely'],
      [17, 'War left meaning only in violence'],
      [19, 'Only good at soldiering'],
      [20, 'Follow a friend or loved one'],
    ]),
  ),
  offence: ten(
    [
      [1, 'Fraud'],
      [2, 'Smuggling'],
      [3, 'Extortion'],
      [4, 'Theft'],
      [6, 'Robbery'],
      [8, 'Assault'],
      [10, 'Murder'],
    ],
    26,
  ),
  age: table(
    26,
    10,
    Array.from({ length: 10 }, (_, i) => ({ end: i + 1, label: String(i + 1) })),
  ),
  coin: table(
    28,
    100,
    Array.from({ length: 100 }, (_, i) => ({ end: i + 1, label: i + 1 + ' cp' })),
  ),
}
export const officer: Row = {
  end: 0,
  gm: true,
  ...bonus('NCO or Officer', 'command', 'melee', 'power'),
}
export function resolve(t: Table, n: number) {
  if (!Number.isInteger(n) || n < 1 || n > t.sides) throw Error('Expected 1–' + t.sides)
  return t.rows.find((r) => r.end >= n)!
}
export function physical(raw: string, sides: number) {
  if (raw === '00' && sides === 100) return 100
  if (!/^(?:0?[1-9]|[1-9]\d|100)$/.test(raw) || Number(raw) > sides)
    throw Error('Enter 1–' + sides + (sides === 100 ? ' or 00.' : '.'))
  return Number(raw)
}
export type Dice = (sides: number) => number
export const dice: Dice = (sides) => Math.floor(Math.random() * sides) + 1
