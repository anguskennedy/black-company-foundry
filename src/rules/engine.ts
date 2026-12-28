import { skillUses, armNotes, toolUses, armourLooks, specialNotes } from './guidance'
import { ammunition, armour, arms, tools, specials, unavailable, loadout } from './gear'
import { spells, spellIssue, type Spell } from './spells'
import { policy } from './rulings'
import {
  physical,
  tables,
  cap,
  skills,
  slug,
  table,
  resolve,
  dice,
  extraFeats,
  officer,
  inherent,
  phobias,
  regions,
  styles,
  nameRows,
  nameColumn,
  nicknames,
  type Skill,
  type Row,
  type Table,
  type Dice,
} from './tables'

export type Event = {
  key: string
  value: string
  method: 'die' | 'manual' | 'choice' | 'write'
  at: string
  input?: string
  note?: string
  autoRoot?: true
}
export type Draft = { id: string; step: string; log: Event[]; finished: boolean }
// Foundry groups can join over a LAN where randomUUID needs a secure context.
function draftId() {
  if (crypto.randomUUID) return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 15) | 64
  bytes[8] = (bytes[8] & 63) | 128
  const hex = Array.from(bytes, (n) => n.toString(16).padStart(2, '0')).join('')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join(
    '-',
  )
}
export const createDraft = (): Draft => ({
  id: draftId(),
  step: 'background',
  log: [],
  finished: false,
})
export type Option = Row & { disabled?: string; detail?: string }
export type Question = {
  key: string
  step: number
  title: string
  page: number
  help: string
  options: Option[]
  die?: Table
  choose?: boolean
  free?: number
  answer?: Event
  result?: Option
  reason?: string
  private?: boolean
}
export const pick = (label: string, hint?: string): Option => ({ label, end: 0, hint })
export const options = (list: string[]) => list.map((label) => pick(label))
export const describe = (r: Row) => {
  if (!r.bonus) return r.hint || ''
  return [...new Set(r.bonus)]
    .map((s) => cap(s) + ' +' + 10 * r.bonus!.filter((v) => v === s).length)
    .join(' · ')
}
export function answer(q: Question, event: Event): Option | undefined {
  const { method, value } = event
  if (method === 'write' && q.free && value.length <= q.free && value.trim()) return pick(value.trim())
  if (method === 'choice') {
    const label = q.key === 'style' ? nameColumn(value) : value
    return q.options.find((o) => o.label === label)
  }
  if ((method === 'die' || method === 'manual') && q.die) {
    const n = Number(value)
    if (!Number.isInteger(n) || n < 1 || n > q.die.sides) return
    const row = resolve(q.die, n)
    if (row.gm && method === 'die')
      return {
        ...row,
        skip: 'Specialist requires GM agreement. Roll again or select it with permission.',
      }
    return row
  }
}
export function record(
  d: Draft,
  key: string,
  value: string,
  method: Event['method'] = 'choice',
): Draft {
  // A typing burst is one decision. Each keystroke still reaches storage.
  const last = d.log.at(-1)
  const typing =
    method === 'write' &&
    last?.method === 'write' &&
    last.key === key &&
    Date.now() - Date.parse(last.at) < 1500
  const log = typing ? d.log.slice(0, -1) : d.log
  return { ...d, finished: false, log: [...log, { key, value, method, at: new Date().toISOString() }] }
}
export function manual(d: Draft, q: Question, input: string) {
  if (!q.die) throw Error('No die')
  const next = record(d, q.key, String(physical(input, q.die.sides)), 'manual')
  const entry = next.log[next.log.length - 1]
  entry.input = input
  const row = answer(q, entry)
  entry.note = row?.skip || row?.disabled
  return next
}
export function roll(d: Draft, q: Question, source: Dice = dice) {
  if (!q.die) throw Error('No die')
  if (q.result && (q.answer?.method === 'manual' || q.answer?.method === 'die')) return d
  const n = source(q.die.sides)
  resolve(q.die, n)
  const next = record(d, q.key, String(n), 'die')
  const entry = next.log[next.log.length - 1],
    row = answer(q, entry)
  entry.note = row?.skip || row?.disabled
  return next
}
type Trait = { id: string; name: string; choices: string[]; effect: string }
export const optionalKeys = [
  'rank',
  'platoon',
  'appearance',
  'scars',
  'friends',
  'enemies',
  'publicNotes',
  'privateNotes',
] as const
export const displayKey = (key: string) => cap(key.replace(/([A-Z])/g, ' $1').toLowerCase())
export function derive(d: Draft) {
  const latest = new Map(d.log.map((e) => [e.key, e]))
  const questions: Question[] = []
  const add = (
    step: number,
    key: string,
    title: string,
    help: string,
    page: number,
    config: Partial<Question> = {},
  ) => {
    const q: Question = { key, step, title, help, page, options: [], ...config }
    const a = latest.get(key)
    // Keep explicit deselections in the private log.
    if ((isTraining(key) || isSpell(key)) && a?.method === 'choice' && !a.value) {
      questions.push(q)
      return
    }
    if (a) {
      q.answer = a
      const r = answer(q, a)
      q.reason =
        r?.skip || r?.disabled || (!r ? 'This choice no longer fits. Choose again.' : undefined)
      if (!q.reason) q.result = r
    }
    questions.push(q)
    return q.result
  }
  const ask = (
    step: number,
    key: string,
    title: string,
    help: string,
    t: Table,
    choose = true,
    extras: Option[] = [],
    free?: number,
  ) => {
    return add(step, key, title, help, t.page, {
      die: t,
      choose,
      options: choose ? [...t.rows.filter((r) => !r.skip), ...extras] : [],
      free,
      private: key === 'given',
    })
  }
  const select = (
    step: number,
    key: string,
    title: string,
    help: string,
    page: number,
    options: Option[],
  ) => add(step, key, title, help, page, { options, private: step === 10 })?.label || ''
  const text = (step: number, key: string, title: string, help: string, page: number, free = 120) =>
    add(step, key, title, help, page, { free })?.label || ''
  const bg = ask(
    1,
    'background',
    'Family background',
    'What did your family do before you took up the sword? This sets your starting skills.',
    tables.background,
  )
  const background = bg?.label || ''
  const ratings = Object.fromEntries(skills.map((s, i) => [s, bg?.ratings?.[i] ?? 30])) as Record<
    Skill,
    number
  >
  const veteran =
    background && !inherent.includes(background)
      ? ask(
          1,
          'veteran',
          'The road to war',
          'What was your first taste of war? This gives you a story to tell without changing your skills.',
          tables.veteran,
        )?.label || ''
      : background
  const highlight = ask(
    2,
    'highlight',
    'Company highlight',
    'What deed do the Annals remember you for?',
    tables.highlight,
  )
  const outcomes: string[] = []
  function follow(
    key: 'hero' | 'duty' | 'cost' | 'leader' | 'rival' | 'crime',
    title: string,
    choose = false,
  ) {
    const row = ask(
      2,
      key,
      title,
      highlight!.label + '. This adds to your history without changing your skills.',
      tables[key],
      choose,
    )
    if (row) outcomes.push(row.label)
    return row
  }
  let story = highlight?.label || ''
  let event = highlight
  if (event?.end === 19) {
    event = follow('hero', 'What earned the honour?')
    if (event) story += ' — ' + event.label
  }
  if (event?.end === 5) follow('duty', 'What was the mission?')
  if (event?.end === 15) {
    const cost = follow('cost', 'What did it cost you?')
    const leader = follow('leader', 'Who do they command now?')
    if (cost)
      story =
        'Your superior ' +
        cost.label.toLowerCase() +
        (leader ? ' and still leads ' + leader.label.toLowerCase() : '') +
        '.'
  }
  if (event?.end === 16) follow('rival', 'Where does your rival serve?')
  if (event?.end === 17) follow('crime', 'Why were you imprisoned?', true)
  if ([5, 16, 17].includes(event?.end || 0) && outcomes.length > (highlight?.end === 19 ? 1 : 0))
    story += ' — ' + outcomes.at(-1)
  const role = ask(
    3,
    'assignment',
    'Usual assignment',
    'Where do you serve? An officer’s post needs the GM’s agreement.',
    {
      ...tables.assignment,
      rows: tables.assignment.rows.map((entry, i) => ({
        ...entry,
        detail: [
          'Hold the line and meet the enemy up close.',
          'Scout ahead and strike from cover.',
          'Keep equipment working and supplies moving.',
          'Handle orders, intelligence and planning.',
        ][i],
      })),
    },
    true,
    [officer],
  )
  for (const r of [highlight, role]) for (const k of r?.bonus || []) ratings[k] += 10
  const before = { ...ratings }
  const training: Skill[] = []
  for (let i = 1; i <= 3; i++) {
    const k = select(
      3,
      'skill' + i,
      'Additional skills',
      'Raise three skills below 70% by 10 points each. Tap again to undo.',
      22,
      skills.map((k) => ({
        ...pick(cap(k), before[k] + '% → ' + (before[k] + 10) + '%'),
        disabled: training.includes(k)
          ? 'Already raised'
          : before[k] >= 70
            ? 'At least 70%'
            : undefined,
      })),
    ).toLowerCase() as Skill
    if (k) {
      ratings[k] += 10
      training.push(k)
    }
  }
  const suggestion = bg?.suggestion === 'Sorcery' ? policy.sorcery : bg?.suggestion
  const feats: Trait[] = [],
    flaws: Trait[] = []
  const has = (name: string) => feats.some((f) => f.name === name)
  function trait(feat: boolean, second: boolean) {
    const step = feat && !second ? 4 : 5
    const list = feat ? feats : flaws
    const key = (second ? 'bonus' : '') + (feat ? 'feat' : 'flaw')
    const check = (o: Row): Option => {
      let disabled: string | undefined
      if (o.label !== 'Sorcerer' && list.some((x) => x.name === o.label))
        disabled = 'Already taken. Roll again or choose another.'
      if (o.label === 'Sorcerer' && !policy.eligibility.includes(background))
        disabled = 'Requires Priest, Shaman or Sorcerer background.'
      if (['Spell Expert', 'Trick Bag'].includes(o.label) && !has('Sorcerer') && !has('Initiate'))
        disabled = 'Requires Initiate or Sorcerer first.'
      return { ...o, disabled, gm: o.gm || o.label === 'Initiate' }
    }
    const source = feat ? tables.feat : tables.flaw
    const t = { ...source, rows: source.rows.map(check) }
    const r = ask(
      step,
      key,
      feat ? (second ? 'Bonus feat' : 'Your feat') : second ? 'Second flaw' : 'Your flaw',
      feat
        ? 'What sets you apart from the rest of your squad?'
        : 'What makes life in the ranks harder for you?',
      t,
      true,
      feat ? extraFeats.map(check) : [],
    )
    if (!r) return
    const name = r.label
    const choices: string[] = []
    if (r.gm) {
      if (
        !select(
          step,
          key + name + 'GM',
          name + ' permission',
          'Only proceed if the GM agrees. Otherwise go back and choose again.',
          23,
          [pick('GM permission granted')],
        )
      )
        return
      choices.push('GM approved')
    }
    if (name === 'Specialist') {
      choices.push(
        select(
          step,
          key + 'Skill',
          'Specialist skill',
          'Which skill does your training apply to?',
          23,
          skills.map((k) => pick(cap(k), skillUses[k])),
        ),
        text(
          step,
          key + 'Use',
          'Specialist training',
          'Describe one narrow use, such as climbing or engineering.',
          23,
        ),
      )
    }
    if (name === 'Driven')
      choices.push(text(step, key + 'Vow', 'Your vow', 'What goal or obligation drives you?', 24))
    if (name === 'Phobia')
      choices.push(
        select(
          step,
          key + 'Fear',
          'Your phobia',
          'Pick the trigger that forces a Command test to avoid stress.',
          25,
          options(phobias),
        ),
      )
    list.push({ name, id: slug(name), choices, effect: r.hint || '' })
  }
  trait(true, false)
  trait(false, false)
  const extra = select(5, 'extra', 'A second flaw?', 'Accept one more flaw to gain another feat.', 24, [
    pick('No, one is enough', 'Keep one flaw and one feat.'),
    pick('Take a second flaw', 'Live with both flaws and choose or roll another feat.'),
  ])
  if (extra === 'Take a second flaw') {
    trait(false, true)
    if (flaws.length === 2 && flaws[1].choices.every(Boolean)) trait(true, true)
  }
  const count = feats.reduce(
    (n, f) => n + (f.name === 'Sorcerer' ? 5 : f.name === 'Initiate' ? 2 : 0),
    0,
  )
  const known: Spell[] = []
  // Learn both and explicit linking set the marker. Unmarked roots stay independent.
  const linkedRoots = new Set<string>()
  for (let i = 1; i <= count; i++) {
    const name = select(
      5,
      'spell' + i,
      'Your spells',
      'Hover or tap to preview a spell. A branch costs 2 slots with its root, or 1 if you already know the root.',
      43,
      spells.map((s) => ({
        ...pick(
          s.name,
          [s.casting, s.range, s.target, s.duration, s.components.join(' + ') || 'No components'].join(
            ' · ',
          ) +
            '. ' +
            s.effects,
        ),
        disabled: spellIssue(s, known),
      })),
    )
    if (name) {
      const spell = spells.find((s) => s.name === name)!
      known.push(spell)
      if (!spell.root && latest.get('spell' + i)?.autoRoot) linkedRoots.add(name)
    }
  }
  const expert = feats.find((f) => f.name === 'Spell Expert')
  if (expert)
    expert.choices.push(
      select(
        5,
        'expert',
        'Spell expertise',
        'Which known spell gets a bonus augmentation?',
        24,
        known.map((s) => pick(s.name, s.effects)),
      ),
    )
  const complaint =
    ask(
      6,
      'complaint',
      'Favourite complaint',
      'What do your comrades hear about every night? Pick a subject, write your own or roll. This is for roleplay.',
      tables.complaint,
      true,
      [],
      180,
    )?.label || ''
  const sites = {
    ...tables.site,
    rows: Array.from({ length: 20 }, (_, i) => ({
      end: i + 1,
      label: resolve(tables.site, i + 1).label + ' · ' + (i + 1) + ' yr',
      hint:
        resolve(tables.site, i + 1).hint +
        ' · Starting age ' +
        (policy.baseAge + i + 2) +
        '–' +
        (policy.baseAge + i + 11),
    })),
  }
  const service = ask(
    7,
    'site',
    'Enlistment',
    'Where did you sign on? The same number gives your years of service. All four sites speak Berylic.',
    sites,
  )
  const years = policy.service(service?.end || 0)
  const site = service?.label.split(' · ')[0] || ''
  const ageDie = ask(
    7,
    'age',
    'Age',
    'Add the roll to ' + policy.baseAge + ' and your ' + years + ' years of service.',
    tables.age,
    false,
  )
  const age = ageDie && years ? policy.baseAge + ageDie.end + years : 0
  const reason = ask(
    8,
    'motive',
    'Why did you join?',
    'What made you trade your old life for the black tabard?',
    tables.motive,
    false,
  )
  let motivation = reason?.label || ''
  if (reason?.end === 9) {
    const offence = ask(
      8,
      'offence',
      'What was the charge?',
      'You were running from punishment.',
      tables.offence,
      false,
    )
    if (offence) motivation += ' for ' + offence.label.toLowerCase()
  }
  const nickname = text(
    9,
    'nickname',
    'Company nickname',
    'What do they call you in the ranks? A little mockery is a sign of trust.',
    26,
  )
  const notes = Object.fromEntries(optionalKeys.map((k) => [k, latest.get(k)?.value || ''])) as Record<
    (typeof optionalKeys)[number],
    string
  >
  const region = select(
    10,
    'region',
    'Naming region',
    'Choose where you grew up, independently of enlistment. Your given name stays private.',
    27,
    regions.map((region) =>
      pick(
        region,
        'Names include ' + styles.map((s) => nameRows(region, s)[0].label).join(' and ') + '.',
      ),
    ),
  )
  const style = select(
    10,
    'style',
    'Sex',
    'This determines which names you can roll in ' + region + '. It stays private.',
    27,
    styles.map((style) =>
      pick(
        style,
        region
          ? 'Names include ' +
              nameRows(region, style)
                .slice(0, 3)
                .map((r) => r.label)
                .join(', ') +
              '.'
          : '',
      ),
    ),
  )
  const given =
    region && style
      ? ask(
          10,
          'given',
          'Given name',
          'Keep this name close. It is excluded from the squad and shared files.',
          table(27, 20, nameRows(region, style)),
          false,
        )?.label || ''
      : ''
  const oneArm = flaws.some((f) => f.name === 'One Arm')
  const armHints = armNotes(oneArm)
  const specialHints = specialNotes(oneArm, ratings)
  const main = select(
    11,
    'weapon',
    'Service weapon',
    'Choose a 3 lb sidearm to go with your dagger. Bows, polearms and shields are special issue.',
    28,
    arms.map((name) => pick(name, armHints[name])),
  )
  const tool = select(
    11,
    'tool',
    'Camp tool',
    'Each tool weighs 5 lb. Pick the job you want to handle in camp. None adds a skill bonus.',
    28,
    tools.map((name) => pick(name, toolUses[name])),
  )
  const special = select(
    11,
    'special',
    'Special issue',
    'Choose one extra item. Ranges show base and maximum yards. Shooting beyond base range gives a Snag.',
    28,
    Object.entries(specials).map(([name, lb]) => ({
      ...pick(
        name,
        (name === 'Javelin' ? 'Three · ' : name === 'Surgeon’s tools' ? 'With medicines · ' : '') +
          lb +
          ' lb' +
          (ammunition[name] ? ' + 20 ' + ammunition[name].toLowerCase() + ' (2 lb)' : ''),
      ),
      detail: specialHints[name],
      disabled: unavailable(name, oneArm, has('Surgeon')),
    })),
  )
  const issued = select(
    11,
    'armour',
    'Medium armour',
    'The Company issues every soldier armour. Both styles weigh 40 lb and have the same rules. You can leave yours in camp.',
    28,
    [
      ...armour.map((name) => pick(name, armourLooks[name])),
      pick(
        'Leave in camp',
        'Travel 40 lb lighter. No protection or armour restrictions. You must return to camp to put it on.',
      ),
    ],
  )
  const mail = issued === 'Leave in camp' ? '' : issued
  const worn =
    issued !== 'Leave in camp' &&
    select(
      11,
      'worn',
      'Wear your armour?',
      'Your ' +
        (mail || 'armour').toLowerCase() +
        ' weighs 40 lb either way. You can change how you use it during play.',
      17,
      [
        pick(
          'Wear it',
          'Reduce incoming damage by one step unless the attack pierces armour. Take a Snag on Stealth. No sprinting, swimming or casting gestures.',
        ),
        pick(
          'Carry it',
          'No protection. You avoid the armour’s Stealth penalty and can sprint, swim and make casting gestures if otherwise able.',
        ),
      ],
    ) === 'Wear it'
  const shield =
    special === 'Shield' &&
    select(11, 'shield', 'Ready your shield?', 'You have a shield. Decide how to start play.', 17, [
      pick(
        'Ready it',
        'Gain an Edge on melee attacks and Agility to avoid hits. No two-handed fighting or casting gestures. No benefit when stunned, surprised or restrained.',
      ),
      pick('Carry it', 'Keep a hand free. You gain no shield benefit until you ready it.'),
    ]) === 'Ready it'
  const cp =
    ask(
      11,
      'coin',
      'Starting pay',
      'Count out your copper. Sixteen coins weigh one pound.',
      tables.coin,
      false,
    )?.end || 0
  const kit = loadout(main, tool, mail, special, worn, shield, oneArm)
  const weight = kit.items.reduce((n, i) => n + i.weightLb, 0) + cp / 16
  const { privateNotes, ...shared } = notes
  const codes = {
    background: slug(background),
    veteran: slug(veteran),
    site: slug(site),
    highlight: 'highlight-' + highlight?.end,
    assignment: slug(role?.label || ''),
  }
  const data = {
    ...shared,
    codes,
    nickname,
    service: years,
    age,
    site,
    background,
    veteran,
    highlight: { name: highlight?.label || '', outcomes, story },
    assignment: role?.label || '',
    complaint,
    motivation,
    languages: site ? ['Berylic'] : [],
    feats,
    flaws,
    spells: known,
    ...kit,
    coins: { cp, sp: 0, gp: 0 },
    weightLb: weight,
    luck: 50 as const,
  }
  const pending = questions.filter((q) => !q.result)
  const mute = flaws.some((f) => f.name === 'Mute')
  const warning =
    count && (worn || shield || mute)
      ? [
          worn &&
            'Worn armour prevents gestures. Carry it or leave it in camp to remove this restriction.',
          shield && 'A ready shield prevents gestures. Stow it when casting.',
          mute && 'Mute prevents words of power.',
          known.some((s) => s.name === 'Sense')
            ? 'You can still cast Sense. Your other spells need both components at their basic level.'
            : known.length
              ? 'None of your chosen spells can be cast at its basic level like this.'
              : 'Sense needs neither words nor gestures.',
        ]
          .filter(Boolean)
          .join(' ')
      : ''
  return {
    data,
    ratings,
    spellCount: count,
    linkedRoots,
    beforeTraining: before,
    training,
    questions,
    pending,
    given,
    region,
    style,
    privateNotes,
    suggestion,
    warning,
    complete: !pending.length,
  }
}
export type Reading = ReturnType<typeof derive>
export const isTraining = (key: string) => /^skill[123]$/.test(key)
export function toggleTraining(d: Draft, reading: Reading, skill: Skill) {
  const slots = reading.questions.filter((q) => isTraining(q.key))
  const picked = slots.find((q) => q.result?.label === cap(skill))
  if (picked) return record(d, picked.key, '')
  const empty = slots.find((q) => !q.result)
  if (!empty || reading.beforeTraining[skill] >= 70) return d
  return record(d, empty.key, cap(skill))
}
export const isSpell = (key: string) => /^spell([1-9]|10)$/.test(key)
export function toggleRootLink(d: Draft, reading: Reading, root: Spell) {
  if (root.root || !reading.data.spells.some((s) => s.root === root.name)) return d
  const slot = reading.questions.find((q) => isSpell(q.key) && q.result?.label === root.name)
  if (!slot) return d
  // Change only the removal policy, keeping the root in its original slot.
  const next = record(d, slot.key, root.name)
  const entry = next.log[next.log.length - 1]
  if (reading.linkedRoots.has(root.name)) {
    entry.note = 'Kept independently'
  } else {
    entry.autoRoot = true
    entry.note = 'Linked to branches'
  }
  return next
}
export function toggleSpell(d: Draft, reading: Reading, spell: Spell) {
  const current = reading.data.spells
  const linkedRoots = new Set(reading.linkedRoots)
  const removing = current.some((s) => s.id === spell.id)
  let updated: Spell[]
  if (removing) {
    updated = current.filter((s) => s.id !== spell.id && s.root !== spell.name)
    if (linkedRoots.has(spell.root) && !updated.some((s) => s.root === spell.root)) {
      updated = updated.filter((s) => s.name !== spell.root)
    }
  } else {
    // Resolve the exact root, including energy type, before recording either slot.
    const root =
      spell.root && !current.some((s) => s.name === spell.root)
        ? spells.find((s) => s.name === spell.root)
        : undefined
    const prior = root ? [...current, root] : current
    if (prior.length >= reading.spellCount || spellIssue(spell, prior)) return d
    if (root) linkedRoots.add(root.name)
    updated = [...prior, spell]
  }
  let next = d
  const slots = reading.questions.filter((q) => isSpell(q.key))
  slots.forEach((slot, i) => {
    const value = updated[i]?.name || ''
    if (value === (slot.answer?.value || '')) return
    next = record(next, slot.key, value)
    // Carry the marker with the root when an earlier selection frees a slot.
    if (linkedRoots.has(value)) next.log[next.log.length - 1].autoRoot = true
  })
  return next
}
export type PublicData = Reading['data']
export function generate(source: Dice = dice) {
  let d = createDraft()
  for (let tries = 0; tries < 120; tries++) {
    const q = derive(d).pending[0]
    if (!q) return { ...d, step: 'review' }
    if (q.die) d = roll(d, q, source)
    else if (q.free)
      d = record(
        d,
        q.key,
        q.key === 'nickname'
          ? nicknames[source(nicknames.length) - 1]
          : 'Bring the missing company standard home',
        'write',
      )
    else {
      const choices = q.options.filter((o) => !o.disabled && !o.gm && o.label !== 'Leave in camp')
      d = record(d, q.key, choices[source(choices.length) - 1].label)
    }
  }
  throw Error('Too many invalid rolls. Try again.')
}
