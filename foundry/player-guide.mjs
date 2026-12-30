// One native Foundry journal. All art belongs to the installed system.
// Use relative page links so the entry works in any world, with any parent ID.
const chapters = []
function page(name, part, body) {
  const number = chapters.length + 1
  const id = 'bcFieldGuide' + String(number).padStart(4, '0')
  const label = `<p style="border-left:3px solid #b64c35;padding-left:8px;letter-spacing:0.12em;font-size:0.9em"><strong>${part.toUpperCase()}</strong></p>`
  const text = `<div style="font-family:Georgia,serif;font-size:1.1em;line-height:1.35">${body.trim()}</div>`
  chapters.push({
    _id: id,
    name,
    type: 'text',
    sort: number * 100000,
    title: { show: true, level: 1 },
    text: { format: 1, content: label + text },
    ownership: { default: -1 },
  })
}
const link = (n, title) => '@UUID[.bcFieldGuide' + String(n).padStart(4, '0') + ']{' + title + '}'

// Match only the original instructions on our own pages. Preserve other edits,
// including revised wording, page titles, ownership and the GM’s journal ID.
const joinHelp = [
  5,
  'If your sheet is waiting for a GM, keep the draft. A GM needs to connect once to create the sheet.',
  'If your world lets players create Actors, you can join and use your first soldier immediately, even while the GM is away. If you see a message about waiting for a sheet, keep your draft and ask the GM to open enlistment.',
]
const draftHelp = [
  [
    5,
    'Use the same game address, account, device and browser profile.',
    'Foundry saves choices and rolls automatically. Return to this world on any device with the same account. For a draft started before 1.1.11, resume once in the original browser.',
  ],
  [
    5,
    'Your draft, true name, private notes and creation rolls stay in that browser. Clearing site data erases them. Anyone using the same browser profile may be able to read them.',
    'Your true name, private notes and rolls are saved with your soldier. After joining, open Record → Private record on the sheet. Only you and the GM can open it. For older soldiers, open the record in its original browser and choose Save to Foundry.',
  ],
]
const rollHelp = [
  [
    6,
    'Choose a skill or action, then roll from the strip at the bottom.',
    'Click a skill or weapon to preview the roll. Choose a grip or throw if offered. Cancel or press Escape to leave without rolling.',
  ],
  [
    7,
    'Read the selected action at the bottom. Check the circumstances that apply. Edges and Snags cancel in pairs.',
    'Review the pop-up and check any circumstances that apply. Edges and Snags cancel in pairs. For a battleaxe, choose Two-handed to use Heft. Heft adds one damage step and risks one stress on failure.',
  ],
  [7, 'Choose an available mode and click', 'Choose a mode if offered, then click'],
  [
    8,
    'A weapon on your sheet also offers <strong>Attack on encounter board</strong>.',
    'Click a weapon on <strong>In play</strong>. You can also choose a visible opponent under <strong>Target</strong> in the pop-up. This replaces your map targets.',
  ],
  [
    8,
    'Click a weapon on your sheet to open the encounter board.',
    'Click a weapon on <strong>In play</strong>. You can also choose a visible opponent under <strong>Target</strong> in the pop-up. This replaces your map targets.',
  ],
  [
    8,
    'When the GM starts a fight, open <strong>Combat Encounters → Open encounter</strong>. The button shows the round.',
    'After the GM starts an encounter, target one opponent on the map.',
  ],
  [
    8,
    'Check <strong>Round</strong> for anything the squad must resolve first. In <strong>Roster</strong>, select your ready soldier and an opponent.',
    'Check the range, grip, tactic and stress cost. Read what a hit or miss will do. Choose how to spend Momentum if available, then roll once in <strong>Public</strong> chat.',
  ],
  [
    8,
    'Under <strong>Action</strong>, choose what you do. Check range, ammunition, armour and any stress cost under <strong>Roll details</strong>. Submit once.',
    'The GM reviews your attack unless automatic application is on. When chat says the result was applied, the encounter already includes the damage, any counterattack and spent actions.',
  ],
  [
    8,
    'The GM reviews the result. Check <strong>Last action</strong> before changing anything on your sheet.',
    'Use <strong>Combat Encounters → Open encounter</strong> for other actions, enemy responses and <strong>Last action</strong>.',
  ],
]

