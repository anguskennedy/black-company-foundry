# The Black Company for Foundry

Playtest 3.1 · Foundry VTT 14 Stable 13, build 371 · [System 1.1.12](TABLE-GUIDE.md#install-on-the-forge)

**[Start your first session](TABLE-GUIDE.md)** · [Player reference](TABLE-GUIDE.md#player-reference) · [If play stalls](TABLE-GUIDE.md#if-play-stalls) · [Multiplayer checks](playtests/MULTIPLAYER.md)

Open **Actors → Table & guide** or use the Table button in a sheet or encounter title bar. Check **Requests** for your next action. Use **Quick guide** for the steps specific to your role.

| At the table | Reference |
| --- | --- |
| Create a soldier | [Enlistment](#player-enlistment) · [Replacements and reserves](TABLE-GUIDE.md#replacements-and-reserves) |
| Form the squad and set a task | [Handover](#running-a-squad) · [Objectives and hazards](#objectives-and-hazards) · [Stores and pay](#changes-in-0100) |
| Resolve combat | [Encounter setup](#running-an-encounter) · [Combat options](#combat-options-and-equipment-in-070) · [Battles and sieges](#changes-in-0110) |
| Cast a spell | [Shared sorcery](#shared-sorcery-in-060) · [Persistent sorcery](#persistent-sorcery) · [Counterspells](#changes-in-0132) |
| After the fight | [Treatment](#care-and-recovery) · [Trauma](#trauma) · [Advancement](#advancement-and-milestones) |
| Try a sample | [Stitch](#play-stitch) · [Flint](#play-flint) · [Optional encounter](#optional-sample) |

## Adding Edges and Snags

Agree the circumstances with the GM before rolling. Choose **Additional Edges/Snags** for up to three extra Edges or Snags on this test. For example, if the GM grants an Edge for high ground and the target has a shield, select **1 Edge**. The preview shows the enemy shield and the added Edge cancelling out. Leave automatic sources and any circumstances you already ticked out of this count.

Use the same control on the soldier sheet, in combat, for group tests, treatment, trauma, objectives, hazards, money tests, Power rolls and scrounging. Check the stress choice before rolling. Chat shows the sources and the adjustment. The GM reviews adjusted player attacks after the dice land, even when other attacks apply automatically. Only the GM can override the net result. GM-issued requests use the choices set when the GM calls for the roll.

## Player enlistment

Players can follow **Journal → A Soldier’s Guide** while creating a soldier. The first GM login adds the [nine-page journal](TABLE-GUIDE.md#a-soldiers-guide) to the world. You can also open it from **Table & guide → Quick guide**.

Version 1.1.0 includes the same character generator as the standalone Annals. Players only need access to the running Foundry world. The system includes the interface, fonts, illustrations and creation rules. No second server is required.

1. **GM** · To let players finish while the GM is away, open **Game Settings → User Permissions**, tick **Create Actors** for **Player** and save. This grants general Actor creation rights to the role. The player interface guides first soldiers through enlistment and reserves replacements for the GM. For stricter permissions, leave it off and use **Actors → Enlistment** to issue sheets.
2. **Player** · Choose **Actors → Enlist a soldier**. Foundry saves your choices and rolls as you go. Use **Save & close** to pause, then **Resume enlistment** on any device with the same player account in this world. For a draft started before 1.1.11, resume once in the original browser. With Create Actors or a prepared sheet, you can finish without a connected GM.
3. **Player** · Review your choices, then **Join the Company**. The recruit becomes the playable Soldier on the roster. Joining ends creation. A replacement leaves the earlier soldier's sheet intact. The GM completes any [borrowed soldier handover](TABLE-GUIDE.md#replacements-and-reserves).

As GM, you can also open a blank Soldier from **Create Actor** and select **Create a soldier**. Use **Resume enlistment** on that sheet to continue a draft. **Join the Company** completes the same Actor and keeps its ownership. Use **Enlistment** to pause or reopen a player’s recruit. The world keeps a record of which accounts have received a sheet. Clearing an assignment or deleting a soldier still requires a GM to allow a replacement.

Foundry saves the entire draft, including the true name and private notes. After joining, only the player and GM can open **Record → Private record** on the sheet. For an older finished soldier, open the private record in the original browser and choose **Save to Foundry**. Sheet visibility is a game convention. Foundry can send underlying data to connected clients, so keep real personal secrets out of game notes. The standalone ledger remains independent.

## Changes in 1.0.0

The private 1.0.0 candidate packages the same game code and data as 0.15.0. The rules are unchanged and existing worlds need no conversion. The manual ZIP includes [installation and recovery instructions](static/README.md), [licence information](../NOTICE.md) and third-party notices. The [distribution checklist](../DISTRIBUTION.md) covers the separate manifest installer and outstanding permissions.

## Changes in 0.15.0

- **Table & guide** collects the requests you can act on and separates them from results awaiting another person. Its count follows your account. The buttons use the same rolls, review checks and confirmations as chat. Reconnect with the same account to pick up an outstanding decision.
- **Spell responses** close when a GM reviews a refusal or cancels the exchange. A double-click on a review opens one decision. The Table list drops superseded field attempts when the squad moves on.
- **Player handover** restores inherited permissions on a borrowed soldier when the player changes back. Other owners and observers keep their permissions.
- **Encounter shortcuts** go to Round, Roster, Action or Roll details without resetting your selection. The board explains who can use a disabled roll.
- **Spell shortcuts** go to Magic, Grimoire, Target, Augment or Summary. Search the grimoire by name or status, including Prepared, Spent and Active.
- **Installation** requires a restart. No world conversion or rules change is needed. The [0.13.0 rulebook audit](RULEBOOK-AUDIT-0130.md) remains the record of the agreed rules work.

## Changes in 0.14.0

Restart Foundry after installing. Existing actors need no conversion. This completes the agreed scope of the [0.13.0 audit](RULEBOOK-AUDIT-0130.md).

### Two table rulings

- **Toughened** · pp. 9, 11, 23–24. When a Stunned hit gets through to a Wounded or Maimed soldier with Toughened, keep the current wound and lose one action. The hit clears Treated and breaks concentration. It adds no new wound and gives no Resilient choice because the soldier never becomes Stunned. A fully stopped hit leaves all of these alone.
- **Critical field success** · pp. 3, 5, 13–14, 20. On an ordinary field objective, the GM chooses double achievement (two successes up to the goal), half the time (one success), or a greater narrative achievement (one success, with room for a public note). For example, a critical success while finding a ford could reveal that the far bank is unguarded. Close the prompt to leave the original roll in chat for **Review field result**. Hazards, combat and Dying keep their own outcomes.

### Five changes at the table

1. **Training** · pp. 6, 9, 23, 25, 36. Under **Milestones**, Sorcerer normally requires a Priest, Shaman or Sorcerer background. The GM still decides on Initiate. Illiterate soldiers and those with a current Maimed head injury can study with a tutor or experiment. Grimoire and Both require reading. The GM can explicitly record an exception for a particular award or study attempt.
2. **Responding to a spell** · pp. 4, 7, 48. When eligible, the responding soldier’s owner can take one stress to roll once or keep the worse of two rolls. Choose before rolling. The GM sees the choice during review. Mandatory costs, stress limits and three or more net Snags still apply.
3. **Direct Fire Talent** · pp. 38, 48. While concentrating, open **Spells** or **NPC sorcery**. Spend one action to shape flames and smoke, ignite, extinguish or reduce a major or all-consuming fire by one step. Describe the source and select the centre. The GM checks the area. Only Ignite calls for fresh damage responses. The original range, radius, severity limit and exemptions carry over. The caster pays no second casting cost. Use **Maintain** to spend the action without directing new harm. The GM judges natural spread. For fire already active before this upgrade, resolve further effects with the GM until a new casting records the capacities.
4. **Weapon attacks** · pp. 14, 57. During an active encounter, target an opponent on the map and click a weapon on the sheet. You can also select the opponent in the pop-up. Review the range and likely outcome before rolling. Resolve permanent triggers at round opening before attacking. Required responses and GM corrections remain available. Outside combat, roll weapons on the sheet as usual.
5. **Area exemptions** · pp. 38–39. Allies are included by default. Agree a total allocation with the GM under **Exemption points**, then tick the people or siege position to spare. There is no automatic price per person. List other objects for the GM to handle. Check **Affected** and **Exempt** before confirming. Preparations and anchors keep the original selection on release or activation. Combat **Undo** restores the previous state.

## Changes in 0.13.2

Restart Foundry after installing. No world conversion is needed.

- **Dispel** · pp. 38, 46–47, 49–50. Select the active spell on one recipient. A successful Dispel clears that casting from all its recipients on the roster. Other castings stay in place. The GM reviews player counters, including a Dispel on the caster’s own sheet. In combat, **Undo** restores the group together.
- **Thaumaturgy** · pp. 39–40, 50, 54–55. Select a fixed spell and choose **Change capacities**. Each menu shows the difference from the current cost. Raising Keenness from +1 to +2 takes two options. Exchanging two points of damage for one of duration and one of muting also takes two. Changing duration preserves time already elapsed. To end a spell, **Dispel** costs one option beyond the remaining augmentations. Confirm changes to area membership with the GM.
- **Light Talent** · pp. 50, 53. Resolve Flash separately for each recipient. A two-point Flash blinds an unprotected target for one round. With one point removed the target loses the next action. Removing both points stops the Flash.
- **Necromancy** · pp. 50–51. The GM chooses **Secret answer**. **Silence** spends no question and rolls no dice. Decide the answer privately, then choose **Answer and roll Power**. Only the GM sees the result. Each answer uses one question, including an incorrect foretelling. After the last answer, concentration ends and the usual stress relief applies. Resilience never refunds stress the caster did not pay.

**Existing spells.** Earlier effects without a casting identity can only be removed individually. If a spell lacks a reliable breakdown of its augmentations, including after partial Resistance, check any capacity changes with the GM. For a ritual already active at upgrade, check previous answers against table notes. Foundry can recover the original number of questions from the spell details, but earlier versions did not record answers. Use **End spell** when the last is due.

## Changes in 0.13.1

Restart Foundry after installing. Existing actors and encounters need no conversion. The fixes apply to new actions. Review any incorrect Lost results, spent anchors or missing weapons from earlier play with the GM.

- **Resilience** · pp. 7, 58–59. Apply the full stress from a failed trauma or guilt test to available boxes first. At Appalled with one clear box, two stress from guilt leaves you Broken. At Broken with one clear box, a failed one-point Terror test fills the box and leaves you Broken. A later failure with no boxes left causes Lost. Critical consequences still apply.
- **Feeding spirits** · pp. 9, 37–38, 50, 52, 57. If Power or Strength reaches zero, the sorcerer is Slain. Preparations and concentration end, including spells on companions. Existing anchors survive.
- **Focus and maintenance** · pp. 9, 38, 52. Incapacitated or Held characters cannot convert a fixed spell to concentration or spend an action maintaining it. The timer still runs and the GM can end the spell.
- **Items and potions** · pp. 49, 57–58. Select an eligible user. A Held user or someone in a dead field cannot activate an item. A rejected attempt leaves the action, stress and anchor untouched. Anyone able to act and take the stress can use the item outside a dead field, even if its maker has died.
- **Keenness** · pp. 28, 38, 50. Use **Squad → Stores → Transfer supplies**. If moving part of a stack, choose **Ordinary items only** or **Include the enchanted item**. The spell keeps its caster and duration. When it ends, only the enchanted weapon crumbles. A thrown weapon keeps the spell while out of hand. Recover it on the board or in **Kit** outside combat before the spell ends.
- **Riposte** · pp. 14, 18, 23, 32, 50. A successful defence with Riposte includes Keenness and any Careful Attack penalty still in force. The defence roll, stress risk and once-per-round limit are unchanged.
- **Toughened** · pp. 9, 11, 24, 45. Chat identifies the Stunned hit and the existing damage level when the hit clears Treated without worsening the wound. Action loss is unchanged pending the ruling in T1.

**Inventory limit.** Foundry tracks one Keenness spell per weapon or ammunition stack, including alternate grips. It stops a second enchantment, a transfer into an already enchanted stack or a move it cannot track safely. Ordinary stock changes leave the enchanted item in place. Use **End spell** to crumble it once. Selling or writing off that item separately is blocked to avoid removing another weapon.

## Changes in 0.13.0

**Upgrading from 0.12.2.** Restart Foundry after installing. Finish any pending spell requests before upgrading or start them again afterwards. The GM must classify older permanent anchors once and identify which recipients shared a casting when older spell records are ambiguous.

### Two table rulings

- **Maintaining Protection** · pp. 38, 52. Spending an action to maintain the same Protection keeps concentration and improves damage reduction by one step until the next action. Repeating it refreshes the bonus without stacking it. Fixed Protection keeps its timer. Damage that gets through weakens fixed Protection or breaks concentration.
- **Contributing a prepared spell to battle** · pp. 7, 19, 37, 59. With the GM’s agreement, spend the action, the preparation and one stress. Preparation stress stays spent. Check the displayed cost before committing. A sorcerer who went from zero to one stress preparing Blast reaches two, becomes Distraught and cannot take a Stubborn retry. Power replaces Company Luck for the round. Magnitude adds objective successes and leaves the Company roll in place. Neither procedure also resolves an individual attack.

### Five changes at the table

- **Stubborn** · pp. 7, 19–20, 24, 36–37. Eligible failed skills during study, spell responses, sieges and battles now offer **Keep failure** or one retry for one stress. Keep the second result and any eligible advancement mark from the first roll. The action, day or month is spent once. Luck, damage and table rolls never offer this retry.
- **Your fixed spells** · pp. 38, 50. On the caster’s Spells tab, check the recipient, item and remaining time. End a casting early or convert it to concentration across its recipients. Other castings of the same spell stay independent. A blade under Keenness survives conversion and crumbles once when the spell ends. The GM handles hidden and off-roster recipients.
- **Dampening** · pp. 12, 38, 45–46, 48. For matching hazards, Ignite and Blast, confirm the energy source’s location with the GM. Choose the area covering the source or **Outside Dampening**. A covered source causes no harm and skips the hazard test, leaving Edge, stress and advancement alone. A marker on the victim alone grants no immunity.
- **Spell responses** · pp. 3–4, 16, 45, 48, 51, 57–58. Assign ownership of each soldier and give players Observer access to shared targets outside combat. In chat the GM selects **Review spell** and **Request response**. The affected soldier’s player rolls, or the most affected soldier’s player rolls Luck for an NPC. The GM keeps secret Foretelling rolls and resolves any further Tainted flaw after the player rolls guilt. Review the recorded responses and choose **Apply spell**. **Keep failure** accepts a roll. **Decline spell request** asks the GM to cancel the proposal. The GM can also use **Cancel spell**. Cancelled requests spend nothing.
- **Permanent anchors** · p. 57. Choose **Conditional trigger** or **Deliberate use · item or potion** when anchoring. At the start of every round, including round one, the GM resolves each due condition or marks it unmet before ordinary actions open. The GM decides the order. Decisions survive reloads. **Undo** restores the pending check and affected sheets. Deliberate use costs the user one action and one stress.

## Changes in 0.12.2

All ten issues from the 0.12.0 audit are fixed. Existing actors and encounters need no conversion.

- **Battle support** · pp. 14, 19, 23, 52. Committing a prepared spell uses the soldier’s next action, even if it is an extra action. It ends Careful Attack, Nimble and the temporary extra step of Protection. Ordinary Protection still follows its duration. Undo restores the defences and the preparation.
- **Siege impact** · pp. 9, 20. Getting clear of an incoming shot counts as dodging. With a current Maimed leg, gut or chest injury, the board explains why the soldier cannot dodge and offers **Apply impact**. An arm injury or a healed location allows the ordinary Agility test.
- **Long-range Blast** · pp. 4, 19, 23, 45. Beyond 100 yards the spell tests Luck once for errancy. If an optional Edge is available, choose **Risk 1 stress** for the better of two results or **Roll once**. Lucky applies to each Luck test. A Company victory Edge goes to the next test even if you decline the risk. If Power already used that Edge, it cannot improve errancy too. A prepared release needs no new control test. GM review uses the original choice and dice.

## Changes in 0.12.1

Existing characters, anchors and encounters need no conversion. The changes apply to new actions. Review any preparations or permanent Power spent incorrectly in earlier play with the GM.

- **Stunned by a spell** · pp. 9, 23, 45. On the next available action choose **Lose action · recover** or use **Resilient** if eligible. A hit before the soldier acts costs that action only. After they act it costs the next one.
- **Dying** · pp. 9–10, 37–38. Damage ends concentration. A conscious Dying soldier keeps prepared spells and cannot cast while incapacitated. If the GM rules them unconscious, mark that separately. Sleep or unconsciousness clears preparations without returning the stress.
- **Fire Talent** · pp. 3, 48–49. Choose **Ignite**. Able soldiers test Agility individually. Held and incapacitated targets take the fire's listed damage without a test. Dampening still applies. One victim unable to respond no longer cancels the other results.
- **NPCs in the fire** · pp. 3, 48. Choose the most affected soldier for each NPC's Luck roll. Success helps allies and harms enemies. The board uses the two sides in combat. For neutral targets or outside combat, choose the relationship. Agree any voluntary Edge with that player. The spell still rolls through the existing casting client and GM review.
- **Dispel and Thaumaturgy** · pp. 46–47, 54–55, 57. Choose an active spell at activation. Foundry rechecks who cast it and the additional restrictions on Thaumaturgy before spending the anchor. An invalid target leaves the anchor available. A valid Dispel with too little power still resolves without removing the target.
- **Making anchors permanent** · pp. 9, 57. Choose able contributors. The system checks everyone again before deducting the ten Power. Existing enchantments can still activate after the maker dies.
- **Using a magic item** · pp. 53, 57. Select the user and choose **Use item · 1 stress**. Self effects such as Sense belong to the user. The maker retains responsibility for the anchor. Using an item teaches no spell.

## Changes in 0.12.0

### Persistent sorcery

Use **Spells** on the maker’s sheet. The cost and control rules are on pp. 37–40, expert sorcery on p. 57, fields on p. 58 and Magnitude on p. 59 of Playtest 3.1.

- **Anchor a spell.** Touch the object or place while casting. Choose the holding period separately from the spell’s own duration. Record a public condition. If it depends on a particular person, confirm a taglock or confirm the true name privately. Never enter the name. The private option stores only a reminder to consult the GM.
- **Improve anchor.** Outside combat, select the anchored spell and record completed work at two hours per day. Up to three assistants who know that spell can divide the work with the maker. Change helpers between entries if necessary. Use **Finish remaining work** for a divided final day. The first increase takes ten days alone, the next two take one and three months, then one, three and ten years. After the sixth increase the book gives no further period. The GM must supply it. Completing each period unlocks one additional augmentation. Choose its effect and click **Apply increase**.
- **Elapsed time.** The spell clock uses 30 days per month and 365 per year. For a temporary anchor, record elapsed time once. If **Care** or **Spells → Elapsed** has already covered the work, the sheet uses that time. Otherwise confirm the uncovered interval on the maker’s spell clock. Work grants no rest and advances no other character’s clock. A temporary anchor must still be active when work finishes.
- **Make permanent.** The GM confirms the agreed shares of exactly 10 Power from the maker and up to two other sorcerers. The anchor releases its stress cost. Only advancement restores spent Power.
- **Check conditions at round start.** The GM’s encounter board lists conditional permanent anchors belonging to soldiers on the roster. Resolve each before the first action. Select **Condition not met**, or choose a target, measure from the anchor and activate. **Undo** restores the review and affected actors together. A trigger costs no action from the maker. Using an enchanted item or potion is a separate choice on the sheet and costs its user an action and one stress. Handle off-roster anchors, intent, movement and the exact conditions at the table.
- **Blend two spells.** Pay one augmentation on each casting. Choose **I cast both** or name the other caster. With two casters, agree to cast simultaneously and confirm this on both sheets. Resolve the first roll and any GM approval, then use **Plan paired spell** on the other sheet in the same round. Each caster pays their own costs. The GM decides the combined effect. Closing an incomplete pair leaves both costs and dice as played.
- **Unstable fields.** Use **Cast from Spells** and pay the normal impeding-field point. An odd kept spellcasting die opens a choice of two extra augmentations. Spend both together or split them between capacities. Closing the prompt leaves the points for the GM to adjudicate. Approval and prepared release preserve the original allocation. Resolve blind rolls manually with the GM.

## Changes in 0.11.0

Open an encounter on any scene. Use **Major battle** for the Company round and **Structures & siege** for positions. The two panels work independently. The [full sequence](#major-battles-and-sieges-in-060) includes battle sorcery, final victory and casualties.

### Who rolls · pp. 3–4, 19–20

- Give players ownership of their soldiers. In **Company & NPC dice**, choose who rolls for the Company or whose soldier is most affected by the NPC. If several players own a soldier, choose the current player. Personal tests go to that soldier’s owner. The panel shows local table dice when there are no player owners.
- Agree on stress choices with each player before requesting the roll. The player chooses **Roll** on the board or the public request. The GM uses **Review battle or siege** on the public reply. Check the result before applying it or requesting the next roll.
- The Company result can lead to separate capture checks, one per downed soldier. A final defeat calls for a d10. The board saves each accepted roll while waiting for the next. Reopening the board resumes the pending request. The last approval applies the results together. Finish the sequence before changing the encounter, sheets or ownership. Cancel a stale request and review the situation first.

### One round at a time · pp. 14–16, 19

- Visible enemy attacks, automatic melee counters, recorded attacks and attacks from the wider army share one count. The board stops further voluntary attacks once a soldier has faced one, or two when severely outnumbered. If a soldier chooses another melee attack against a fresh opponent, the preview warns that a miss still triggers the compulsory counter on p. 14.
- The Company tally counts soldiers. Repeated hits count once, as do repeated misses. If a soldier both hits and misses, p. 19 gives no tie-break. The GM chooses how to count that soldier before rolling. This leaves the individual attacks and objective progress intact.
- As before, the table decides preparation, sorcery support, position, mounts and formation. Use **Record a table ruling** for pairings such as two NPCs.

### Siege positions · p. 20

- Use **Add section** for a castle or large ship. Select a section by name to return to its barrier and structural damage. The selected section also becomes available to Blast. Breaking a door does not demolish the structure.
- **Barrier** checks carried tools and quantities. Confirm separately supplied equipment only when it is actually available. Impossible combinations stay unavailable. A pick or mattock opens a wooden door without rolling or spending an Edge. Choose double progress or half time for a critical success. When tools change, the GM reviews existing successes because the table gives no conversion rule.
- **Siege engine** tracks each engine by name across all sections. Keep the same name when changing target or captain. Confirm a full day’s work by the team. Use the current day for another engine working alongside it, or the next day for another day’s work. Each engine tests once per day. Select only soldiers who also need **New day** in Care. This uses the normal day change, including expiring effects and infection, without granting three days of rest. Leave already advanced soldiers unchecked.
- **Undermining & sorcery** records the table’s agreed result from the impact table. Confirm a full week for undermining. Manage elapsed campaign time in Care. A Blast resolved against the position already applies impact. Never enter that hit a second time. The system adds no extra spell test, ammunition charge, repair schedule or starvation timer.

Existing positions retain their progress. The old engine uses **Engine 1**. An older unfinished breach may need the GM to confirm progress the first time a tool is selected. **Undo** restores a day and the affected sheets together. **Replay** restores the initial encounter.

## Changes in 0.10.0

Open **Squad and field play** in the Actors directory. **Session** handles handovers and advancement. **Stores** handles transactions and money tests. Existing 0.9.0 kit, coins, marks and pending reviews stay on the soldier.

### Player choices and advancement · p. 6

1. Use **Review handover** on the squad roster as usual. Foundry remembers both soldiers for session review. Changing a player’s character leaves the old soldier’s kit, injuries and earned marks in place.
2. On **Session**, discuss Cunning, Intelligence and Camaraderie together. The GM ticks unanimous answers and checks which soldiers each person played. Correct the list for swaps made outside the squad window or add a player without a login. Leave out reserves who only supported the squad. Choose **Record squad decision**.
3. Each player may choose one unchecked skill per unanimous yes, split between the soldiers the GM confirmed. For example, after switching from Stitch to Flint, two yeses could mark Stitch’s Lore and Flint’s Guile. Either choice can be declined. A former owner can propose a skill without seeing the old sheet. The GM checks availability and uses **Review player choices** in chat, or records choices at the table.
4. After the relevant players have chosen, use each soldier’s **Session** tab to roll their marked skills. Confirm the gains or **Finish without marks**. The GM can review any former soldier. **Close session** when everyone is finished. Reopening the same review cannot issue more choices.

Finish any earlier per-soldier awards on the original sheets before recording the first new session. Foundry cannot reconstruct who played whom from an old squad decision. The GM confirms the roster for that sitting.

### Supplies and pay · pp. 11–12, 28–29

- **Supplies.** Choose the soldier, transaction, item and quantity. Review the change in carried weight before applying. A transfer removes exactly what the recipient receives. Add new item types under **Kit**. Issue and use change tracked quantities. The table decides what is available and when anything is used.
- **Food and water.** A successful **Find food and water** hazard supplies four people for two days, or five days on a critical success. Under **Stores**, select the find, day and recipients. A day can be allocated in parts. The system keeps this separate from the weight of packed rations and waterskins.
- **Treatment.** Check available medical kit and confirm a Snag for low supplies or poor conditions, or an Edge for expert care. The GM judges these circumstances. The book gives no number of treatments per kit.
- **Pay.** Enter the agreed full amount and confirm whether the soldier is in their first year. First-year recruits get half pay. There is no preset salary or payday. The GM can use a printed sample cost or enter an agreed price. Review the exact coin counts and change. If a result includes a fraction of a copper, agree the coins paid at the table.
- **Replacement.** Record lost gear with the cost owed. Agree responsibility for broken gear with the supply sergeant. A waived charge is zero. **Pay debt or replace gear** pays a recorded cost once and returns the replacement to the kit. A savings debt returns no gear.

### Money tests · pp. 3–4, 23, 29, 35

Players roll publicly on **Stores** for soldiers they own. The GM selects **Review money test** in chat. The same dice determine the transaction, stress, any advancement mark and use of the squad approach. For play at a physical table the GM enters the player’s dice. For two dice, separate the results with a space.

| Activity | Resolution |
| --- | --- |
| Sell loot | Sell at 10% of the item’s value. With Haggler, a successful Guile or Insight test raises that to 15%. Haggler also gives its money Edge. |
| Gambling | Set the stake and test the lower of Guile and Insight. Net results are a gain of one stake or half a stake, or a loss of one or two stakes, from critical success through critical failure. Settle any loss beyond the purse at the table. |
| Savings | Confirm each six-month period and test Command. Critical success gives 1d10 sp, success gives 1d100 cp, failure gives nothing and critical failure creates a debt of 1d10 sp. Agree the creditor at the table. |
| Tonk | Enter a completed hand. Each loser pays each winner. All royal cards double the payout. A player caught losing the drop pays double. A draw requires no payment. Play the cards and adjudicate special plays at the table. |

**Reverse last transaction** restores the affected quantities, balances, marks and other changes for the GM who applied it. It checks that the affected values still match. Later notes stay in the Annals. Use this to correct a recording error. The GM still decides when time has passed and which expenses, supplies and debts apply.

## Changes in 0.9.0

Existing soldiers, encounters and squad records can stay in place. A wound from a previous build counts as an old injury unless a combat already tracks a lost action.

### Medicines and roll choices

After **Rest 3 days**, the healer can use **Medicines** to roll Lore in place of the Sick soldier’s Strength. Success clears ordinary sickness. Failure leaves the patient Sick and advances damage one step. Critical failure deals a single Wounded hit using normal damage progression. For an unhurt patient that means Stunned on a failure or Wounded on a critical failure. The patient gets one attempt per rest. Magical Affliction has its own rules.

On **In play**, click a skill, Luck, weapon or action to review its roll. For weapons choose a grip or throw when available. The preview includes Heft before armour. Choose **Roll d100** or **Roll 2d100** to submit, or dismiss with **Cancel** or **Escape**.

The soldier sheet and Power controls show the sources of Edges and Snags. Cancel them in pairs before choosing a roll. Existing stress limits, mandatory costs and feat exceptions still apply.

| Net circumstances | Available roll |
| --- | --- |
| 3 or more Snags | Keep the worse of two results. |
| 1 or 2 Snags | Keep the worse, or take one stress to roll once if allowed. |
| Even | Roll once. |
| 1 or 2 Edges | Roll once, or risk one stress for the better result if allowed. |
| 3 or more Edges | Keep the better result for free. |

In the roll pop-up a GM can open **GM override** to replace the net modifier for this roll. The spellbook has a separate **GM ruling** control. Chat records the ruling for that test. An automatic spell still requires no control roll.

### From a field objective to combat

1. **Carry an approach forward.** A successful best approach grants an Edge. A failed worst approach gives a Snag. The next soldier to make a skill test uses it, even on another sheet, for care, in a group, on defence or on a rolled Power test. A personal Company victory Edge can apply as well. Luck, advancement, damage and automatic spells leave the squad modifier alone.
2. **Review the roll.** With a modifier pending, have the player roll publicly. The GM reviews the posted dice in chat. The first applied test uses the modifier even if the player declined an optional Edge. A competing request becomes stale. Previewing, closing a review, private manual rolls and failed saves leave it in place. Combat **Undo** restores the modifier and keeps later notes. It stops if another field roll has superseded the record. Use **Used outside Foundry** to reconcile a test resolved at the table.
3. **Check field wounds.** If a soldier enters combat or joins as a reinforcement with an outstanding action loss, the board defaults to **Still owed**. Choose **Already lost** if the soldier paid it in the field. Taking the recovery action clears the debt. Reloading or starting another fight with the same wound does not charge it again.
4. **Call for an ambush or pursuit.** On the board, choose the roller and an owner under **Who rolls**. A higher-rated substitute must accept the stress risk. The player rolls from chat or the board. The GM uses **Review ambush or pursuit** to apply those dice. Closing the review keeps the roll available. Use **Cancel request** to withdraw a call if the circumstances changed. For solo play select **GM · solo or table ruling**.

| Group test | Critical success | Success | Failure | Critical failure |
| --- | --- | --- | --- | --- |
| Stealth | Enemy routs | Your side ambushes | Enemy alerted, ordinary combat | Enemy ambushes |
| Alertness | Your side ambushes | Ordinary combat | Enemy ambushes | Your side routs |

The GM confirms a rout before actions begin. Check the names, any pursuit and the objective in the review. Routed soldiers move to Reserve and fleeing NPCs can be pursued. If the job is to retrieve orders, routing the guards still leaves the orders to collect.

## Changes in 0.8.2

- **Force.** In a shared cast, choose the soldier carrying the ammunition and select a stack under **Force target**. The next shot from that stack gains an Edge if the target is within the spell’s range, including any range increase. The combat board checks the attack distance. On the soldier sheet, tick the range box to confirm. Firing spends the guided projectile even on a miss or beyond range. Choosing **Move a creature or object** gives no shooting bonus.
- **Swimming.** Use Agility for an ordinary swim and Strength for **Drowning in a storm**. Armour, load, injuries, Hold and Can’t Swim still apply.
- **Magnitude.** Magnitude I or higher grants one Edge on Strength tests to withstand or recover from damage. This applies automatically to hazards that can cause damage, even if only on a critical failure, and to Resilient and wound recovery. For a general Strength test, tick **Withstand or recover from damage** when appropriate. Lifting and marching receive no automatic Edge.
- **Shaping.** Active Shaping gives an Edge automatically for **Build or repair shelter**. For other construction or repair work, tick **Build or repair** on the Craft test. Leave it clear for unrelated tasks.
- **Scrounging.** A Company victory offers its Edge on the next Luck test to find an ingredient. Resolving the test uses that bonus even if you decline to risk stress. Lucky, Trick Bag and the victory together give three Edges, so roll twice without risking stress. A cancelled roll leaves supplies and the bonus unchanged.

## Changes in 0.8.1

- **Hold.** A held soldier cannot give orders, lead a patrol, take a voluntary skill action or help on a group task. Use the hazard or trauma controls for forced tests such as poison, falling and terror.
- **Head wounds.** After waking with a Maimed head, a soldier cannot use Shooting from the sheet, an objective, a group test or the combat board. This ends at Wounded or better. The GM still distinguishes reading and watch duty from other Lore and Alertness tasks.
- **Major battles.** Both sides of a restraint are occupied. A prepared spell remains available after release if the caster still has an action and can cast.
- **Casting feats.** Losing the last Sorcerer or Initiate feat preserves known spells but prevents casting, including quick Blast, preparations and battle support. The GM can restore eligibility through a later milestone.
- **Enemy called shots.** Exhaustion, sickness, impairing magic, long range or an explicit enemy Snag rule out a called shot. A shield on the defender alone does not.
- **Unhorsed knights.** After Hooked pulls a knight down, the mounted lance slot becomes a pike for attacks and counterattacks. Ordinary armour applies. Undo restores the mounted weapon.

## Squad and field play in 0.8.0

Open **Actors → Squad and field play**. Each world has one shared roster, one current field objective and a running record in **Annals**. You can use them without a scene, a combat or a sample character. Existing worlds pick up the new fields when loaded. Open the system again after restarting Foundry.

### Running a squad

1. Enlist soldiers. **Squad** lists the enlisted world Actors you can observe. It shows rank, player, wounds, stress, conditions, worn armour, ready shield, carried weapons and load. Click a name for the full sheet. The GM can grant Observer access to let others see a reserve.
2. Assigned soldiers are on duty. The GM can **Call up** and **Stand down** unassigned soldiers. The duty list is separate from combat sides and scene tokens. Players roll **Squad Luck · 50%** when reserves act in support.
3. To replace a wounded soldier, select the player, select an available soldier and choose **Review handover**. Confirm the change to the player’s Foundry character and any grant of Owner access. Later handovers restore permissions granted by this feature, preserving pre-existing access and other owners. **Return to reserve** releases the assignment. If you change characters through Foundry’s player settings, check permissions there too. The squad reconciles its previous grant at the next handover for that user.
4. A handover uses the existing Actor with their own inventory, advancement and injuries. Tokens stay in place. Use **Edit encounter** separately to change combatants. A token with its own unlinked data is outside this roster.

### Objectives and hazards

- **Objective.** The GM enters a task and its required successes. One is brief, two to four extended and five or more prolonged. Choose a roller, skill and any participants. A substitute with a higher rating than the lowest participant risks stress. Each successful attempt adds one success. The GM can correct progress, complete the objective at the target or abandon it.
- **Approaches.** Set a best or worst skill for its next use on this objective. Either outcome yields intelligence. A successful best approach passes an Edge. The worst approach has a Snag and failure passes a Snag. The [next soldier skill test](#from-a-field-objective-to-combat) uses it across the squad.
- **Annals.** The shared history contains names, handovers, field results, session decisions and shared notes. All players can read it. Keep the truth of risky information under **Intelligence**. Those notes use the current GM’s own user setting and stay out of squad entries and chat. Save notes before leaving the tab.
- **Hazards.** Choose the exposed soldier and review all four outcomes. Resolve each soldier separately outside active combat. Tests include forced marches, unfamiliar patrols, falls, fire, disease, poisons, deprivation, freezing, drowning, crowd crush, foraging, shelter and angry mobs. Freezing permits Lore or Strength. Automatic modifiers include Stifling and Ailing on a march, Landwise when foraging and Can’t Swim in water. Confirm other circumstances before rolling.
- **Table rulings.** Worn armour is ignored for hazard damage by default. Tick **Apply armour with GM approval** where it should help. Magical protection and escalating injuries still apply. The kept die locates a new Maimed or Dying wound. Use Agility to jump, climb or swim and Strength to lift, hold your breath or survive drowning in a storm. Injuries, load, armour and restraints restrict movement. The GM judges the consequences of failed movement, how to distribute food and whether critical results change danger. Use **Trauma** on the soldier sheet and **Ambush** on the combat board.
- **Player rolls.** Use Public chat. Players choose soldiers they own. The GM uses **Review field result** in chat to apply the proposed changes. The system rechecks the dice, access, participating Actors and shared record. Resolve proposals one at a time. Changes to the squad record expire pending proposals. GM rolls apply immediately.

### End of session

Use [player choices and advancement](#player-choices-and-advancement--p-6) to record unanimous answers and distribute any extra marks. Each player can split choices between soldiers they played. Review the resulting marks on each soldier’s sheet.

### Wider fighting

On any combat board open **Wider fighting** and enter starting totals for additional allied and enemy NPCs, excluding the participants already on the board. Company soldier attacks count individually, including Mayhem, Rapid Shot and manual hit or miss rulings. Hits at least equal to misses wound additional enemies. More misses wound additional allies. The table rulings are one wound per full ten still fighting and none in rounds without attacks.

Round advance records these losses. If the encounter ends mid-round, use **Record final round losses** once. Undo reverses the last change. Replay restores the starting totals. The major battle’s final casualty roll stays separate. For an ordinary NPC in the immediate fight the GM can select **Retreat instead of falling when Wounded** on the NPC sheet. Blooded opponents retain their higher threshold.

The [field tests](../tests/field.test.ts) cover the rules. The [installed-core checks](verify-core.mjs) simulate player and GM actions, failed saves, handover, permissions, chat review, shared awards and final losses against Foundry 14.371. The interface was also exercised in a browser with test Actors. Live multiplayer remains unverified for this release.

## Combat options and equipment in 0.7.0

Open the combat board for any encounter. Existing soldiers keep their issued kit and saved supplies. To begin with the new rules, try **Ambush** before the first action or open a soldier’s **Kit** to change equipment.

### Ambush and pursuit

- **Ambush.** The GM chooses group Stealth to spring an ambush or group Alertness to detect one. The board includes eligible soldiers on the roller’s side and shows the lowest rating. A better roller risks one stress. Hunter adds a Snag. The roll goes to public chat, and the GM can undo it.
- **Opening round.** Follow the [ambush table](#from-a-field-objective-to-combat) for both ordinary and critical results. During an ambush only ambushers act. Soldier attacks gain an Edge and +1 damage. Misses draw no reply. Each surprised soldier makes one Agility defence with a Snag, without a shield or Riposte. A hit adds one damage step. When there are fewer NPC tokens than soldiers, the GM can reuse an attacker’s weapon profile to resolve the remaining defences. Start the next round to return to ordinary combat.
- **Restrain.** In fighting range, use a free hand and test Strength. If an NPC initiates the hold, the soldier tests Strength to resist. A captive can thrash free on their turn. A restrained target grants an Edge to attackers, suffers a Snag on defence and loses shield benefits. The captor can release them and the GM can end the hold on the board.
- **Escape.** Choose the pursuer and spend an action to test Agility. Success moves the soldier to Reserve. The token stays on the map. When an NPC retreats, the GM can use **Pursuit** to try to catch them, including just after a rout. Success brings them back to the fight. Hunter adds a Snag to both tests. Runner can risk a stress to use Strength.
- **Sprint.** The board checks armour, injury and overencumbrance. Move the token on the map. The GM confirms the route and distance.

**Table rulings.** The book gives a Strength test without specifying how long a hold lasts. Here both parties are occupied until release, a successful break or an interruption such as a stunned captor. The GM can release someone without spending an action. Pursuit allows one attempt per fleeing NPC and costs no additional combat action. Use **Undo** to correct a mistaken choice. For combat between two soldiers or two NPCs, keep using **Record a table ruling**.

### Equipping a soldier

1. In **Kit**, choose **Add equipment** beside **Carried supplies**. Choose **Catalogue** for a weapon, ammunition, shield or armour. Choose **Other gear and loot** to enter an item name. Check the quantity and unit weight, entering an agreed weight where needed. Review the new carried weight and choose **Add to kit**. Use **Cancel** or **Escape** to leave the inventory unchanged. To turn loose loot into usable kit, pick an item in **Catalogue**, select its stack under **Source** and choose **Convert stack**. The quantity and total weight carry over.
2. Select **Worn armour** or **Unarmoured** and ready or stow the shield. Light armour protects only on an odd roll. The board uses the kept die. For a manual hit, indicate parity under **Wounds**. **Piercing** uses the armour’s reduced rating. **Ignore armour** bypasses even full plate. Custom NPC profiles have separate armour ratings from page 32, including heavy armour, plate and heavy plate.
3. Select the weapon on **In play** or choose the attack on the combat board. Alternate grips use the same physical item. Heavy weapons use the lower rating. Choose **Heft** to risk one stress for extra damage. Precise applies to called shots. Confirm Reach, Impact and Awkward when the situation warrants them. Use Hooked against a mounted target to pull them down and cap damage at Stunned. The table decides who is mounted and which formations qualify.
4. Add ammunition separately. Weapons of the same ammunition type draw from one supply. On the board, a crossbow takes one reload action and an arbalest takes three. Rapid Reload can reduce either by one. Each weapon type keeps its own countdown. Standalone sheet rolls spend ammunition, while the board handles combat timing, targets, reloads and recovery.

The [combat and equipment tests](../tests/tactics.test.ts) cover the new rules. The [Foundry checks](verify-core.mjs) also exercise the GM and player paths using the installed 14.371 core and a simulated client.

## Changes in 0.6.2

This release closes the ten cases under **Next corrections** in the [0.6.0 audit](RULEBOOK-AUDIT-060.md). All 19 reported defects now have passing checks. The audit also lists broader coverage gaps and table rulings.

- **Care and Hold (A2, A16).** Affliction counts as Sick for healing, stress relief and advancement marks. A medic can still stabilise a Dying patient. The Sick checkbox tracks separate illness, which can outlast the spell. Hold stops the medic from treating anyone. A Held patient can receive treatment and roll passive tests.
- **Guilt (A3).** Roll Power against Misery. Failure still costs two stress and a critical failure can taint the caster. A Broken soldier who becomes Lost is paralysed for one hour. Use **Trauma** for the Power test and Misery consequences afterwards.
- **Preparation and exposure (A7, A13).** Releasing a prepared concentration ritual carries its stress into the active ritual. Ending it or cancelling the preparation returns the paid point once, subject to sickness. Resilience can absorb the cost. Paying for Enervation with exhaustion and standing in its area now makes the caster Sick. Other targets resolve exposure separately.
- **Anchors (A8).** Temporary anchors count down in rounds, in **Spells → Elapsed** and when advancing days in **Care**. Record a given interval once. The GM can use **Age anchors 1 day** on a Dying or Slain maker without advancing recovery. Temporary anchors can still trigger before expiry. Permanent ones keep working.
- **Weakened (A11).** Every 30 days recorded in Care costs one Strength, stopping at 30. Lower ratings stay lower. Strength cannot rise while the flaw applies. Existing soldiers with the flaw begin their first tracked month at upgrade.
- **Injured arms (A12).** With one usable arm, ready a shield for defence or stow it in **Kit** to wield a weapon. Healing the injury restores the combination. The permanent One Arm flaw keeps its separate shield restriction.
- **Siege and capture (A14, A17).** Choose the exposed participant and check the injury preview before resolving siege impact. Confirm each downed soldier’s choice to risk stress for a capture Edge before the Company roll. See the controls below.

The 115 automated tests and 28 rule checks passed. The packaged system was checked with Foundry 14.371’s data classes and a simulated client. A separate browser test exercised the new siege and capture controls. The most recent live world rehearsal below covers 0.6.0.

## Changes in 0.6.1

- **Dying.** At three successes or failures, confirm the outcome on **Wounds** before giving further treatment. First aid can still save a soldier at two failures.
- **Keenness.** One enchanted projectile is spent on the first shot, hit or miss. If it expires unfired, it crumbles then. Both spear grips use the same carried spear, so expiry removes it once and the round can advance.
- **Blast and morale.** The quick buttons and Spells now agree on partial Resistance, dead fields and morale. Each fall affects surviving allies once and can trigger a chain of Fearful retreats.
- **Targets.** Reserves cannot be spell targets or area centres. Active neutrals remain eligible. To hit a siege position with Blast, select **Structure** by name. The position has no token, so enter the measured distance in yards and select anyone caught in the radius. A cast aimed at a combatant leaves the structure intact.
- **Replay.** New encounters record each token’s starting level and elevation along with its map position, service traits, skill ratings, armour, shield and NPC Magnitude. Older encounters can only restore the coordinates they recorded. Replay removes a flaw gained during play and keeps earlier flaws. In an older encounter the system saves missing values before the first action that changes them. It cannot reconstruct changes that went unrecorded before the upgrade.

## Major battles and sieges in 0.6.0

Use **Combat Encounters → Open encounter** or start an encounter on any scene. Ordinary skirmishes keep their existing rules. Choose **Major battle** before the first action to add the Company rolls from p. 19.

1. **Set the stakes.** Use an attack or progress objective when the scene shows only part of an army. Choose who has superior training and preparation, who has dangerous magical support, and whether the Company is severely outnumbered. Click **Start major battle**. An elimination or rout objective still responds to the last enemy on the map.
2. **Play the soldiers’ actions.** The board tracks each Company soldier’s hits and misses. Review mixed results before the round roll. At least one success and as many successes as failures give the Company an Edge. The GM can record a hit or miss through a table ruling. Defence and ordinary spell control are separate tests.
3. **Commit prepared sorcery.** On an eligible soldier’s turn, enter how a prepared spell helps, then commit it in **Major battle**. With GM agreement this spends the action and preparation, costs one stress and substitutes Power for the Company’s Luck. A caster with Magnitude contributes that many objective successes instead. During the enemy phase a sorcerous NPC can expend a ready spell to reduce progress by its Magnitude.
4. **Resolve attacks.** Separate attacks and automatic melee counters count toward each soldier’s required one or two incoming attacks. Once soldiers finish, select an additional enemy profile and use **Defend** or **Take hit** to fill missing attacks from the wider battle. A critical defence can grant an extra action. If the objective has already ended the fight, go straight to the Company roll.
5. **Resolve Company round.** This passes remaining NPC actions and records one win or loss. Victory gives each able Company soldier an Edge on their next test. Living downed soldiers check personal Luck against capture. Before resolving, the GM confirms each player’s **Risk 1 stress** checkbox. Lucky can give an Edge even on a loss. Victory provides an Edge for the check. A risked Edge rolls twice, keeps the better outcome and costs one stress only on failure. Captured soldiers go to Reserve. Start the next round from the normal board.
6. **Roll for the army.** Once the soldiers succeed, withdraw or fall, finish the last Company round and choose **Final Company Luck**. A tied or winning record gives an Edge. Zero wins gives a Snag. The soldiers’ result and the army’s result are independent. The kept percentile roll supplies equal percentages slain and wounded, with zero digits counting as ten. Defeat also rolls a cause. For a named NPC, check once using the first percentage band for death and the next for wounds. Select **Veteran or HQ** if only even rolls count.

Players roll in public chat and the GM reviews the results as described [above](#changes-in-0110). Company-wide Edges use the better result without assigning stress to a particular soldier. A won round grants the usual optional Edge to each eligible soldier. Multiple unspent battle Edges do not stack. **Undo** reverses the last board transaction. **Replay** returns to the initial roster and clears the major battle and siege records. Chat history remains.

### Structures and siege

Open **Structures & siege** on any encounter, enter a name, choose the material and barrier and set the position. Use **Add section** for further positions and select the active one by name.

- For a breach, pick the soldier and tool. The sheet shows the Strength successes needed. Impossible combinations are disabled. A pick opens a wooden door without a test.
- For bombardment, choose the engine and captain. Confirm that a team spent the full day working, check the selected Care calendars and use **Resolve full day**. A soldier uses the lower of Command and Craft. An allied NPC uses Luck and an enemy reverses it. A critical failure breaks the engine. Replace it when the GM agrees. A weakened structure adds one step to future impact. Metal can weaken but survives even Devastating impact.
- **Exposed participant** is independent of the soldier operating the engine. Choose a target on the field and check the name, size and injury. Human targets face Slain, large predators face Dying and war elephants face Maimed. The GM chooses the size for custom NPCs. **Avoid impact** tests a soldier’s Agility if they can dodge. A current disabling injury leaves **Apply impact** instead. The most affected soldier’s Luck success helps an allied NPC avoid impact and leaves an enemy NPC in the way. The GM can record Hit or Avoided directly and decides for neutrals. A Held target cannot move out of the way.

## Shared sorcery in 0.6.0

Use **Cast from Spells** on the board or the **Spells** tab on the actor. The combat shortcut opens the same planner. For a quick single-target Blast, the board still has its presets. **Choose the target before casting.** The sheet initially points at the caster.

- **Range and area.** During combat the board measures the straight line between token centres in yards, including the difference in token elevation. A target 60 feet directly overhead is 20 yards away. Area previews use the same distance for all participants, including allies and neutrals. Move tokens before committing. Reserves are off the field. Outside combat enter the distance and tick the additional affected actors. The GM adjudicates line of sight, terrain, touch, intervening barriers, objects and changing positions after a cast. Use **Unseen target**, skin contact, masks and the taglock owner as appropriate.
- **Casting and preparation.** A one-action cast or prepared release uses the acting combatant’s turn and applies the results together. Long castings require downtime. Preparations made in 0.6.0 store the actual spending choices. Release retargets the stored spell without another control roll or ingredient. Review older preparations by hand if their description contains custom spending. Named helpers need Initiate or Sorcerer, risk their own stress and contribute by group size and Magnitude. A failed public control roll may allow recovery or a Stubborn retry. The GM decides unintended consequences.
- **Review and undo.** A player’s combat cast or spell changing another actor goes to **Review spell** in chat. The GM checks the proposed results. Foundry recalculates the action from the recorded dice, current roster and range. Combat **Undo** restores targets, focus, preparation, supplies and actions. For a private cast outside combat choose **Manual targets / private roll**. Shared effects require public chat. **Secret answer** on an active Necromancy ritual shows the Power roll and verdict only in the acting GM’s private window. The GM gives the foretelling at the table. Silence leaves the count unchanged. The last answer ends the ritual automatically.
- **Active magic.** The board lists effects. Open the affected actor’s Spells tab or NPC sheet to inspect them. Fixed effects count down when the round advances. Outside combat advance elapsed time on the affected actor, or use Care to advance full days. Use **Your fixed spells** on the caster’s sheet to end a spell early or convert an eligible casting to concentration, including spells held on another sheet. Use **Maintain** to spend the action on the spell, including Pain. Injury, unconsciousness, ordinary combat actions and replacement casting break concentration. The GM ends Charm or Compulsion when danger threatens.
- **Damage and recovery.** Protection works through piercing and loses strength when a hit gets through. Choose the weapon or ammunition for Keenness. A carried weapon crumbles on expiry. Hold denies actions and defence. Affliction adds sickness and prevents speech without removing unrelated sickness when it ends. Enervation applies exhaustion to the whole area. Healing allows a qualifying one-day rest in Care. Vitality improves recovery and Dying tests. Dampening matches the energy. Resistance checks the incoming augmentations except against a matching taglock. Dispel targets the spell itself. Thaumaturgy checks the caster, known spell, target and fixed duration.
- **Study.** On Spells choose an eligible root or branch, then a [study method available to the soldier](#five-changes-at-the-table). After the displayed time, test the lower of Lore and Power and take one stress. Failure requires another period of study. Dampening requires the matching Blast energy.
- **NPCs.** On the token sheet, open **NPC sorcery**, assign spells and save the list. Use **Plan**, spend the allowance and cast. Two ready slots have three points each. Two strenuous slots have six points each and require ten minutes. Magnitude increases ready slots and budgets. **Forfeit** spends a slot to meet a stress cost. Stress rituals require another unused slot. **New day** refreshes use outside combat.

### Expert sorcery and GM rulings

- **Anchors and blends.** See [Persistent sorcery](#persistent-sorcery) for the work schedule, sharing Power, trigger conditions and paired casts. Select the spell on the maker’s sheet to trigger a temporary anchor or let a soldier use an item.
- **Power and spirits.** Use **Power, guilt & spirits** to set power aside, test guilt, resolve astral resistance, track feeding and recover drained skills. The GM can set possession, confirm abjuration and sever power after the true name is spoken. Never enter the private name. On attacks against a caster, mark an inscribed true name only if the weapon actually bears it.
- **Magnitude and fields.** The GM sets the field and Magnitude on each relevant sheet. Magnitude changes augmentation budgets, immunity, study, assistance, resilience, Power advancement, ritual speed and battle contributions. Dead fields end active magic. Enhancing fields grant a point. Impeding and unstable fields cost one. Spend the two extra points when the kept unstable-field control die is odd.
- **Timing and interpretation.** The planner uses the individual spell text and pp. 39–40 for capacities where sample builds or p. 42 differ. For mixed timers a round is five seconds, a month thirty days and a year 365 days. The table confirms study, scrounging, prolonged casting and rest. Narrative effects, spiritual bargains, moving areas after casting, setting the cost of area exemptions, secondary changes from partial Resistance and unusual Thaumaturgy alterations need GM judgement. Use **GM effects** for agreed special costs.

## Campaign play in 0.5.0

Existing soldiers keep their play state and original enlistment record. Open a soldier from **Actors** or use the book icon beside a combatant. The new controls work in any world using the system. A linked token shares its Actor’s campaign record. Use the token sheet for an independent copy.

### Care and recovery

1. **During combat**, select first aid on the encounter board. Choose the patient and use Lore or, with Stitches, Craft. The attempt spends the action and costs one stress. **Outside combat**, open the healer’s **Care** tab, select the treatment and patient, check the situation and roll. Choose a Snag for bad conditions or an Edge for expert nursing when appropriate.
2. **Watch the time.** The GM confirms elapsed time. On the patient’s **Care** tab, use **One hour passed** if Infection is still marked after an hour. Successful first aid before then clears the risk. Later aid can still save a dying patient. Every attempt marks Treated until the next damaging hit. **New day** refreshes daily feats and turns outstanding infection into sickness.
3. **Resolve Dying.** Confirm a completed Luck track on **Wounds**. A survivor saved by Luck or first aid returns to Maimed. Use **Care → Apply injury** for the lasting flaw. Choose the hit location and, for a head injury, the agreed or rolled result. A duplicate costs ten points in the corresponding skill, down to 1%. A Surgeon can stabilise a Dying patient, prevent a pending flaw or remove the most recent injury flaw. Surgery preserves unrelated flaws. An unconscious patient stays unconscious until woken. For a head injury, roll the duration on **Care** and wake them when the GM confirms the minutes have passed.
4. **Resolve rest.** Use **Rest 3 days** on the patient. This clears Exhausted and Drunk, ends concentration and preparations, advances the day and enables one recovery test. If Sick, choose **Recover from sickness** on the patient or **Medicines** on the healer and select that patient. Treat sickness first. For wounds, choose **Heal wounds** on the patient and nominate a soldier for critical stress relief. A successful test improves Maimed to Wounded or Wounded to Unhurt. A further attempt requires another rest.
5. **Record conditions.** Use **Gain Exhausted** or **Gain Drunk** on Care to apply repeated exposure. A second source makes the soldier Sick. **Sleep 8 hours** clears exhaustion and drunkenness and ends held magic. The checkboxes on Wounds remain available for corrections.

A player needs Observer access to see another soldier in the list. If the roll would change a patient the player does not own, the GM chooses **Review treatment** in chat. The system rechecks the actors, ownership, dice and result before applying it. Private rolls leave the shared sheets unchanged. Finish one treatment at a time.

### Trauma

On **Trauma**, each exposed soldier tests Terror with Command, Misery with Power or Outrage with Insight. A failure adds stress. Critical Terror failure costs the next action, including across rounds. If outside combat, confirm the forfeited action on the sheet.

Only a failed trauma test can take a Broken soldier to Lost. Follow the displayed effect for one hour, then choose **One hour elapsed · clear marks**. This returns the soldier to Appalled, clears advancement marks and any pending review, and prompts for Power. A failure requires a matching flaw or permanent stress. Permanent stress adds one step and sets a minimum for later relief. The GM decides whether an achievement, rescue or downtime warrants relief. Sick soldiers cannot take ordinary relief.

### Group tests

Open **Group** on the intended roller. Tick the participating soldiers. The sheet shows every lowest rating and names everyone tied. The GM chooses among ties. A higher-rated substitute risks one stress. For a two-skill test, select **Second skill**. The lower rating applies unless the roller risks stress for the higher one. A substitute cannot also buy the higher skill or risk stress for an Edge. Only the roller pays stress and marks failure. For personal harm or trauma, roll separately for each exposed soldier.

### Advancement and milestones

After distributing player choices in the squad window, use **Session** on each soldier. **Roll advancement** tests each marked skill once. A failure earns 1d4 and a critical failure earns 2d4, capped at 99%. Review the saved results before choosing **Apply gains and clear reviewed marks**. Reopening the sheet preserves the review. Luck never advances. Sick, Drunk or Exhausted soldiers cannot add new marks.

After sufficient time has passed, the GM can award a milestone. Choose a skill at 70% or below for +10, a new or replacement feat within the three-feat limit, removal of a flaw, a language, an eligible spell or a magic item record. The GM decides timing and eligibility. Item effects and exceptional training remain table rulings. The original enlistment record stays intact.

### Persistent supplies

**Kit** shows carried quantities, weight and coins. Use **Squad → Stores** for transactions. To adjust coins directly, choose **Receive or spend**, select a direction, and enter a whole number of copper, silver or gold coins. Check the new balance and confirm the amount. This changes only the selected currency. Use **Add equipment → Other gear and loot** to enter an item name, quantity and unit weight. Recognised equipment names create usable gear. Other loot remains a supply entry until you convert it. The GM sets prices and decides when to spend rations, medicines or other supplies.

Ammunition and unrecovered thrown weapons now come out of the soldier's inventory. A public attack on the board or a standalone sheet roll spends its supply once. Use **Recover a thrown weapon** during combat, or replace the item in Kit after retrieval. Ending combat preserves remaining stock. **Undo** reverses the last board action. **Replay** restores the encounter's starting supplies along with its other play fields. End combat before downtime or advancement if you intend to keep the campaign changes.

## Running an encounter

1. **Place the participants.** Open any scene. Choose an enlisted soldier or create an **NPC**. On the NPC sheet, choose a profile or expand **Custom weapons and qualities**. Enter the base hit and critical damage, piercing, range in yards and reload actions for each weapon. A ranged-only NPC can still counter unarmed in melee. Choose Guarded or Aggressive and at most one armour type. Nervous already includes Cautious and Vulnerable.
2. **Choose tokens.** As GM, choose **Combat Encounters → New encounter**. You can cancel setup without creating a combat. If you selected tokens on the canvas, they start included. Review the list of visible soldiers and NPCs. Assign each to Company, Opposition, Neutral, Reserve or Exclude. Both active sides can include both actor types. Neutrals and reserves sit out. Excluded tokens stay off the board.
3. **Check linked copies.** A linked token shares injuries and other sheet changes with its Actor. To use copies independently, the GM must confirm unlinking the listed tokens. Those sheets stay independent after combat. A different token of the same Actor can then be injured, healed or moved without changing its neighbour.
4. **Set the objective.** Give it a name, choose a resolution below and optionally write conditions for success. Everyone can see these details. Choose **Start encounter**. You can run a task with a single active soldier and no opponents.
5. **Play from the board.** Select a ready soldier and an opposing NPC, or choose **Test a skill** to attempt a task. The board handles attacks, defence, treatment and combat feats. Book icons open the corresponding token sheets. When two soldiers or two NPCs fight each other, resolve dice and special costs at the table. The GM uses **Record a table ruling** to spend the action and record movement, a hit or miss, reload or withdrawal. Enter damage before armour and mark piercing when appropriate. Fallen NPCs and withdrawals can trigger retreats on their own side. The flame button shows Momentum for the selected soldier's side.
6. **Adjust or resume.** GMs and players use **Combat Encounters → Open encounter** on the same scene. The button shows the current round. **Edit encounter** changes sides, adds visible reinforcements or revises the objective. Move an existing participant to Reserve to take them out of play. Changing the resolution resets successes. Adding tokens or separating linked copies clears Undo. **Replay** restores the starting sides and play state, keeps the current objective and returns late arrivals to Reserve. **End Combat** discards the round and replay record and keeps the current sheets.

### Choosing a resolution

| Resolution | When the objective is complete |
| --- | --- |
| GM decides | The GM chooses the result. This is the default for new encounters. |
| Objective successes | Use **+1 success** or **−1 success** for progress agreed at the table. Attacks do not advance it automatically. |
| Successful Company attacks | Successful attack tests by Company soldiers reach the target. The GM can award other contributions. |
| No active opponents | The last active opponent is out of the fight. |
| Survive complete rounds | The Company has someone standing when the required number of rounds has finished. Counting starts at round one. |
| Attack target or no active opponents | Either condition wins. Existing 0.3.2 encounters retain this rule and their original target. |

Counted targets range from 1 to 999. **Complete**, **Fail** and **Abandon** record a GM decision. **Reopen** clears that decision and checks the current conditions again. For a rescue, use **GM decides** or **Objective successes** so the last guard falling leaves the rescue unresolved.

## Feats and flaws in play

- **Check the roll preview.** The sheet and board read the soldier's enlistment choices. One Eye adds a Shooting Snag, Nervous risks stress on Alertness, and Lucky adds a Luck Edge. Bad Sight applies automatically to shots beyond ten yards. Tick situational modifiers such as Haggler when the circumstances apply. The GM settles uncertain cases.
- **Choose the right test.** Stitches adds **First aid · Craft** alongside Lore. The chosen skill receives any advancement mark. Phobia offers a Command test for the recorded fear. Specialist applies to the chosen skill when its narrow speciality fits. Look under **In play → Actions** for other trait tests.
- **Use combat feats.** Select an eligible **Combat feat or weapon option** before rolling. Heavy Hitter and Scrapper change the skill. Dual Weapons, Catch This! and Vicious Fighter change damage. Rapid Reload, Nimble and Resilient affect later actions. Rapid Shot and Mayhem offer an optional follow-up after a qualifying hit. Riposte needs an agreed Melee or Strength defence. The board tracks once-per-round uses.
- **Retry with Stubborn.** After an eligible failed public skill test, choose whether to take one additional stress and keep a second roll. The first cost and advancement mark still count. The attack resolves once. Luck cannot be retried. Handle private tests manually.
- **Track the day.** Cook, Dirges, Inspiring and Storyteller each have one use per day across their skill choices. Select eligible participants on the board for group relief. For a standalone sheet roll, apply relief to the participants by hand. Choose **New day** on the sheet to refresh spent uses.
- **Confirm story triggers.** When a flaw's stated trigger occurs, use **Trigger met · relieve 1 stress** on that flaw. Sick or Lost soldiers cannot take this relief. The GM decides when fictional conditions apply, including exposure to a fear. The table also chooses a skill for undefined terms in the draft, such as Influence for Disguises. Survivor offers Strength for recovery or illness with GM agreement.

## Changes in 0.3.2

This release fixes the [ten cases from the 0.3.1 audit](RULEBOOK-AUDIT.md#ten-reproducible-cases-to-fix). Existing actors and encounters can stay in place.

- **Acting and recovering** · Dying soldiers can roll **Stay alive** even when unconscious. Lost soldiers can take the follow-up Power test. Slain soldiers cannot roll. Under **Wounds**, healing to Wounded or better moves temporary locations to **Previous injuries**. Permanent flaws and unconsciousness remain separate.
- **Applying hits** · Use **Apply hit** for a real blow. A new Wounded or Maimed result costs the next action, even across a round boundary. Use the header controls for corrections. The encounter recognises wounds already present at the start.
- **Treatment** · Damage clears Treated even if Toughened prevents escalation. Armour that stops the whole hit preserves Treated. First aid can stabilise a Sick patient and prevent infection, but cannot heal them past Maimed or relieve their stress.
- **Enemy turns** · Guarded foes can reload, move or hold after their shared attacks run out. The GM can choose **End enemy actions** once no attacks remain. Long range blocks a called shot. For another disadvantage on the attacker, tick **Additional enemy Snag**. Use **Additional Edges/Snags** for the soldier's own modifiers. The skirmish uses the remaining Snags after cancellation to determine stress payment.
- **Sorcery** · Pick **Blast energy** before casting. Only the selected energy spends an ingredient when required. Cancel a prepared spell from the board or the sheet during a skirmish. Either route spends one action and ends concentration. A player submits it for GM approval. Do not record a second action. Eligible preparation and ritual stress are returned separately.

## Optional sample

Demonstration content is off by default in each world. As GM, open **Game Settings → The Black Company**, tick **Enable demonstration content** and save. This reveals the shortcuts without creating any soldiers or scenes.

Choose **Actors → Set up Cinder Ford** to create the map, soldiers, enemies, linked tokens and encounter. It reuses existing copies of the two sample soldiers, including any wounds or spent ingredients. To try just one soldier, use **Add Stitch** or **Add Flint** in Actors or on a blank Soldier sheet.

Turning the setting off hides the shortcuts, including **Open Cinder Ford**. It keeps all existing characters and scenes. Use **Combat Encounters → Open encounter** to continue a battle. **Enlistment** works with either setting.

## Play Cinder Ford

Sergeant Rusk is holding the crossing while a courier escapes. Stitch and Flint need to break his line and get onto the east road. Win with **four successful attack rolls** or by removing the last defender. Both soldiers going down ends the fight. For a shorter run, change **Edit encounter → Target** to two successes.

| Defender | Role | What to try |
| --- | --- | --- |
| Wick | Town watch | Within Stitch's fighting range. A fall can send Kite running. |
| Brann | Regular infantry | Shield gives a Snag to hit, then adds one damage step if struck. |
| Sergeant Rusk | Bodyguard | Aggressive and armoured. Flint can reach him with an extended Blast. |
| Kite | Partisan | Covers the road with a heavy bow. Wary gives an Edge to defenders. |
| Sedge | Heavy infantry | Holds the cart with mail, shield and a loaded crossbow. |

1. **Choose either soldier first.** Select a name on each side and check the action, range and predicted effect. Roll from the skirmish window to apply the result to the fight. The book icons open sheets. Sheet rolls are independent. Use the skirmish window for round changes and leave initiative blank.
2. **Try Stitch against Wick.** Start with Sword at 70%. A hit spends Wick's action and earns Momentum for the next soldier to attack. Choose an Edge or +1 damage before that roll. On a melee miss, an enemy who can still act hits back immediately. There is no dodge against a counterattack.
3. **Try Flint against Rusk.** Select **Blast · Wounded at 20 yd**. A controlled cast spends the ingredient, goes through armour and takes Rusk out. A failed Power roll costs the risked stress. Resolve a miscast at the table. Alternatively fire the crossbow to use Momentum. A miss can trigger an immediate enemy action. Reloading takes an action.
4. **Resolve the opposition.** Choose the enemy, its target and the weapon. For a separate attack, use **Defend · Agility** or **Take the hit**. Defence is free. A critical defence grants an immediate extra action. Use **Enemy moves or holds** or **Enemy reloads** for a non-attack. The panel counts the remaining attacks, tracks wounds and morale, and offers **Start round** when the round is over.
5. **Help the wounded.** If a soldier loses an action, resolve **Lose action · recover**. This clears Stunned. The other soldier can choose **First aid · Lore** for one stress. A dying soldier can also roll **Stay alive** on their own sheet when the GM calls for it. Resolve the lasting injury under **Care** and agree the timing of recovery with the GM.
6. **Try another approach.** **Undo** reverses the last panel change if its affected fields are still intact. **Replay** restores the encounter's initial health, conditions, supplies, advancement marks, service traits, ratings, armour, shield, spell state, enemy retreats and token positions. It keeps the selected goal, chat history and notes. The sample uses linked Actors. Replay also rolls back changes to those play fields made on their sheets during the encounter.

### Running the table

- **Movement.** Drag tokens on the map. One square is one yard on this map. On other scenes the board converts feet and metres to yards and treats other units as yards. The panel measures between token centres at the saved positions, even while the map animates. Melee allows a short jog within 10 yards. Confirm the route, cover and line of sight at the table. Use **Additional Edges/Snags** for circumstances agreed at the table. For a sprint or an action resolved separately choose **Move, ready or other action**. Check the position before recovering a thrown weapon.
- **First aid.** Choose a patient to see the distance from the medic and the patient's condition. The GM checks physical reach. Unconscious patients can still receive treatment and roll Luck to stay alive.
- **Unconsciousness.** A Maimed or Dying head hit marks the soldier unconscious. A GM can also use **GM rulings** on the board or **Wounds → Unconscious** on the sheet. The soldier loses concentration and held spells, leaves the action order and cannot be selected for an enemy attack. First aid stabilises a patient without waking them. When they recover, use **Wake** under GM rulings or clear the checkbox. The injury remains until healed.
- **Map markers.** Amber **FLED** marks a retreat. Red **DOWN** marks a fallen enemy. Soldiers show **KO**, **DYING**, **SLAIN** or **OUT** as applicable. These follow the linked Actor, including on undo and replay. The token stays in place.
- **Rulings.** Four successes represents a few enemies with moderate resolve. Each unused Aggressive foe may attack. This build rounds half the remaining Guarded foes up. The GM chooses which act. Retreat uses the first eligible ally in roster order. Weapons use their listed critical damage. The GM judges critical stress changes from danger, trauma, unconsciousness, special feats and larger battles. Correct health or retreat on the sheets, spent actions under **GM rulings** and Momentum with the flame button.
- **Sorcery.** The board resolves single-target Blast, including control, stress and damage. A spell can remove a foe but does not automatically earn Momentum or an attack success. Use **+1 success** when it advances the objective. For other spells and prepared releases use **Flint → Spells**. A shared cast spends the action. Use **Record a manual spell ruling** only for a separately adjudicated action.
- **Players.** The GM can play both soldiers. For separate players use **Configure Ownership** on the corresponding Actor to grant Owner access. Use Public chat for the shared board. The GM's actions apply immediately. A player rolls for their soldier, then the GM uses **Review action** on the chat card and confirms the result. With **Automatically apply player attacks** enabled in the world’s system settings, the active GM applies validated public weapon attacks from either the sheet or board. Attacks with manual Edges or Snags, alternative counter weapons, inscribed true names and other actions still require review. Finish one action before rolling the next. Stale proposals are rejected. Keep private information off this shared board.

## Play Flint

Flint starts with Power 60%, ten spells, one ingredient for each spell and mail in his pack. Open **Spells** and select a spell on the left. The red panel shows the proposed casting, including its time, range, target, components and duration. **Reset** clears only the proposed casting.

1. **Try Sense.** Choose Sense and **Cast spell**. It takes one round, uses no components and reaches a 50-yard radius while Flint concentrates. The separate **Psychic senses** button announces a 10-yard check without spending an action. If those senses are dulled, use Sense instead.
2. **Try Blast (Fire).** A simple cast inflicts Stunned through armour at 10 yards. **20 yd · Wounded** fills in the guide example. It spends the ingredient for Blast and risks one stress to buy one step of range and one step of damage. Check the preview and choose **Cast · Power 60%**. A 42 hits as intended. A 73 costs the risked stress and goes awry. An ally in an area is also at risk. Shared casts apply damage to affected actors and roll Luck for errancy when the actual distance exceeds 100 yards.
3. **Build your own casting.** Choose enough sources to cover the effects exactly. A single target costs two points to turn into a one-yard radius. Blast, Dampening and Elements use the smaller Potent radius steps. Open **Helpers, targeting and special effects** for extra sources, sight, skin contact, Scrying links and GM-agreed costs. Check **Under attack or moving fast** when attacked, running or riding swiftly. **Secret beyond 3 yd** attempts subtle casting. Any of these control triggers, augmentation, preparation or a condition affecting every skill prompts a single Power test. Choose the net Edge or Snag after the GM weighs circumstances.
4. **Resolve control.** An ordinary failure releases the spell. If eligible, take one stress to keep control or let the GM decide what goes awry. Exertion, risking stress for Edge and buying off a Snag use the voluntary stress choice. A critical failure always goes awry and adds one compulsory stress, on top of any risked stress. A critical success relieves one unless Sick. Abandoning an exerted casting costs the risked stress.
5. **Prepare ahead.** A spell taking at most ten minutes can be held on a successful Power test for one stress. The stored version retains its effects. **Release** or **Cancel spell** costs one action and relieves one stress if able. Neither spends another ingredient or rolls again. Use **Sleep and manual corrections → Sleep** on sleep or loss of consciousness. All prepared spells are lost and their stress remains.
6. **Manage concentration.** Resistance and Scrying take an hour and cost one stress until they end. Augmenting Scrying requires its ingredient. Use **End spell** to stop concentrating. Taking damage, attacking, dodging or casting another spell ends concentration automatically on this sheet. The board also ends concentration on other combat actions unless you explicitly maintain the spell. A conscious Dying soldier keeps prepared spells. Sleep, unconsciousness or death clears them.
7. **Replenish.** After a few hours of searching, select the spent spell and **Scrounge · Luck 50%**. Success replenishes that spell’s ingredient. For private rolls, use the boxes under **Sleep and manual corrections** to record the result. They do not adjust stress. Use the header to correct that separately.

### Table rulings and limits

- The time source follows the steps on pp. 39–40, with one action and one round at the first step. Agree long castings with the GM where p. 42 differs. This build treats failed preparation as an immediate release. Buying back control can direct that release, but only a successful test stores a spell. A soldier can hold one preparation of each spell.
- Armour, a ready shield or a maimed arm blocks gestures. Mute blocks words. The player checks other situational restrictions such as a free hand and clear speech. The GM rules on visibility and exceptions. **GM effects** reserves points for additional agreed uses. Scrying has options for contact and casting through a helper. Agree the effect before rolling.
- See [shared sorcery](#shared-sorcery-in-060) for target effects, durations, study, NPCs and expert sorcery.
- Public and in-character actions update the caster. Private, self and blind results stay in the selected chat mode and leave the shared Actor unchanged. A GM can apply a private control decision manually. If the soldier changes during a roll, use the card to reconcile the result.

## Play Stitch

1. Outside combat, select **Sword** and **Roll d100**. In combat, target an opponent, then click the sword to review the exchange. Stitch uses Melee 70%. Read the result and follow-up in Chat Messages. An ordinary hit is Maimed before armour. A critical hit uses Slain directly. A missed melee attack can consume an enemy's remaining action for an automatic counterattack. **Dodge** is for a separate attack.
2. **Edge** keeps the better outcome and risks one stress. **3+ Edges** keeps the better result for free. **Snag** keeps the worse outcome. **Take stress** buys off a Snag when permitted. The [roll controls](#medicines-and-roll-choices) show legal choices after cancellation. Equal outcome grades keep the first die.
3. Public tests, after any required GM review, record stress costs, eligible advancement marks and dying results. For private, self and blind tests, the recipient handles changes manually so updates to a shared sheet do not disclose a roll. The GM judges danger on criticals and tracks Momentum and enemy actions.
4. Under **Wounds**, enter a hit before armour, including agreed modifiers. Choose **Piercing** for reduced protection or **Ignore armour** to bypass it. Review the result, then **Apply hit**. With mail worn, Maimed becomes Wounded. A second equal hit escalates to Maimed. The sheet updates Infection, Treated and stress where applicable. Choose locations and resolve trauma or lasting flaws with the GM.
5. **Stay alive** tests Luck when Dying. Critical results count twice. At three successes or failures confirm the outcome under Wounds. The header + and − controls skip ordinary hit consequences. Increasing damage still interrupts concentration. Mark unconsciousness separately if the GM chooses it when a soldier is Dying.
6. **Kit** controls armour and a carried shield. **Record** holds the soldier's public history, shared field notes and editable skill ratings. Changes to text and ratings save on leaving a field. Use **Session** to review and apply advancement. Keep true names and private notes in the Annals.

Enlistment validates the shared schema 1 record and rejects duplicate soldier IDs. The original public snapshot lives at `system.enlistment`. Current skills, gear toggles and health are separate Actor fields. Back up the world for ongoing play. The Annals receives no changes.

The system tracks ingredients, prepared spells and concentration in `system.spent`, `system.prepared` and `system.focus`. Existing soldiers without these fields start with empty spell records. The Combat stores round actions, ambush status, restraints, pursuit, Momentum, shot counts, reloads, throws, fumbles, the objective and replay data. The soldier holds current inventory, wallet, service history, skills, active traits and recovery state. Older actors use their starting quantities until the first inventory change.

## Build and verify

Run from the project root with the existing npm dependencies and Info-ZIP `zip` and `unzip`.

```sh
npm run test:foundry
npm run verify:foundry
npm test
node foundry/playtests/rule-checks-060.mjs
node foundry/playtests/rule-checks-080.mjs
node foundry/playtests/rule-checks-0120.mjs
node foundry/playtests/rule-checks-0130.mjs
```

The four comparison scripts report 220 matches in 1.0.0. The last reports 74 of 74, including the original 65 comparisons and nine checks for the agreed rulings and workflows.

The Foundry test command rebuilds, runs the play tests and uses the installed core's common data classes to check the manifest, both soldiers and enemies. Adapter tests simulate private, blind and public rolls, ownership, player approval, concurrent edits, defeated markers, undo and replay with stubbed client and transport. It assumes the standard Mac app location. Set `FOUNDRY_APP` to the directory containing `common/server.mjs` and `package.json` to override it. No licence file or world database is read by these tests.

The build produces `output/foundry/black-company.zip` and its unpacked sibling folder. For a new installation, place the entire `black-company` folder under Foundry's `Data/systems/` and restart Foundry. On this Mac the system manifest is at `~/Library/Application Support/FoundryVTT/Data/systems/black-company/system.json`. Rebuilding the archive leaves the installed copy alone.

## Live rehearsal

In 1.0.0 the staged ZIP passed the local **Install System** check. A GM and two players passed the [three-client rehearsal](playtests/MULTIPLAYER.md) in a temporary Foundry 14.371 world. Stitch reconnected mid-response. The GM applied a spell, used Undo and closed a refusal. Two simultaneous field attempts survived a GM reconnect. The first applied once after a double-click and the other expired. A handover to a reserve and back restored the exact previous permissions. Run this check separately with `npm run test:foundry:live`.

For 0.14.0, a GM and two players used test copies of Flint and Stitch in a temporary Foundry 14.371 world. A prepared Fire Talent spared Flint on release. The sheet refused a weapon roll while a permanent anchor awaited review and directed the attack to the board afterwards. From his sheet Flint chose Ignite. Stitch’s player chose one stress before rolling Agility, and the GM applied the result. Undo restored treatment, stress and the original spell. After all three clients reloaded, Flint chose Extinguish with the same exemption and no further damage. The GM also used controlled critical rolls to record a narrative benefit and double progress on an ordinary field objective.

For 0.13.2, a GM and two players used test copies of Flint and Stitch with the required spells in a temporary Foundry 14.371 world. Stitch’s player dispelled an Illusion. GM approval cleared both recipients, including one hidden from Stitch, without naming the hidden recipient in the public result. Thaumaturgy rejected a one-option increase to Keenness and accepted two on release. A single Flash caused blindness, daze and full resistance on three targets. Silence and two private answers produced no chat messages. The count, final stress relief and end of focus survived reloads. A third answer was refused. The separate combat integration check verified Undo across two recipients.

For 0.13.1, a GM and two player clients joined a temporary world on Foundry 14.371. Flint’s player cast Keenness on Stitch’s sword. The GM approved the spell and transferred the sword to Flint, who already had one. A focus request from the old sheet was rejected. All three clients saw the transfer after reload. Undo returned the sword and its spell to Stitch. After Flint converted the spell to concentration, lethal feeding ended it and cleared his preparation. Stitch’s sword crumbled once. Flint’s anchor survived. Stitch could not use the item while Held or in a dead field. Once free, she used it for one stress. The result survived a second reload.

During 0.13.0 testing, a GM and two players joined a temporary world on Foundry 14.371. Flint cast Ignite outside combat. Stitch’s player rolled Agility and took a Stubborn retry. The GM applied the result and Stitch’s wound, stress and advancement mark survived a reload. Flint’s open sheet showed Keenness on Stitch’s dagger after approval. Converting it kept the dagger intact and ending the spell crumbled it once.

In combat a permanent Fire Talent condition blocked ordinary actions until Stitch’s player rolled and the GM applied the response. Flint still had his action. Undo restored Stitch’s health and reopened the condition. Marking it unmet kept the board open after a reload.

In 0.6.0 one GM launched the existing 0.5.0 world in Foundry 14.371. Major battle showed one attack due per soldier and blocked an early round roll. Undo restored ordinary play. The GM opened the Spells tab from Flint’s action, selected Dampening (Fire) and targeted Stitch 2.8 yards away. The preview included only Stitch. The cast spent Flint’s action and applied the ward to Stitch. Both states and the Undo record survived a complete client reload. Undo cleared the effect and restored seven ready, unhurt combatants and 20 bolts. Wick’s sheet offered two three-point and two six-point slots. The world was left at Setup. Multiplayer review and the full battle and siege outcomes were tested in the automated suite.

On 0.5.0, one GM opened the existing 0.4.0 world in build 371. Flint and Stitch tied at 50% Stealth. Switching to Lore showed Stitch at 30% and a stress risk for substituting Flint at 60%. Removing one bolt changed the sheet and board to 19. Both still showed 19 after reloading Foundry. Replacing it restored 20 and the original pack weight. The GM inspected Stitch's Surgery option, the trauma tests and the preview for three distinct session awards without applying them. The world returned to Setup with round one paused, all seven participants ready and unhurt.

The [campaign tests](../tests/campaign.test.ts) and [installed-core checks](verify-core.mjs) also exercise failed trauma, treatment across owners, private rolls, review after reload, milestone grants, shot costs, Undo and Replay. Separate connected players were simulated.

In 0.4.0 on build 371, one GM reopened the existing 0.3.2 encounter, checked Flint's Phobia test and inspected Wick's custom profile controls. Changing the objective to **Recover the ledger** with **GM decides**, moving Wick to Neutral and Kite to Reserve, then choosing **Undo** restored the original 0/4 objective and all seven ready, unhurt combatants. The world was left paused at round one and returned to Setup.

A separate automated check used the installed core data classes with a simulated client. It created a fresh encounter with Ash, two guards from one Actor, an excluded bystander and a neutral. It exercised player approval of a Stubborn retry, independent damage, Undo, reinforcement and Replay, including a reset of both sides' Momentum. That earlier check used a simulated player.

In 0.3.2 on build 371, one GM confirmed Flint's Fire preview, applied a hit through Stitch's mail and saw **Lose action · recover** on the board. Healing a Maimed leg moved it into history. A later injury left the leg clear. Dying disabled Sword and allowed **Stay alive**. Slain disabled the roll. Replay restored the earlier encounter to round one with both soldiers and all five enemies ready and unhurt. Player approval, multiple Blast energies and the other rules cases were checked in automated tests.

The [six-fight balance review](playtests/cinder-ford-03-06.md) includes four further live runs, a comparison of opening tactics, exact hit chances and the effect of Careful against Sedge's crossbow.

The [first full combat](playtests/cinder-ford-01.md) ended in round eight after Flint saved Stitch. In the [second crossing](playtests/cinder-ford-02.md), Stitch's critical dodge and Flint's extended Blast broke the line in round two. The second log includes the live checks for unconsciousness, patient range, token markers and movement in 0.3.1.

On build 371 the GM set up Cinder Ford, opened Wick's sheet and undid a successful sword attack, restoring Wick and the retreating Kite. Flint then rolled 27 against Power 60%, wounding Rusk at 14.1 yards. Wick fled. Brann countered Stitch's miss and Kite's arrow left Stitch Maimed. Round two, the lost turn and the spent Blast ingredient survived a reload. Replay restored both soldiers, the ingredient and all five defenders. A fresh combat reused the actors and tokens. The world was closed on round one. Test cards remain in chat. Live testing used one GM seat.

In build 371, the GM added Stitch from Actors and rolled Sword with Edge. Foundry kept 61 over 71 against 70% and displayed Maimed. A Maimed hit through mail set Wounded and Infection. Closing the sheet and adding Stitch again preserved the wound without creating a second Actor. Both marks were then cleared. Stealth suggested a Snag for worn mail. No player accounts were added and no multiplayer session was tested.

Flint was added alongside Stitch in the same world. Resistance set Shaky, then Sense ended Resistance and restored No stress. The 20-yard Wounded Blast rolled 100, broke concentration, spent its ingredient and set Distraught. A Luck roll of 1 replenished the ingredient. After clearing the rehearsal marks, a 26 prepared Blast. Reopening via Add Flint preserved it and Release returned the preparation stress without a second test. On a subsequent 81 the control dialog offered one stress and the chat card recorded control regained. Flint was restored to Unhurt, No stress, all ingredients available, no advancement marks and no held spells. The rehearsal cards remain in chat.
