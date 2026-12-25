// Playtest interpretations. Printed ranges and data live in tables.ts.
export const policy = {
  noble: 'Aristocrat',
  sorcery: 'Sorcerer',
  riposte: 69,
  gaps: [8, 22, 45],
  baseAge: 20,
  service: (d20: number) => d20,
  resistance: 'Resistance',
  obscureRoot: 'Resistance',
  adjudicate: { Disguises: 'Influence', Survivor: 'Stamina' },
  specialist: [76, 77],
  eligibility: ['Priest', 'Shaman', 'Sorcerer'],
}
export const rulings = [
  [
    '21',
    `Noble counts as ${policy.noble}. A Sorcery recommendation means ${policy.sorcery}. Suggestions cost a feat slot if chosen.`,
  ],
  [
    '23',
    `Resilient is printed as 64–69. Give the overlap at ${policy.riposte} to Riposte. Specialist is printed at 76–77. Log that result and roll again. Choose Specialist directly with GM permission.`,
  ],
  [
    '24–25',
    `Reroll missing flaw entries ${policy.gaps.join(', ')} and record the attempt. Exclude non-starting flaws. Only Sorcerer explicitly allows a repeat during creation.`,
  ],
  [
    '26',
    `Use the d20 for both site and years. Choose a year within the site’s range when picking. Age is ${policy.baseAge} plus service plus d10.`,
  ],
  [
    '36, 43, 46, 51, 53–54',
    `Use all ten roots on p. 43. Resist and Resist Magic mean ${policy.resistance}. Obscurement follows ${policy.obscureRoot} as in its own entry, despite Conjuring’s list and the name Obfuscation elsewhere.`,
  ],
  [
    '23–24',
    `Disguises refers to ${policy.adjudicate.Disguises} and Survivor to ${policy.adjudicate.Survivor}. Neither skill appears on p. 2. Ask the GM which test applies.`,
  ],
  [
    '39',
    'Ingredients start available for one casting per spell. Replenishment mentions Survival or Luck. Only Luck is defined on p. 2. Ask the GM about Survival.',
  ],
  [
    '17–18, 28',
    'Treat the issued dagger as the sheet’s knife and pollaxe as poleaxe. The shield is carried until marked in use. The printed sword or axe line is unused for a mace or warhammer.',
  ],
  [
    '50–51',
    'Necromancy’s target column gives the time window of the question. Record it as 24 hours. Starting spells use baseline values with no exceptional Magnitude.',
  ],
]