const modifierHelp = [
  [
    7,
    rollHelp[1][2],
    'Check the circumstances that apply. Use <strong>Additional Edges/Snags</strong> for any extra advantage or difficulty agreed with the GM. Count each source once. Edges and Snags cancel in pairs. For a battleaxe, choose Two-handed to use Heft. Heft adds one damage step and risks one stress on failure.',
  ],
  [
    8,
    rollHelp[7][2],
    'The GM reviews attacks with manual Edges or Snags even when ordinary attacks apply automatically. Once chat shows the result was applied, the encounter includes the damage, any counterattack and spent actions.',
  ],
]

page(
  'Start here',
  'The Black Company',
  `
  <p><img src="systems/black-company/company-cover.webp" alt="The Company’s skull and crossed swords against the mountains" style="width:100%;height:230px;object-fit:cover;object-position:50% 72%"></p>
  <p><em>Give the Annalist the name your mates will shout when the arrows start flying. Keep the other one to yourself.</em></p>
  <p><strong>New to the Company?</strong> Open <strong>Actors → Enlist a soldier</strong>. The first question is about your family. If the button says <strong>Resume enlistment</strong>, you already have a draft.</p>
  <p><strong>Already enlisted?</strong> Open <strong>Actors</strong> and click your nickname. You can also find your soldier under <strong>Table &amp; guide</strong>. If you need a replacement, ask the GM.</p>
  <p>${link(2, 'Character creation')} &nbsp; ${link(6, 'The soldier sheet')} &nbsp; ${link(7, 'Your first roll')}</p>
`,
)

page(
  'History & skills',
  'Character creation',
  `
  <p><strong>Roll or choose?</strong> Click the die to let chance decide. When a choice is offered, browse it <em>before</em> rolling. A valid roll stands. Select <strong>Continue</strong> to move on.</p>
  <p><strong>Family background</strong> sets your starting percentages. Your <strong>Company highlight</strong> tells the squad what you’ve already done. Your <strong>Usual assignment</strong> tells them where to put you tomorrow. Both can improve your skills.</p>
  <table><tbody>
    <tr><td><strong>Front Lines</strong></td><td>Hold the line with Command, Melee and Strength.</td></tr>
    <tr><td><strong>Skirmishers</strong></td><td>Get into position with Agility, Shooting and Stealth.</td></tr>
    <tr><td><strong>Support</strong></td><td>Fix equipment and read people with Craft, Guile and Insight.</td></tr>
    <tr><td><strong>Headquarters</strong></td><td>Plan and give orders with Command, Guile and Lore.</td></tr>
  </tbody></table>
  <p>Ask the GM before taking an officer’s post.</p>
  <p><strong>Additional skills</strong> lets you raise three different skills below 70% by ten points each. Hover for an explanation. Pick all three, click again to undo a pick, then continue.</p>
  <blockquote><p>A scout who already shoots well might raise Alertness to spot an ambush, Agility to get clear and Stealth to slip round the flank.</p></blockquote>
`,
)

