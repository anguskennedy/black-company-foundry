# Foundry system gap analysis

> See the [0.6.2 changes](README.md#changes-in-062) and [0.6.0 audit](RULEBOOK-AUDIT-060.md) for the fixes and remaining gaps. This page preserves the original baseline.

**Black Company Playtest 3.1 · v.261109 · Foundry 14.371 · system 0.3.1**

> **0.6.0 update** · [Major battles and sieges](README.md#major-battles-and-sieges-in-060) cover pp. 19–20, including capture, independent outcomes, casualties, barriers and impact. [Shared sorcery](README.md#shared-sorcery-in-060) covers NPC allowances, study, area targeting, timed effects, helpers, counterspells and expert sorcery through p. 59. [Rules tests](../tests/war-magic.test.ts), [core checks](verify-core.mjs) and the [live rehearsal](README.md#live-rehearsal) record coverage. The GM still decides intent, barriers, movement after casting, narrative outcomes, blends, trigger timing and secondary effects of partial resistance. The original findings below remain a historical baseline.

> **0.5.0 update** · [Campaign play](README.md#campaign-play-in-050) covers treatment and infection, surgery, three-day recovery, trauma and its aftermath, group and paired tests, end-of-session advancement, GM milestones and persistent inventory. See the [rules tests](../tests/campaign.test.ts) and [Foundry checks](verify-core.mjs). The table controls elapsed time, personal exposure, prices, supply consumption outside weapon use, milestone eligibility and magic item effects. The older findings below describe the version audited.

> **0.4.0 update** · [Encounter setup](README.md#running-an-encounter) addresses G1 with token selection, independent copies, editable sides and six resolution rules. [Feats and flaws](README.md#feats-and-flaws-in-play) addresses the T1 cases for One Eye, Nervous and Stitches, plus contextual tests, stress costs, retries, follow-up attacks and daily uses. The GM resolves narrative triggers, undefined skills and same-type matchups. See the [encounter and trait tests](../tests/encounters.test.ts), [integration checks](verify-core.mjs) and [live rehearsal](README.md#live-rehearsal). Campaign progression, large battles and broader spell effects remain separate work.

> **0.3.2 update** · All ten cases below are fixed. The observations and decisions below describe the original 0.3.1 audit. See the [updated play instructions](README.md#changes-in-032), [soldier tests](../tests/foundry.test.ts), [combat tests](../tests/skirmish.test.ts) and [Foundry integration checks](verify-core.mjs). The wider gaps in participant selection, traits, campaign play and spell effects remain open.

The system can run an imported squad through a GM-led skirmish. The main risk is that **the same event can have different consequences depending on which window the player uses**. Fix action eligibility, damage and turn accounting first. Then make the rules work for other soldiers, other objectives and a second session.

This review covers the supplied 59-page rulebook, the Foundry source, the packaged system, tests and six previous combat logs. Page numbers are printed rulebook pages. The [Annals audit](../RULEBOOK-AUDIT.md) covers generation and the forms separately. Character creation can stay in the Annals. This review asks what happens once a soldier enters Foundry. No scenario changes or rules changes are needed to reproduce the findings.

## Decisions for the next build

| Order | Work | How to tell it is done |
| --- | --- | --- |
| 1 | Correct the ten cases below. Share action checks across the sheet, skirmish, roll resolution and GM approval. | The same action produces the same legal options, cost and resulting state through each route. Invalid actions stop before dice roll. |
| 2 | Let the GM choose participants, sides and the objective. Apply the mechanical parts of the soldier's own feats and flaws. | Run a new encounter with original actors, two copies of one enemy and a bystander. A player can use Stitches, One Eye and a second Blast type without editing the actors by hand. |
| 3 | Complete treatment, trauma, group tests, advancement and persistent supplies. | An injured squad ends a session, advances, rests, swaps a reserve and starts the next session with the right wounds, skills and gear. |
| 4 | Extend spell effects, NPC casters, battles and sieges where the table needs them. | An effect can be applied, resisted, ended and undone. Company outcomes can diverge from the soldiers' successes. |

## Ten reproducible cases to fix

The IDs match the [read-only checks](playtests/rule-checks.mjs). Each row gives a repeatable example and a test for the fix. The checks use fresh in-memory actors. They exercise rule functions and render selected windows without writing to a world.

### Life, injury and actions

| ID · pages | Observed in 0.3.1 | Required behaviour |
| --- | --- | --- |
| **H2** · 7, 9–10 | Give a conscious soldier Dying or Slain. The skirmish offers zero actions. The [sheet](sheet.tsx#L216) still enables Roll and the [test resolver](play.ts#L228) accepts a sword hit on 30. The separate unconscious flag is the only incapacitation gate there. | Reject normal actions before rolling. Preserve Stay alive for Dying, including unconscious soldiers. Keep GM corrections and the required Lost recovery checks available. Test both sheet and board. |
| **H6** · 9, 14–15 | A heavy infantry sword against mail gives Wounded. [Apply hit](sheet.tsx#L396) leaves Sword available in the current fight. The [same blow on the board](skirmish.ts#L499) sets the lost action. A wound from a hazard or spell entered on the sheet can give a free turn. | A genuine new Wounded or Maimed hit costs the next action once, whether applied before or after acting. Keep manual track correction separate. Existing wounds at combat start must not cost another action. |
| **H3** · 9 | Lower Maimed to Wounded with Left leg still marked. [Defence](play.ts#L204) still forbids dodging. Stored arm and head entries also keep blocking weapons and [casting](sorcery.ts#L246). | End temporary location penalties on recovery to Wounded or better. Preserve the history, any permanent flaw and separately adjudicated unconsciousness. Test a subsequent unrelated wound. |
| **H4** · 11–12 | A critical first aid roll of 11 on a Sick, Wounded patient [returns Unhurt](skirmish.ts#L654). | While Sick, allow Dying to Maimed only. Keep treatment, timely infection prevention and the medic's combat cost separate from damage recovery. A Sick patient cannot receive ordinary stress relief. |
| **H5** · 11, 24 | A treated Wounded soldier with Toughened takes a Stunned hit after armour. Damage correctly stays Wounded but [Treated stays checked](play.ts#L313), blocking another attempt. | Clear Treated when a damaging hit gets through even if severity stays the same. A blow stopped entirely by armour should leave Treated intact. |

### Combat and tests

| ID · pages | Observed in 0.3.1 | Required behaviour |
| --- | --- | --- |
| **C1** · 15, 32 | Two unused Guarded enemies share one attack. Reload the second one first and the first can attack. Attack first and [the round ends](skirmish.ts#L101), removing the second enemy's reload or move. | Track remaining actions separately from the attack allowance. Both orders should allow one attack and one reload, with no second attack. Offer a quick way to end unused actions. This case has an even number of guards. |
| **C3** · 4, 7, 12, 32 | Exhausted, Sick and Overencumbered give three Agility Snags. Wary gives one Edge. [Preview](skirmish.ts#L332) offers payment of one stress against the remaining two. [Resolution](play.ts#L228) recounts the original three and throws after the dice are generated. | Use the same net factors for preview, payment, resolution and GM review. Also test three uncancelled Snags, a manual adjustment and a Distraught soldier. |
| **C2** · 14, 16, 33 | At 90 yards a heavy infantry crossbow is beyond base range. The defender gets the long-range Edge. [Enemy called shot](skirmish.ts#L307) remains legal and stacks another Edge, damage and armour bypass. Only the soldier's declaration checks prior Snags. | Check the attacker's existing disadvantages on both sides before applying the called-shot modifier. Long range alone must block this declaration. Distinguish attacker Snags from unrelated benefits of the defender. |

### Sorcery

| ID · pages | Observed in 0.3.1 | Required behaviour |
| --- | --- | --- |
| **M1** · 39, 45 | Learn Fire and Cold, then spend Fire's ingredient. The [skirmish](skirmish.ts#L182) always takes the first Blast. It refuses the Wounded preset even though the sheet accepts Cold. | Choose the learned energy and carry its spell ID through preview, expenditure, approval, undo and chat. The other energy's supply must be unchanged. |
| **M2** · 37–38, 53 | Prepare Blast, concentrate on Resistance, then cancel the preparation as a combat action. [Cancel](sorcery.ts#L391) leaves Resistance active. Recording the [other spell action](skirmish.ts#L486) also bypasses interruption. | In combat, cancellation spends the action and ends the old concentration. Reconcile the preparation and ritual stress separately, once each. Preserve any fresh focus created by an actual release and the Sick restriction on relief. |

**Two useful controls.** H1 confirmed that a new Dying episode caused by a hit starts at zero successes and failures. M3 found that all 46 spell variants could produce an unmodified plan on a synthetic caster with the full catalogue. That checks baseline availability only. Vitality, for example, offers muting and a generic point allocation, with no dedicated duration increase despite its examples on p. 55.

## Missing system support

These gaps include manual procedures and limited coverage. A missing button matters most when there is no reliable way to carry the resulting state into the next roll or session.

### General play and campaign continuity

| Book pages | Working today | Gap and next check |
| --- | --- | --- |
| 1–4 · Tests | Twelve skills, fixed Luck, percentile grades, Edge and Snag, failed-skill marks and basic condition modifiers. | Add group minima with ties, a substitute roller risking stress, and two-skill tests with the higher-skill option. Enforce the single voluntary stress choice across these options, feats and modifiers. Keep individual exposure rolls separate. Let players roll affected-soldier Luck for NPC tasks. |
| 5–6 · Scenes and squad | GM can set a combat success target and award or deduct successes. | Add a named objective outside combat, explicit completion, abandonment and changed objectives. Carry a best or worst approach modifier to the next applicable test. Show active and reserve soldiers, lowest skills and replacements. Keep intelligence and stakes with the GM. |
| 6, 21–27 · Soldiers and advancement | Validated shared import, manual marks and editable ratings. Re-import preserves the current actor. | Add end-of-session questions and optional marks, then improvement rolls with d4 or 2d4 gains, the 99 cap, review and clearing. Support approved milestones and acquired flaws separately from [original enlistment](main.mjs#L37). Keep true names private. Test an advanced actor after reload and re-import. |
| 7–8 · Stress and trauma | Six stress states, common restrictions, automatic costs, critical guidance and manual correction. | Add Terror, Misery and Outrage tests, Broken to Lost only on failed trauma, lost action for extreme terror, recovery timing, cleared marks and follow-up Power consequences. Offer GM-confirmed relief for rescue, survival and downtime. Preserve permanent stress where applicable. |
| 9–12 · Recovery | Hit severity, medium armour, locations, infection and treatment flags, Luck counters, aid, unconsciousness and a Surgeon roll. | Track the head injury's 1d10 minutes and allow GM recovery decisions. Link the survival flaw to its location, duplicate-flaw skill loss and 1% floor. Give Surgery a patient and apply outcomes. Track the one-hour infection window, next-day sickness, rest, medicines, repeated exhaustion or drunkenness and cures. Provide hazard results for confirmation. |
| 28–31 · Kit and Company | Starting equipment, armour and shield toggles. Reloads, throws, fumbles and shots live in the [fight](skirmish.ts#L23). | Make ammunition, gear replacements, coins, loot and pay editable and persistent. End a fight after firing one bolt, start a different one and verify 19 remain unless replenished. Record current rank, assignment and languages without changing the original import. |

### Encounters and combat

**G1 · pp. 5, 13–16.** I rendered a completed encounter named *Take prisoners*. The [board](battle-sheet.tsx#L309) still says *Break the line* and [announces an open road](battle-sheet.tsx#L558). No remaining enemy also triggers automatic victory. A capture, rescue or delaying action may still have failed. Store the GM's objective, optional threshold and resolution criteria with the encounter. Use neutral defaults and make the sample setup optional in the [Actors directory](encounter.mjs#L685).

- **Participants.** [Setup](encounter.mjs#L205) takes visible linked tokens, expects distinct Actor IDs, and [treats each NPC as an opponent](encounter.mjs#L127). Add explicit participants, allies, neutrals and reinforcements. Identify combatants by token so two guards made from one template can be wounded separately. Test on a fresh scene without either sample soldier.
- **Tactics, pp. 13–18.** Free soldier order, Momentum, counters, immediate ranged responses, critical defence actions and basic range checks work. Add ambush setup and one-sided actions, restraint and resistance, pursuit, escape, mounted movement and explicit non-attack choices. Distinguish map distance from movement already spent. Show the GM when formation, cover or a special weapon quality might apply.
- **Equipment, pp. 17–18, 28.** Imported medium armour and the common issue work. The [current armour calculation](play.ts#L308) only distinguishes worn and unworn. Add light armour parity, heavy and plate protection, movement restrictions and alternate equipment. Apply Heft, Precise, Hooked and appropriate situational qualities. Check a maimed arm against the actual hands in use. Keep the derived Heavy skill and thrown-weapon tests.
- **T1 · Feats and flaws, pp. 23–25.** The audit reproduced three omissions. Stitches only offers Lore for aid, One Eye contributes no Shooting Snag, and a failed Nervous Alertness test marks advancement without the required stress. Prioritise unconditional traits and optional substitutes, then reaction and usage limits such as Stubborn, Rapid Reload, Rapid Shot and Mayhem. Cover benefits and disadvantages equally. The system already recognises Surgeon, Toughened, Mute, Spell Expert and Trick Bag in some actions.
- **NPCs, pp. 15, 32–34, 38.** Twelve [profiles](enemies.ts#L44) cover the sample opponents. Add custom arms and qualities, distinct armour grades, Cautious and Vulnerable, stress-to-stun conversion, choice of fall or retreat, and consistent morale when the GM records a casualty manually. Add daily ready and strenuous casting allowances for NPC sorcerers. Other NPC losses should use round-level attack results.
- **Larger battles and sieges, pp. 19–20.** Add the Company's round roll, prepared sorcery contribution, capture and independent final outcome. Barriers, siege crews, daily tests and impact effects can follow. The command structure on pp. 30–31 is useful context. Tonk on p. 35 is an optional activity.

### Sorcery and spell effects

- **Casting, pp. 36–42.** The sheet already handles basic psychic senses, component checks, a single Power test, loss of control, ingredients, several augmentation sources, preparation and concentration. Add study and prerequisites for learning during play, named helpers with their own stress, linked targets, time spent, visibility and touch decisions. The current [board presets](skirmish.ts#L142) only resolve single-target Blast. Other spells require a sheet cast followed by a separate action entry. A single confirmed action should charge resources once and support undo on all affected actors.
- **Effects, pp. 43–56.** Follow a spell beyond its card. Start with Protection and Keenness on damage, Resistance and Dispel on incoming effects, and Healing on recovery time. Add duration, suppression, end conditions, areas including allies, mass scales and spell-specific spending. Charm and Compulsion need their combat restrictions surfaced. Keep secret Necromancy checks and unintended effects under GM control. The [planner](sorcery.ts#L116) currently supports only selected capacities.
- **Expert rules, pp. 57–59.** Blends, anchors and their minimum stress, enchanted items, setting power aside, fields, true-name effects, taint and Magnitude need dedicated support if used. Generic effect points and warnings can remain the interim route. Avoid putting private identities into public chat or actor data.

## Calls for the table

| Pages | Interpretation to document |
| --- | --- |
| 3–4, 7–8, 37–39 | Use danger to judge ordinary critical stress. Spell control has explicit results. Keep compulsory costs distinct from voluntary risk or payment. A failed spell normally takes effect under GM control. |
| 9–11 | Stabilisation leaves the recovery decision with the GM. An unconscious patient stays unconscious. A conscious survivor may still be incapacitated. Offer that choice and prompt for consequences instead of automatically returning every survivor to action. |
| 13–15, 18, 32–34 | Keep listed weapon critical severities where they differ from the general two-step increase. Avoid double counting. Confirm how odd numbers of Guarded foes round. The current system rounds up. A Wounded NPC can fall or retreat, which matters for Unsteady. The GM should choose when that difference matters. |
| 15, 23–25 | Riposte names defence skills outside the usual Agility defence. Confirm when it is usable. Agree equivalents for undefined skill names such as Stamina and Influence. Preserve the [existing creation rulings](../RULEBOOK-AUDIT.md#calls-to-settle-before-play). |
| 36–42, 43–56 | Casting-time tables and some spell examples disagree. Record the chosen timing scale and the priority of individual entries. Use Luck for replenishment where the book names an unavailable skill. |

## Evidence and verification

- [Fight 1](playtests/cinder-ford-01.md) exposed the distinction between saving a life and waking a patient. [Fight 2](playtests/cinder-ford-02.md) verified the wake control, patient distance, map markers and movement updates. Keep these as regression cases.
- [Fights 3–6](playtests/cinder-ford-03-06.md) exercised forced hits, loss of actions, a rescue and spell control. Fight 4 returned a conscious survivor to action immediately. The GM should be able to defer that return. The six outcomes do not establish a need to change weapon damage or morale.
- The installed system matched the unpacked 0.3.1 build. All 63 existing tests passed, including 32 Foundry tests. The [core check](verify-core.mjs) uses installed 14.371 data classes and simulated client interactions. The earlier live sessions used one GM seat. This audit did not start a world or verify simultaneous clients. Before group play, test a separate GM and two players on a new scene, including overlapping requests, private rolls, a declined action and reconnection.
- The diagnostic below prints observations against the current source. Its successful exit means the examples ran. Compare results with the rows above. Convert each corrected case to a regression assertion in the normal suite. I used targeted checks by chapter. Individual feat and spell combinations and GM rulings have partial coverage.

Run from the project root with the existing dependencies and unpacked build.

```sh
npm test
node foundry/verify-core.mjs
node foundry/playtests/rule-checks.mjs
```
