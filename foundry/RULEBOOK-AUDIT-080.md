# Foundry 0.8.0 against the playtest rulebook

**The Black Company RPG Playtest 3.1 · v.261109 · pp. 1–59 · Foundry VTT 14 Stable 13, build 371**

Reviewed against source `66876c1`. [Playing guide](README.md) · [Previous audit](RULEBOOK-AUDIT-060.md) · [Repeatable checks](playtests/rule-checks-080.mjs)

> **[0.12.0 status](README.md#changes-in-0120)** · G7 now tracks anchor work and eligible helpers, shared Power, round-start reviews, paired castings and two extra augmentations on an odd kept unstable-field roll. The GM still decides trigger conditions, changing areas, the effects of blends and work periods beyond the six printed on p. 57. Earlier status notes describe their respective builds.

> **[0.11.0 status](README.md#changes-in-0110)** · G6 now counts incoming attacks across the board and army, asks for a ruling on mixed attacks, checks tools and records confirmed siege days across multiple sections. G8 now includes player rolls for battles, capture, siege and NPC Luck with GM review. Position, mounts, formation, same-type combat and ambiguous outcomes stay with the table. G7 remains open. The original audit below describes 0.8.0.

> **[0.10.0 status](README.md#changes-in-0100)** · G4 now records choices per player across handovers. G5 covers stores, forage, pay, replacement, loot, gambling, savings, debt and settlement of a played Tonk hand. Supply scarcity, actual prices, wages, elapsed time and card play remain table decisions. G6, G7 and the remaining shared rolls in G8 are open.

> **[0.9.0 status](README.md#changes-in-090)** · Both rulings (T1–T2), critical ambush outcomes (G1), squad modifiers (G2), outstanding field wounds (G3) and player rolls for ambush and pursuit (part of G8) are implemented. All 48 current comparisons match, including the former G3 observation. [0.8.1](README.md#changes-in-081) and [0.8.2](README.md#changes-in-082) fixed B1–B11. The original findings below describe 0.8.0.

**Fix action eligibility first.** The same character can be stopped on one screen and allowed to act on another. A particularly costly example is a former sorcerer who can still damage an enemy with Blast. The next priority is making sure a modifier applies to the correct roll exactly once.

The review found **11 reproducible issues**, **two decisions about treatment and roll overrides**, and **eight areas of incomplete automation**. The suggested patch groups below are a work plan. No rules have been changed.

## What has moved on since 0.6.0

- **Combat and kit.** Ambush rounds, restraints, escape, pursuit, acquired weapons, armour grades and weapon options are in place. The remaining problems involve a few particular actions and the transition between states, such as becoming unhorsed.
- **Squad and field play.** The roster, reserve handover, group objectives, intelligence, individual hazards, shared awards and Annals are usable. Wider NPC casualties now have a round tally separate from the final army result. An ordinary Wounded NPC can fall or retreat.
- **Earlier fixes.** All 28 comparisons from the [0.6.0 diagnostic](playtests/rule-checks-060.mjs) still match. The built system also passed the Replay check. The earlier question about how many times an army and an individual enemy can attack one soldier remains open.

## First patch · proposed 0.8.1

These six issues allow an action or weapon that is unavailable under the conditions shown. Check the choice when presenting it and check again before applying the result, including GM review of a player roll.

| ID and rule | What happens in 0.8.0 | How to verify the fix |
| --- | --- | --- |
| **B1 · Hold** · p. 49 | While Flint holds Stitch, marching is blocked. Stitch can still lead a Command objective, patrol unfamiliar territory and use Command on the sheet. The [group check](campaign.ts#L108) and [sheet check](play.ts#L279) block selected physical skills. | Block deliberate actions by a held roller or helper. Let victims resist poison, falls and compulsory trauma. A Command roll to withstand terror must remain possible even though giving orders is barred. |
| **B2 · Maimed head** · p. 9 | After waking, a soldier with a Maimed head cannot attack with a crossbow. The same soldier can shoot a rope via a [field objective](field.ts#L225), [combat task](skirmish.ts#L508) or [sheet skill](play.ts#L292). | Refuse Shooting on all three routes until healed to Wounded or better. Flag reading and watch duty where relevant. Keep unrelated Lore and Alertness uses available. |
| **B3 · Restraint in a major battle** · pp. 14, 19 | Flint prepares Blast, then an enemy restrains him. His ordinary choices are to thrash or pass. [Major battle](war-panel.tsx#L183) still lets him [spend the spell and replace Company Luck with Power](war.ts#L237). | A restrained soldier cannot commit the spell. Rejection must leave preparation, stress, action and Company roll intact. Freeing him restores eligibility. |
| **B4 · Losing the last casting feat** · pp. 6, 36 | With GM approval, trade Flint’s two Sorcerer feats for Lucky and Resilient over two milestones. [Spells](weave.ts#L368) refuses to cast. [Quick Blast](skirmish.ts#L448) still uses the known spell and inflicts Stunned on a guard. | Require a current Initiate or Sorcerer feat on every casting route, including prepared battle support. Keep spell knowledge separate from permission to use it. Retaining either feat should still work. |
| **B5 · Enemy called shots** · pp. 12, 14–16 | Mark a guard Exhausted. The [board](skirmish.ts#L569) recognises impairment but still permits an armour-ignoring called shot. Manually ticking [Enemy Snag](skirmish.ts#L668) correctly blocks it. | Make an existing enemy Snag disqualify the shot, whether inferred or entered. Check Sick and long range too. A healthy enemy in range remains eligible. |
| **B6 · Knight pulled from the saddle** · pp. 18, 34 | A successful [Hooked attack](skirmish.ts#L1111) unhorses the knight. Next round the knight can still counter a second soldier with the [mounted, Piercing lance](enemies.ts#L106). | While afoot, use the pike profile or require another legal weapon. A lance must lose its mounted Piercing benefit. Check both counterattacks and separate attacks, then Undo. |

## Second patch · proposed 0.8.2

| ID and rule | What happens in 0.8.0 | How to verify the fix |
| --- | --- | --- |
| **B7 · Force** · pp. 48–49 | Cast unaugmented Force on a bolt. A crossbow attack gains an Edge at both 9 and 50 yards. Both are within normal weapon range. Only the first is within the spell’s 10 yards. The [bonus](skirmish.ts#L566) and [consumption](skirmish.ts#L1216) check for ammunition generally. | Store the chosen projectile and effective spell range. Test at 10 and 11 yards, with extended range and with different ammunition. Where distance is unavailable, ask before applying the Edge. |
| **B8 · Swimming** · pp. 2, 9, 12, 17, 24 | [Swim](field.ts#L161) uses Strength. The skill list assigns ordinary swimming to Agility. The separate storm drowning test correctly uses Strength. | Change Swim to Agility and update the guide’s field ruling. Retain the Can’t Swim Snag, armour, overload, Hold and chest restrictions. Keep storm resistance on Strength. |
| **B9 · Magnitude** · p. 59 | Magnitude I gives the recovery Edge in [Care](campaign.ts#L207). The same soldier receives no Edge on [Strength against a 20-foot fall](field.ts#L256). | Apply one Edge to Strength tests to withstand or recover from damage. Test a fall with and without Magnitude, a recovery roll, and an unrelated lift. Avoid doubling the existing recovery benefit. |
| **B10 · Shaping** · pp. 12, 54 | The [sheet](play.ts#L348) gives an Edge to generic Craft while Shaping is active. [Build or repair shelter](field.ts#L147), an explicit use of the spell, gets none. | Apply the Edge automatically to shelter work. Ask whether a generic Craft test is construction or repair. Check a craft task outside that scope and an expired spell. |
| **B11 · Company Edge on scrounging** · pp. 19, 39 | Win a battle round, then roll Luck to replace a spent ingredient. [Scrounge](spellbook.tsx#L474) offers an Edge only for Lucky or Trick Bag. Even an explicit Edge request rolls normally and [consumes the Company bonus](sorcery.ts#L493). | Offer the earned Edge on the next test and show its source. Consume it once when the test is resolved. Check combinations with Lucky and Trick Bag and a cancelled roll. |

## Two decisions before changing outcomes

**T1 · Medicines · pp. 11–12.** The healing table places Wounded damage in the critical failure column. The sickness rule gives one step of damage on a failed recovery. With a Sick, otherwise unharmed patient who has rested, [Medicines](campaign.ts#L310) applies Wounded on both 83 and 99. Unassisted recovery on an ordinary failure gives one step, Stunned. **I recommend treating Lore as a replacement for the Strength roll.** Keep the one-step consequence for an ordinary failure and apply Wounded on a critical failure. Confirm whether the table instead wants an ordinary failed treatment to leave the patient unchanged. Also test patients who already have damage.

**T2 · Manual roll modes · pp. 4, 7, 12, 37.** With Exhausted, Sick and Broken, a player casting Force on their own bolt has three Snags. With dice 21 and 86, Auto keeps the failure. Selecting Normal or 3+ Edges succeeds. The [spell selector](spellbook.tsx#L371) accepts the change and [the roller](sorcery.ts#L385) honours it. The [ordinary sheet](sheet.tsx#L891) also supports manual choices. The GM can always judge circumstances. **I recommend showing the calculated modifiers and requiring an explicit GM override to bypass a compulsory result.** Keep the ordinary choice to decline a voluntary Edge.

## What still needs manual handling

| Area | Current limit and what to do at the table | Useful next improvement |
| --- | --- | --- |
| **G1 · Critical ambush results** · pp. 12, 16 | [Ambush](tactics.ts#L148) applies the ordinary combat opening even when the roll is critical. On critical Stealth success the enemy should rout, and on critical failure the enemy ambushes. On critical Alertness success the soldiers get the ambush, and on critical failure the soldiers rout. Apply the special outcome before anyone takes a turn. | Show all four results for each skill. Ask the GM to confirm a rout and its effect on the current objective. A routed enemy does not automatically complete an unrelated rescue or retrieval. |
| **G2 · Passing an approach modifier** · p. 5 | Best and worst approaches pass the modifier inside Squad. If another soldier rolls next on a sheet or the board, apply it manually and mark it [used outside Squad](squad-actions.mjs#L278). Otherwise the next field roll can benefit or suffer again. | Show the pending modifier on eligible skill rolls across screens. Consume it on approval and restore it on Undo. Cancelled or rejected rolls must leave it available. |
| **G3 · Wounded just before combat** · p. 9 | Take a Wounded result from a fall and start combat immediately. [Starting the fight](skirmish.ts#L129) treats that wound as already seen. If the lost action is still due, have the soldier sit out their first turn. | Record or ask whether the next action was lost in the field. Never charge an old wound again merely because a new encounter starts. |
| **G4 · Handover and advancement** · pp. 6, 21–27 | [Shared awards](squad-actions.mjs#L309) are assigned to soldiers. The book grants choices per player. After a handover, agree which soldier receives each player’s marks. Full enlistment still uses the existing creator and import. | Show player and handover history together during review. Warn if one player is about to receive the same session award twice. |
| **G5 · Supplies and money** · pp. 11–12, 28–29, 35 | [Stock, weight and coins](service.ts#L192) persist. The GM still allocates foraged food, confirms medical supplies, handles half pay and lost gear, and calculates loot sales, Haggler, gambling, debt and savings. | Link issue, consumption, replacement and sale to one visible transaction. Prioritise rations, medicines and pay before optional Tonk play. |
| **G6 · Battles, siege and tactical context** · pp. 13–20, 30–34 | Count visible enemy attacks before army attacks. The old diagnostic still permits two against one soldier when one is required. [Siege](war.ts#L431) counts engine attempts as days. Confirm elapsed days, available tools, positions, mounts and formation at the table. Same-type combatants still use GM rulings. | Warn when an additional attack would exceed the expected number. Agree how to count mixed follow-up attacks for the Company roll. Connect engine days to downtime and tool choices to available equipment. |
| **G7 · Persistent sorcery** · pp. 36–59 | The planner covers the spell catalogue. The GM still judges changing area membership, trigger intent, blends, [anchor work](weave.ts#L688), permanent reactivation and extra points from an odd unstable-field roll. | Prompt for elapsed work, eligible triggers and the two extra points at the time they matter. Retain GM judgement over narrative effects and keep true names private. |
| **G8 · Who rolls** · pp. 3, 16, 19–20 | Players roll for soldiers and for NPC outcomes under the general rule. The [shared commands](encounter.mjs#L710) currently require the GM to initiate rolls for ambush, pursuit, battles and siege. Agree who makes the decisions and review the public roll together. | Let the GM nominate the affected player to roll and retain GM approval of the shared outcome. Reuse the existing player review flow so neither party needs to roll twice. |

**Suggested feature order after the fixes.** Start with critical ambushes and carrying pending effects across screens (G1–G3). Include the player roll handoff (G8) when updating the ambush flow. Then connect player awards, field supplies and pay (G4–G5). The remaining work on large battles and persistent magic can follow actual play needs.

## Evidence and limits

| Check | Result on 0.8.0 |
| --- | --- |
| Foundry tests and [packaged core checks](verify-core.mjs) | 156 tests passed in eight files. The 14.371 harness exercised strict actor models, simulated player requests, GM review, Undo, Replay and squad play. |
| Full local test suite | 187 passed in eleven files, including the Foundry tests. Three of these checks use material available only in the local workspace. |
| [Previous comparisons](playtests/rule-checks-060.mjs) | 28 matched. The attack-limit observation is separate. |
| [New diagnostic](playtests/rule-checks-080.mjs) | 47 comparisons. All 26 controls matched. Of the 21 differences, 15 demonstrate B1–B11, three exercise T1–T2 and three demonstrate G1–G2. G3 is a separate timing observation. G4–G8 are source and workflow findings. |

**A false alarm ruled out.** A field wound interrupts Flint’s concentration. Looking at his update alone can make it appear that Stitch stays under Hold. In a separate packaged check, the [active GM’s actor update handler](encounter.mjs#L1207) removed the linked effect. To repeat it, give Flint Force and Hold, link Stitch’s active Hold to Flint’s actor UUID, keep the GM active and fail a 10-foot fall with 81. Expect Flint Wounded, his focus empty and Stitch free. Include actor update events when simulating the world.

The audit compares the playtest text, source and deterministic examples. It covers representative combinations across chapters. It does not certify every spell interaction, live network timing, permissions across multiple connected clients or the balance of any particular encounter. No live world was opened or changed.

### Repeat the checks

From the repository root with dependencies installed, run the source checks below. Each diagnostic reports what happened. In the 0.8.0 diagnostic, **DIFF** marks a difference from the stated expectation. Only a broken control or unexpected error fails the command. Compare rows by ID when checking fixes. The T and G rows describe proposed decisions and missing automation.

```sh
npm test
node foundry/playtests/rule-checks-060.mjs
node foundry/playtests/rule-checks-080.mjs
```

For the package and core checks, run `npm run test:foundry` with [Foundry 14.371 installed](../README.md#verify-changes).