page(
  'Feats, flaws & spells',
  'Character creation',
  `
  <p><strong>Browse feats</strong> to see what each one lets you do. You can take the suggested feat, pick another eligible one or roll. Complete any follow-up choice. A Specialist, for example, needs both a skill and a particular use for it.</p>
  <p><strong>Browse flaws</strong> the same way. A second flaw buys a bonus feat. Both flaws stay with you, so consider how often each will cause trouble.</p>
  <hr>
  <p><strong>Learning sorcery</strong></p>
  <p>The <strong>Sorcerer</strong> feat gives five spell slots and requires a Priest, Shaman or Sorcerer background. <strong>Initiate</strong> gives two slots with the GM’s agreement. Without a spell-granting feat, skip ahead to ${link(4, 'Names & kit')}.</p>
  <p>Hover over a spell or select it to read its effect. You can inspect a branch before learning its root. Pick all your spells before continuing.</p>
  <blockquote><p><strong>Example.</strong> You want <strong>Hold</strong> to immobilise a sentry. Select it and choose <strong>Learn both</strong>. You learn Hold and its root, Force, for two slots. If you know Force already, Hold costs one.</p></blockquote>
  <p>The chain links the root to its branches. Remove the last branch and its linked root goes too. Click the chain to keep the root independently. Click the broken chain to link it again.</p>
`,
)

page(
  'Names & kit',
  'Character creation',
  `
  <p>Give the squad a <strong>Favourite complaint</strong>. Your enlistment roll sets the place and your years of service. Finish your age and reason for joining, then choose the <strong>Company nickname</strong> everyone will see. Keep your given name private.</p>
  <p><strong>Service weapon.</strong> You already have a dagger. A sword or battleaxe inflicts Maimed on a normal hit before protection. A mace or warhammer inflicts Wounded but pierces medium armour.</p>
  <p><strong>Camp tool.</strong> Pick a job you want to do. A shovel digs a trench. It adds no skill bonus. <strong>Special issue</strong> is one extra piece of kit, such as a bow, shield or surgeon’s tools if eligible.</p>
  <p><strong>Chainmail or brigandine?</strong> Choose the look you prefer. Both weigh 40 lb. The important choice is what you do with them.</p>
  <table><tbody>
    <tr><td><strong>Wear it</strong></td><td>Reduce ordinary damage by one step. Piercing bypasses it. Take a Snag on Stealth. You cannot sprint, swim or make casting gestures.</td></tr>
    <tr><td><strong>Carry it</strong></td><td>Keep the weight and leave your movements free. You get no protection.</td></tr>
    <tr><td><strong>Leave in camp</strong></td><td>Travel 40 lb lighter. Return to camp to get it back.</td></tr>
  </tbody></table>
  <p>A ready shield helps in melee and when avoiding a hit, but occupies a hand. Stow it to fight two-handed or make casting gestures.</p>
`,
)

page(
  'Join the Company',
  'Character creation',
  `
  <p>Roll your starting pay and choose <strong>Review soldier</strong>. Check your nickname, skill increases, flaws, spells and equipment. Use <strong>Decisions</strong> or <strong>Back to creation</strong> to revisit your choices. Follow any <strong>Revisit</strong> prompt if a change affects a later choice.</p>
  <blockquote><p><strong>Join the Company ends character creation.</strong> For your first soldier, Foundry saves the public sheet, assigns the soldier to you, puts them on duty and opens the sheet.</p></blockquote>
  <p><strong>In reserve</strong> means the soldier is on the roster but nobody is playing them. You’ll see this when the GM makes a spare soldier. To take over a reserve or return a borrowed soldier, ask the GM to use <strong>Squad and field play → Squad → Player handover</strong>.</p>
  <hr>
  <p><strong>Leaving partway through?</strong> Use <strong>Save &amp; close</strong>, then <strong>Actors → Resume enlistment</strong>. ${draftHelp[0][2]} ${joinHelp[2]}</p>
  <p>${draftHelp[1][2]}</p>
  <p>${link(6, 'Open the soldier sheet guide')}</p>
`,
)

