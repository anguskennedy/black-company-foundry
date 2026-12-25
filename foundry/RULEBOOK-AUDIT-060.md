# Foundry 0.6.0 against the playtest rulebook

**The Black Company RPG Playtest 3.1 · v.261109 · 59 pages · Foundry VTT 14.371**

> **[0.8.0 update](README.md#squad-and-field-play-in-080)** · The second feature group now covers duty and reserves, handover, group decisions, objectives, field hazards, annals and wider NPC losses. See the [field checks](../tests/field.test.ts) and [Foundry checks](verify-core.mjs). The GM handles modifiers used on other sheets, movement consequences and risky intelligence. The original findings below describe 0.6.0.

> **[0.7.0 update](README.md#combat-options-and-equipment-in-070)** · The first feature group below is implemented. See the [new tests](../tests/tactics.test.ts) for combat options, equipment and NPC armour. The following tables describe the original 0.6.0 review.

> **[0.6.2 update](README.md#changes-in-062)** — All 19 cases now pass. Version 0.6.1 fixed the first nine and 0.6.2 fixed the other ten. The [rule checks](playtests/rule-checks-060.mjs) matched all 18 reproduced defects and 10 controls. The [packaged Replay test](verify-core.mjs) covers A19. Broader feature gaps and GM rulings remain separate. The findings and precautions below describe 0.6.0.

**I’d fix the resolution paths before adding another subsystem.** An ordinary infantryman facing the same two-point Blast can end up Wounded or Maimed depending on which button the player presses. In another test the victim fell both times, but only one route made their Unsteady ally flee. Either difference can decide an objective.

This review found **19 distinct problems**. The [repeatable checks](playtests/rule-checks-060.mjs) cover 18. I reproduced the nineteenth through the packaged system’s Replay command. The test numbers below identify cases, not priority. The broader coverage gaps and open rulings are listed separately.

## What has changed since the last review

The [previous audit](RULEBOOK-AUDIT.md) covered 0.3.1. Its ten immediate fixes still hold in the original cases. Since then, the system has gained configurable sides and objectives, custom NPCs, combat feats, care, trauma, group tests, advancement, persistent kit, major battles, siege actions and shared spell effects. The original participation and trait examples now work. Their wider chapters still contain gaps.

A GM can run a squad, carry injuries and supplies between scenes, and resolve an army outcome independently of the soldiers’ objective. The biggest risks appear where one subsystem hands a result to another. I would keep major battle and sorcery enabled during the next rehearsal and use the precautions below.

## Fix first · proposed 0.6.1

These nine cases can reverse a death, stop round advancement, alter the wrong target, change who stays in a fight or leave lasting changes after Replay.

| Case and rule | Reproduced in 0.6.0 | Acceptance check |
| --- | --- | --- |
| **A1** · Dying, pp. 10–11 | Start at two failures. Luck 83 completes the death track. Before the player confirms it, combat first aid 23 returns the patient to Maimed and clears both counters. [Luck](play.ts#L378) blocks another save, but [aid](campaign.ts#L207) checks only damage and Treated. | As soon as either track closes, require its outcome before further treatment. Check [Care](campaign.ts#L147), surgery and the [board](skirmish.ts#L442). Aid at two failures must still work. |
| **A15** · Keenness, pp. 18, 50 | Enchant **Spear (2H)**. Advance the round. Expiry throws “Check the quantity.” The combat choice uses `spear-2h` and the carried stack uses `spear`. [Expiry](arcana.ts#L101) looks up the alias but writes the alias back to [inventory](service.ts#L174). | Advance without error, remove one spear, retire both grips and restore everything on Undo. |
| **A4** · Keenness, p. 50 | Enchant one bolt. Fire once. Advancing five seconds charges for a second bolt. The effect follows the ammunition stack. [Shot](skirmish.ts#L886) · [Expiry](arcana.ts#L101) | Bind the enchantment to one projectile. One shot consumes one bolt, including on a miss. A later shot gets no bonus. Check unfired expiry separately. |
| **A6** · Blast and siege impact, pp. 20, 44–45 | Record a wooden gate. Cast a single-target Magnitude IV Blast at an infantryman, using eight points for damage. The gate is destroyed too. [Impact](weave.ts#L995) checks for any recorded site and the centre of the spell. | Require an explicit structure target or a GM-confirmed overlap. An unrelated gate stays intact. A deliberate Crushing hit still destroys wood. |
| **A18** · [Encounter reserves](README.md#running-an-encounter) | Place an NPC in Reserve. An area Blast excludes it, yet a direct Blast reaches it and causes Maimed damage. The [selector](magic-panel.tsx#L31) lists everyone and the [range check](weave.ts#L124) filters reserves only for a radius. | Exclude reserves as direct targets and centres, including on release and GM review. Leave active neutrals eligible. |
| **A5** · Resistance, p. 53 | Cast Blast at four yards with an ingredient, exertion, two damage points and Power 25 against Resistance 1. [Spells](weave.ts#L949) gives Wounded. The [Maimed preset](skirmish.ts#L954) ignores partial reduction. | Both routes give Wounded. Keep full resistance, matching taglock and Dampening cases. Here both points are damage, so no allocation ruling is needed. |
| **A9** · Dead fields, p. 58 | Repeat against an NPC in a dead field. [Spells](weave.ts#L951) prevents the hit. The [preset](skirmish.ts#L954) maims the NPC. | Either route must leave the target unharmed. Test the target’s field independently of the caster’s field. |
| **A10** · NPC morale, pp. 15, 32 | Put an Unsteady watchman beside regular infantry. The same Blast drops the infantryman either way. Only the [preset](skirmish.ts#L816) makes the watchman retreat. [Spell damage](weave.ts#L278) bypasses morale. | Resolve each fall once for all damage sources. Check Unsteady and chained Fearful retreats, allies, reserves and several simultaneous victims. |
| **A19** · Replay and permanent flaws, pp. 7, 58 | In the packaged system, guilt 99 gives two stress and Tainted. **Replay** restores zero stress but leaves Tainted and the changed service record. The [snapshot](encounter.mjs#L245) omits fields written by [adding a flaw](service.ts#L73). | Restore the pre-fight traits and other consequences of encounter actions. Preserve pre-existing flaws. Check both Undo and Replay, including an older encounter without those snapshot fields. |

**Implementation order.** Close the Dying window and fix item identity first. Next, have quick Blast construct the same spell request as the planner. Resolve target eligibility, wards, damage, morale and any explicit siege impact once. Check Replay against the actual fields changed by those actions. Keep the quick buttons.

## Next corrections · proposed 0.6.2

| Case and rule | Reproduced in 0.6.0 | Acceptance check |
| --- | --- | --- |
| **A2** · Sickness, pp. 11–12, 43–44 | Critical first aid leaves an ordinary Sick patient Wounded, but clears the wound completely during Affliction. [Care](campaign.ts#L219) reads the checkbox while [the rules helper](arcana.ts#L76) also reads magic. | Use effective sickness for healing, relief and marks. Keep Dying → Maimed legal. Ending Affliction must preserve separate illness. |
| **A3** · Guilt, pp. 7, 12, 58 | A Broken sorcerer fails a guilt test with 81 and 82. [Guilt](weave.ts#L561) sends them to Lost under Outrage. That selects murderous behaviour and the wrong aftermath choices. | Route guilt through Power and **Misery**. Apply paralysis and its aftermath. Retain the special stress and taint rules. |
| **A7** · Prepared rituals, pp. 37, 53, 59 | Start Shaky at Magnitude I with Resilience already filled. Shorten Resistance to two minutes and prepare it with 25. Stress goes **1 → 2 → 1 → 0** across preparation, release and ending. [Release](sorcery.ts#L573) refunds preparation, [ending](sorcery.ts#L282) refunds a ritual cost never charged. | Expect **1 → 2 → 2 → 1**. Release replaces the preparation cost with the active ritual cost. Cancellation should refund only preparation. |
| **A8** · Temporary anchors, p. 57 | Set a one-day anchor, then mark its maker Slain. [Care](campaign.ts#L336) refuses to advance the day. A day on [Spells](weave.ts#L508) leaves the anchor intact. | Let the GM age anchors independently of living-character recovery. Permit a trigger before expiry, refuse it afterwards and preserve permanent anchors. |
| **A11** · Weakened, pp. 6, 25, 58 | Over 30 daily advances, Strength stays unchanged. A failed [advancement](campaign.ts#L390) still awards +3 and a [milestone](service.ts#L111) allows +10. The flaw currently has [reminder text](service.ts#L61). | Lose one Strength per elapsed month down to 30. Block increases while the flaw applies. Respect existing lower ratings. A GM month boundary would also work. |
| **A12** · Injured arms, pp. 9, 17 | A Maimed soldier with an injured left arm still gets the [shield Edge](skirmish.ts#L467) while attacking with a sword. [Two-handed attacks](play.ts#L247) already recognise the injury. | Permit the shield or the weapon in the remaining hand. Prevent using both together. Check attacks and defence after recovery. |
| **A13** · Exposure, pp. 12, 39, 47–48 | Cast Enervation on the caster with exhaustion paying for one range step. The [cost](sorcery.ts#L619) and [area effect](weave.ts#L1012) both set Exhausted. The second exposure never produces Sick. | Resolve overlapping condition changes in order. One source gives Exhausted, two give Sick, and each other target is checked independently. |
| **A14** · Siege targets, p. 20 | **Avoid impact** rejects the war elephant NPC. Choosing Huge beast while a human soldier is selected gives the human the elephant’s Maimed result on an 84. The [selector](war-panel.tsx#L323) and [resolver](war.ts#L422) only use soldiers. | Choose the affected participant first. Support heavy and huge NPCs. Show the intended recipient and damage before applying it. Keep the NPC avoidance roll under GM control where needed. |
| **A16** · Hold, p. 49 | Hold prevents combat actions, but the same Held medic can initiate [first aid in Care](campaign.ts#L82). | Block physical actions while Held. Continue to allow passive tests and treatment of a Held patient. |
| **A17** · Lucky and capture, pp. 4, 19, 23 | A downed soldier with Lucky has the Edge on a personal Dying roll. After a Company loss, [capture](war.ts#L299) always draws one die and offers no Lucky choice. | Offer eligible personal Luck modifiers on capture. If the player risks the Edge, 81 and 24 should escape. Keep general Company rolls separate. |

## Mechanics still missing or partly manual

These are coverage findings from the rulebook and source review. They are outside the count of 19. A generic roll or a GM ruling can already carry many of them.

| Rulebook | What works now | What would make the biggest difference |
| --- | --- | --- |
| **Tests and objectives** · pp. 2–5 | [Individual tests](play.ts#L287), [groups and paired tests](campaign.ts#L82), [six encounter criteria](objectives.ts#L8) and GM progress | Track objectives outside initiative. Let the GM mark a best or worst approach and pass the resulting Edge or Snag to the next soldier. Record risky intelligence privately. |
| **Troop and campaign play** · pp. 6–8, 21–27, 30–31 | Soldier import, reserves, replacement participants, trauma, marks, review and milestones | Add a squad roster with rank, stress, wounds and kit. Hand an inactive soldier to a player without losing their history. Support shared session awards. Keep full enlistment in the existing creator unless the workflow changes. |
| **Injuries and hazards** · pp. 9–12 | Damage escalation, location effects, treatment, infection, surgery, exposure and recovery | Offer named hazards with individual tests and explicit consequence previews. Start with falls, fire, poisoning and forced marches. Carry through movement restrictions, including jumping, swimming and lifting. |
| **Tactics** · pp. 13–16 | Range, Momentum, counters, separate attacks, critical defence, called shots, careful attacks, passing and [GM rulings](skirmish.ts#L1064) | Link group Stealth or Alertness to a one-sided ambush round and its damage bonus. Add restraint, release, thrashing, pursuit and escape. Mounted and formation modifiers remain contextual. |
| **Equipment and traits** · pp. 17–18, 23–25, 28 | Issued weapons, medium armour, shield, ammunition, throws, reloads, contextual [techniques](traits.ts#L111) and trait uses | Add light armour parity, the heavy and plate variants, switching to acquired gear, Heft, Reach and Hooked options. [Heft is in the item description](../src/rules/gear.ts#L112) but has no dedicated stress-for-damage choice. Confirm physical limitations and special flaw effects at the relevant action. |
| **NPCs and larger engagements** · pp. 15, 19–20, 32–34 | Twelve [profiles](enemies.ts#L47), custom arms and qualities, stress to Stunned, morale, [army rounds, capture and casualties](war.ts#L117), barrier and engine tests | Add the one-in-ten losses for wider NPC groups **each round**, separately from the final army casualty percentages. Support remaining armour grades and a fall-or-retreat decision for ordinary Wounded NPCs. Link siege positions to actual targets. |
| **Supplies and money** · pp. 28–29, 35 | Persistent stock, ammunition, money, weight, custom loot and expenditure | A [loot entry](service.ts#L197) records an item’s weight and quantity. Acquiring a weapon this way does not create an attack. Link purchases, replacement debt, pay and gambling or savings results to the ledger. Tonk is optional. The table still decides when supplies are used. |
| **Casting and spell effects** · pp. 36–56 | Study, prerequisites, ingredients, preparation, helpers, NPC slots, areas, concentration, expiry, counterspells, wards and direct effects. The earlier check can plan all 46 entries, including energy variants. | Track the specific projectile and permitted attack range for Force. Limit Shaping’s Craft Edge to construction and repairs. Provide a way to convert fixed effects on another actor to concentration. Recheck active areas after movement with GM confirmation. Many environmental effects and sensory answers still rely on the table. |
| **Expert magic** · pp. 57–59 | Trigger records, Power costs, blends, field settings, severance, spirits, taint and Magnitude | Track elapsed anchor work and expiry beyond the caster’s life. Prompt for unstable-field spending and follow-up effects. Keep trigger intent, blend outcomes and spirit behaviour with the GM. |

### Suggested feature order after the fixes

1. **0.7.0 · Combat options and equipment.** Ambush, restraint, escape, usable acquired weapons, armour grades and weapon qualities. These affect ordinary encounters regardless of the scenario or party.
2. **0.8.0 · Squad and field play.** Troop handover, non-combat objectives, hazard resolution, wider NPC losses and shared campaign records.
3. **Later refinements.** Movement-sensitive spell effects, siege clocks, pay and savings. Keep the treatment of narrative outcomes lightweight.

## Decisions for the table

- **Attack limits in major battles, p. 19.** In observation R1, an ordinary battle allowed an army attack followed by a visible bodyguard’s attack on the same soldier, displaying two attacks against a requirement of one. The [current counter](war.ts#L51) establishes a minimum. Clarify whether it should be a hard limit, a warning or an explicit GM override. For now, resolve visible attacks first.
- **Multiple attacks, pp. 15, 19, 23.** The [round summary](war.ts#L55) counts the last attack result per soldier. Agree how to count mixed hit and miss results from Mayhem or Rapid Shot, and whether a round with no attacks gets the bonus. Record all attempts before changing the rule.
- **Edges and costs, pp. 3–4, 19, 36.** The system takes the better die for a Company Edge without assigning personal stress. Study with both sources offsets a Snag because the attempt already costs stress. Decide explicitly how those exceptions work. The GM judges danger for ordinary critical stress and whether a different skill advances an objective.
- **Conflicting text.** Keep the [existing playtest interpretations](../src/rules/rulings.ts) visible. These include missing skill names and the split between root lists. Weapon critical values, odd-numbered Guarded groups and inconsistent timing examples also need a consistent table rule. The issued dagger uses the knife profile, so the Precise bonus for a mercy dagger is a separate weapon option.
- **Spell intent.** A GM still needs to decide threatened harm, unseen obstacles, unusual targets, mixed augmentation removal, secret answers and consequences of a miscast. A5 used damage alone to remove that ambiguity.

## Playing safely on 0.6.0

- Confirm completed Dying tracks immediately. Check for temporary sickness and Hold before treatment.
- Use **Spells** for resisted or dead-field Blasts. Check morale after a fall. Keep reserves off the target list manually. Confirm any destruction of a recorded site before continuing.
- Avoid Keenness on the two-handed spear profile. Check ammunition after expiry and write down starting ritual stress.
- Use NPC damage controls for beasts struck by siege weapons. Check personal Lucky modifiers before accepting automatic capture.
- Use disposable copies for repeat tests with permanent consequences. After Replay compare the flaw list with the starting record. Check that no earned changes need to be kept before replaying.

## Evidence and limits

I used the supplied playtest rulebook with footer v.261109, the Foundry source and tests, and the local 0.6.0 package. The installed system directory matched the unpacked build. No world was opened and no system files were installed or replaced. These checks cover rules and simulated Foundry operations. They do not establish live multiplayer behaviour, visual layout or balance.

| Check | Result on the audited copy |
| --- | --- |
| TypeScript and the six Foundry test files | Passed, 99 tests |
| [Installed core checks](verify-core.mjs) | Passed on 14.371 with real common data classes and simulated client, dice and transport |
| [Earlier diagnostics](playtests/rule-checks.mjs) | Original regression cases rechecked. Spell planning alone does not verify the effect on a target. |
| [New diagnostics](playtests/rule-checks-060.mjs) | 28 comparisons, 10 matching controls and 18 differences, plus one observation for R1 |
| Separate packaged Replay probe | A19 reproduced through the GM commands in the same core harness |

Run from the repository root with the existing dependencies and build. The diagnostics print observations. A zero exit means the run completed. Inspect **DIFF** rows after each correction.

```sh
./node_modules/.bin/tsc --noEmit
./node_modules/.bin/vitest run tests/foundry.test.ts tests/sorcery.test.ts tests/skirmish.test.ts tests/encounters.test.ts tests/campaign.test.ts tests/war-magic.test.ts
node foundry/verify-core.mjs
node foundry/playtests/rule-checks.mjs
node foundry/playtests/rule-checks-060.mjs
```

**Reproducing A19.** In the [core fixture immediately after the preparation reset](verify-core.mjs#L582), use the caster as GM in public mode. Start without Tainted. Supply 99 as the next d100, resolve guilt at zero additional Snags, then invoke the board’s `restart` command. Compare `stress`, `seasoned` and `serviceFlaws` with the starting snapshot. Stress returned from 2 to 0. The soldier remained seasoned with Tainted. I ran this once with an in-memory extension of the fixture. It is outside the 28 comparisons.