page(
  'The soldier sheet',
  'At the table',
  `
  <p>Open your soldier in <strong>Actors</strong>. Start with the two tracks at the top. <strong>Stress</strong> shows how close you are to breaking. <strong>Damage</strong> shows how badly you’re hurt. Changing either track edits the sheet.</p>
  <table><tbody>
    <tr><td><strong>In play</strong></td><td>${rollHelp[0][2]} ${link(7, 'Roll a test')}</td></tr>
    <tr><td><strong>Wounds</strong></td><td>Check damage, injuries, conditions and Dying. ${link(8, 'Combat & damage')}</td></tr>
    <tr><td><strong>Care</strong></td><td>Select a patient and treatment outside combat.</td></tr>
    <tr><td><strong>Trauma</strong></td><td>Resolve a trauma test or recovery with the GM.</td></tr>
    <tr><td><strong>Group</strong></td><td>Choose participants for a group or paired test.</td></tr>
    <tr><td><strong>Kit</strong></td><td>Set <strong>Worn armour</strong> and <strong>Ready shield</strong>. Check ammunition, supplies and weight.</td></tr>
    <tr><td><strong>Spells</strong></td><td>Appears when magic applies to you. ${link(9, 'Cast a spell')}</td></tr>
    <tr><td><strong>Session</strong></td><td>Review advancement with the GM at the end of play.</td></tr>
    <tr><td><strong>Record</strong></td><td>Read your history. Anyone who can read this sheet can see <strong>Field notes</strong>. Use <strong>Private record</strong> for your true name.</td></tr>
  </tbody></table>
  <p>If the sheet says <strong>Read only</strong>, check your Foundry account and ask the GM to confirm ownership.</p>
`,
)

page(
  'Roll a test',
  'At the table',
  `
  <p><strong>Say what you’re trying to do.</strong> Agree a skill and the consequences with the GM. For a shared roll, set chat to <strong>Public</strong>.</p>
  <ol>
    <li>Open <strong>In play</strong> and click the skill’s <strong>name or percentage</strong>. The little square beside it marks advancement.</li>
    <li>${modifierHelp[0][2]}</li>
    <li>${rollHelp[2][2]} <strong>Roll d100</strong> or <strong>Roll 2d100</strong> once. Read the result in chat.</li>
  </ol>
  <blockquote><p><strong>Example.</strong> You’re slipping past a sentry with Stealth 60%. A 42 succeeds. A 71 fails. A 55 is a critical success and a 77 is a critical failure. A roll at or below your rating succeeds. Doubles, 01 and 100 are critical.</p></blockquote>
  <p><strong>Normal</strong> rolls once. With one or two <strong>Edges</strong> you can risk one stress to keep the better outcome of two rolls. You pay if you fail. Three or more Edges give the better outcome for free.</p>
  <p><strong>Snag</strong> keeps the worse outcome. With one or two Snags, <strong>Take stress</strong> lets you pay one stress up front to roll once if allowed. Three or more Snags force the worse outcome.</p>
  <p>Foundry compares outcomes. A critical success on 55 beats an ordinary success on 12.</p>
`,
)

page(
  'Combat & damage',
  'At the table',
  `
  <p>${rollHelp[5][2]} ${rollHelp[3][2]}</p>
  <ol>
    <li>${rollHelp[6][2]}</li>
    <li>${modifierHelp[1][2]}</li>
    <li>${rollHelp[8][2]}</li>
  </ol>
  <blockquote><p><strong>Already applied on the board?</strong> Leave the damage track alone. Use <strong>Wounds → Incoming hit</strong> only for a hit you need to record manually. Select the hit before armour, mark Piercing if appropriate and choose <strong>Apply hit</strong> once.</p></blockquote>
  <p><strong>Example.</strong> A sword hits an unhurt soldier for <strong>Maimed</strong>. Worn chainmail reduces it to <strong>Wounded</strong>. A second identical hit usually takes that soldier to Maimed. If any damage gets through, take the worse of the incoming wound and one step beyond your current state. A fully stopped hit does nothing.</p>
  <p>If <strong>Dying</strong>, choose <strong>Stay alive</strong> when the GM calls for Luck. Use first aid on the board during combat and <strong>Care</strong> afterwards.</p>
`,
)

page(
  'Cast a spell',
  'At the table',
  `
  <p><strong>Spells → Grimoire</strong> lists the spells you know. Search for a name or a status such as <strong>Prepared</strong>. Choosing a spell opens its details. It does not cast it.</p>
  <ol>
    <li><strong>Target.</strong> Check casting time, distance, duration and components. Select the intended target. For an area effect, check who else is inside it.</li>
    <li><strong>Augment.</strong> Start with the basic spell. If you need more reach or a stronger effect, select a source and spend its points. The amounts spent and available must match.</li>
    <li><strong>Summary.</strong> Check the final effect and costs. Resolve any warning. Choose <strong>Cast</strong> once. A basic spell under calm conditions can be automatic. Pressure, preparation or augmentation can require a Power test.</li>
  </ol>
  <blockquote><p><strong>Example.</strong> Hold can stop a sentry from acting or defending. You must concentrate. Attacking, dodging or taking damage ends your concentration. Tell the squad before someone breaks the spell by hurting the sentry.</p></blockquote>
  <p><strong>Waiting for a reply?</strong> Open <strong>Table &amp; guide → Requests</strong>. The button may show a request count instead. A decision about stress can come before a separate request to roll. Answer each once, either there or on its chat card. Check here after reconnecting before rolling again.</p>
`,
)

export const guide = {
  name: 'A Soldier’s Guide',
  pages: chapters,
  ownership: { default: 2 },
}

const system = 'black-company'
const setting = 'playerGuideId'
const journalId = 'bcSoldiersGuide1'

async function updateGuideHelp(book) {
  const changes = new Map()
  for (const [n, old, next] of [joinHelp, ...draftHelp, ...rollHelp, ...modifierHelp]) {
    const page = book.pages.get(chapters[n - 1]._id)
    if (!page) continue
    const text = changes.get(page.id) ?? page.text.content
    if (text?.includes(old)) changes.set(page.id, text.replace(old, next))
  }
  if (changes.size)
    await book.updateEmbeddedDocuments(
      'JournalEntryPage',
      [...changes].map(([_id, content]) => ({ _id, 'text.content': content })),
    )
}

async function installGuide() {
  // A saved ID also records a completed setup if the GM later deletes the book.
  if (!game.user.isActiveGM) return
  const saved = game.settings.get(system, setting)
  if (saved) {
    const existing = game.journal.get(saved)
    if (existing) await updateGuideHelp(existing)
    return
  }

  // Earlier manual imports have a world-specific ID. Recognise their pages even
  // if the GM renamed the journal. Keep its access settings.
  let book =
    game.journal.get(journalId) ??
    game.journal.find((entry) => entry.pages.has(chapters[0]._id)) ??
    game.journal.find((entry) => entry.name.replaceAll("'", '’') === guide.name)
  if (!book) {
    book = await foundry.documents.JournalEntry.create(
      { _id: journalId, ...structuredClone(guide) },
      { keepId: true, keepEmbeddedIds: true, renderSheet: false },
    )
    if (!book) throw Error('Journal creation was cancelled.')
  } else await updateGuideHelp(book)
  await game.settings.set(system, setting, book.id)
}

export function registerPlayerGuide(refresh) {
  const { Hooks } = foundry.helpers
  Hooks.once('init', () => {
    game.settings.register(system, setting, {
      scope: 'world',
      config: false,
      type: String,
      default: '',
      onChange: refresh,
    })
  })
  Hooks.once('ready', () =>
    installGuide().catch((error) => {
      console.error('Black Company | A Soldier’s Guide', error)
      ui.notifications.warn('Could not set up A Soldier’s Guide. Reconnect as GM to try again.')
    }),
  )
  for (const event of ['updateJournalEntry', 'deleteJournalEntry'])
    Hooks.on(event, (entry) => {
      if (entry.id === game.settings.get(system, setting)) refresh()
    })
}

export function playerGuideShortcut() {
  const book = game.journal?.get(game.settings.get(system, setting))
  if (!book?.visible) return
  return { label: book.name, run: () => book.sheet.render({ force: true }) }
}
