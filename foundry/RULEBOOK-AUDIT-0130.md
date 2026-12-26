# Foundry 0.13.0 against the playtest rulebook

**The Black Company RPG Playtest 3.1 · v.261109 · pp. 1–59 · Foundry VTT 14 Stable 13, build 371**

Reviewed at `91b05bb`. [Playing guide](README.md) · [Previous audit](RULEBOOK-AUDIT-0120.md) · [Repeatable checks](playtests/rule-checks-0130.mjs)

> **[0.14.0 status](README.md#changes-in-0140)** · B1–B11 are fixed, T1–T2 are adopted and G1–G5 are implemented. All 74 comparisons match, including the nine former observations. This closes the agreed rules work for this audit. The findings and workarounds below describe 0.13.0.
>
> **[0.13.2 status](README.md#changes-in-0132)** · B8–B11 are fixed. All 65 comparisons now match, including the six remaining differences. This closes B1–B11. The two rulings T1–T2 and five workflows G1–G5 stay on the 0.14.0 plan. The original findings and workarounds below describe 0.13.0.
>
> **[0.13.1 status](README.md#changes-in-0131)** · B1–B7 are fixed. All 15 previously differing cases for these seven issues now match. The diagnostic reports 59 of 65 matches, with six differences across B8–B11. G1–G5 and T1–T2 remain open. The review and workarounds below describe 0.13.0.

**Fix character state and combat results first.** A living soldier can become Lost despite having Resilience left. A dead sorcerer can keep a spell running on another soldier’s weapon. The same sword can do different damage on a hit and a Riposte.

I found **11 reproducible issues**, **five workflows that still need help** and **two decisions for the table**. The proposed patches below group related changes. The 0.13.0 rulings on maintaining Protection and contributing a prepared spell to a battle stand.

| Checks | Matched | Differed |
| --- | ---: | ---: |
| Earlier rulebook comparisons | 146 | 0 |
| New comparisons for this audit | 44 | 21 |

The 21 differences group into B1–B11. One is a reporting error (B7). The others affect saved state, rolls or what the player can do. Nine additional observations inform the workflow and rules sections. These counts describe the examples tested. They do not measure the percentage of the book implemented.

## Proposed 0.13.1 · Character state, equipment and combat

Seven issues, 15 differing comparisons. B1–B5 can change a soldier or their equipment beyond the current round.

### B1 · Resilience can save too much stress or fail to prevent Lost · pp. 7, 58–59

With Magnitude I and a clear box, fail a guilt test on 84 at Appalled (3). The two stress should fill the box and take the soldier to Broken (4). Foundry fills the box and leaves the soldier at 3. Now start Broken with a full box, advance three days to clear it and fail Terror on 84. Foundry sends the soldier straight to Lost with the box still empty. That can lead to losing every advancement mark and taking a permanent consequence.

[The guilt calculation](weave.ts#L756) caps stress before [Resilience](arcana.ts#L196) sees the full gain. [Trauma](campaign.ts#L284) moves directly to Lost. **Pass when** each applicable point uses remaining Resilience before the ordinary ceiling or transition to Lost. With all boxes filled, a failed trauma test while Broken must still cause Lost. Check the boxes manually before resolving the aftermath. [Reproduce](playtests/rule-checks-0130.mjs#L107)

### B2 · Death from a feeding spirit leaves preparations and concentration intact · pp. 9, 37–38, 50, 52, 57

Prepare Blast and convert Keenness on a companion’s sword to concentration. A feeding spirit drains 5 from a remaining Power of 4. The sorcerer is Slain, yet Blast is still prepared, Keenness is still in focus and the sword survives. A lethal physical hit clears all three correctly.

[Feeding](weave.ts#L819) sets the damage state without the usual [interruption](sorcery.ts#L311). **Pass when** reaching zero in either Power or Strength ends concentration, clears preparations and crumbles the enchanted sword once. Keep surviving anchors intact. Until fixed, end focus and clear preparations manually on death. [Reproduce](playtests/rule-checks-0130.mjs#L138)

### B3 · An unconscious or dead caster can start concentrating · pp. 9, 38, 52

Cast fixed Protection. An unconscious or Slain caster can [convert it to concentration](weave.ts#L666), replacing its five-second timer with an indefinite effect. Outside combat an unconscious caster can also [maintain it](weave.ts#L707) and double the protection.

**Pass when** voluntary focus and maintenance require a capable actor. A fixed spell can still count down and the GM can still remove it. Check the caster before using these buttons. [Reproduce](playtests/rule-checks-0130.mjs#L158)

### B4 · Magic items can fire in a dead field or while Held · pp. 49, 57–58

Anchor Blast for deliberate use. Place its user in a dead field and the target outside. Both in and out of combat, the item consumes the anchor, charges the user one stress and Stuns the target. A Held user can also fire it outside combat. The board correctly blocks the Held user during combat.

[Check the user](weave.ts#L1082) before spending anything. **Pass when** a valid non-sorcerer can use the item, a prohibited use changes nothing and an independent conditional trigger still works if its maker dies. Keep the user’s position separate from the maker’s. [Reproduce](playtests/rule-checks-0130.mjs#L178)

### B5 · Keenness can stay behind when the blade moves or breaks · pp. 28, 38, 50

Enchant the only sword a soldier owns. Transfer it through [Stores](stores.ts#L306) to someone who already owns a sword. The former owner still has the enchantment. The recipient gets two ordinary swords and keeps both when the spell ends. In a separate check, [recasting on the same blade](weave.ts#L1456) crumbles the sole sword but leaves the new bonus on the empty stack.

**Pass when** the enchantment follows the actual weapon and [expiry](arcana.ts#L184) removes it exactly once. Where a stack is ambiguous, ask which item moves or stop the transaction safely. Until then, avoid handing off or re-enchanting a blade while Keenness is active. [Reproduce](playtests/rule-checks-0130.mjs#L204)

### B6 · Riposte drops both bonuses and penalties · pp. 14, 18, 23, 32, 50

Against an Armoured bodyguard, a sword hit on 24 inflicts Wounded. With Keenness it inflicts Maimed. A successful GM-approved [Riposte](skirmish.ts#L1266) with that enchanted sword still inflicts Wounded. In a separate exchange, an ordinary sword with Careful Attack still active inflicts Wounded on Riposte instead of Stunned.

**Pass when** Riposte uses the applicable [weapon damage modifiers](skirmish.ts#L861) while keeping its own defence roll, stress cost and once-per-round limit. Apply the missing damage step manually. [Reproduce](playtests/rule-checks-0130.mjs#L252)

### B7 · A Toughened soldier can receive an undefined damage result · pp. 9, 11, 24, 45

A Wounded, treated soldier with Toughened takes a Stunned Blast. The damage stays Wounded and Treated clears correctly. The [result line](skirmish.ts#L1060) prints `undefined` because no new damage level was written.

**Pass when** chat identifies the Stunned hit and the unchanged Wounded state. The separate question of action loss is T1 below. [Reproduce](playtests/rule-checks-0130.mjs#L305)

## Proposed 0.13.2 · Changing and ending spells

Four issues, six differing comparisons. These need the casting identity and the actual points spent on each effect.

### B8 · Dispel only clears one recipient of a fixed area spell · pp. 38, 46–47, 49–50

Cast one Illusion over two recipients. Both effects have the same casting identity. A different sorcerer successfully Dispels that casting via the first recipient. The second still has the Illusion. The same happens with Light Talent. Concentrated Dampening clears both recipients correctly.

[Dispel](weave.ts#L1382) removes a [local effect](weave.ts#L331). **Pass when** a successful Dispel clears every recipient of the selected casting, leaves other castings alone and Undo restores the entire affected group. Have the GM check the other recipients after a successful Dispel. [Reproduce](playtests/rule-checks-0130.mjs#L323)

### B9 · Thaumaturgy buys extra Keenness damage at half price · pp. 39–40, 50, 55

Cast ordinary Keenness on unarmed attacks. A second sorcerer who knows the spell adds one augmentation through Thaumaturgy. Damage rises from +1 to +2. The [spell planner](sorcery.ts#L225) correctly prices that increase at two points.

[The alteration](weave.ts#L1393) treats each point as a damage step. **Pass when** the GM or caster specifies the legal capacity being changed and its full cost is respected. A single point cannot buy the extra damage step. Check the resulting capacity manually on older spells with incomplete records. [Reproduce](playtests/rule-checks-0130.mjs#L338)

### B10 · Partial Resistance leaves the full Flash effect · pp. 50, 53

Spend both augmentations on Light Talent’s Flash. With no reduction the victim is blind for one round. With two points of Resistance the spell has no effect. With one point removed the system records one remaining point but still blinds the victim. A one-point Flash should daze them and cost the next action.

**Pass when** [Flash](weave.ts#L1419) uses the remaining points for each recipient. Check the three cases together on a single cast. Until fixed, replace the one-round blindness with the lost action in the middle case. These examples spend every point on Flash, so no choice between capacities is involved. [Reproduce](playtests/rule-checks-0130.mjs#L361)

### B11 · Necromancy permits unlimited secret answers · pp. 50–51

After a baseline foretelling, [Secret answer](magic-panel.tsx#L714) still works, concentration continues and the ritual stress stays spent. Buying one additional question permits a third answer as well. The [secret roll](weave.ts#L783) returns a result and the [chat handler](spell-flow.mjs#L306) exits without saving progress.

**Pass when** the GM can confirm an answer privately, distinguish silence from an answer, use only the questions purchased and end the ritual after the last answer. Apply ordinary stress relief only if owed. Keep truth, dice and the question private. For now, tally answered questions and use **End spell**. [Reproduce](playtests/rule-checks-0130.mjs#L378)

## Five workflows that still need help

These are choices or checks that the table can currently handle manually. The observations are separate from the 21 differences.

| ID | What the table has to do today | Suggested change |
| --- | --- | --- |
| G1 · Training prerequisites · pp. 6, 9, 23, 25, 36 | The [GM milestone menu](service.ts#L137) can award Sorcerer to a Farmer. [Grimoire-only study](weave.ts#L747) succeeds on 24 with Illiterate or a current Maimed head injury. | Show the printed background restriction and check whether the student can read. Retain eligible teaching methods and the GM’s role in approving Initiate or an explicit exception. |
| G2 · Response to a Snag · pp. 4, 7, 48 | An uninjured, Overencumbered target on zero stress can normally spend one stress to cancel the Agility Snag. [Ignite](weave.ts#L527) takes the worse of 24 and 84 without offering the choice. | Ask the responding owner before rolling, when eligible. Record the choice for GM review. Keep mandatory costs, stress limits and overwhelming Snags intact. |
| G3 · Continued Fire Talent · pp. 38, 48 | The first Ignite requests Agility. After buying concentration, [Maintain](weave.ts#L707) spends the next action but gives no way to direct fire or request a fresh response. | Offer the listed fire actions on that turn. Let the GM confirm the source and affected area. Only resolve harm if chosen. Do not repeat the original casting costs. |
| G4 · Standalone attacks during round opening · pp. 14, 57 | The [board](skirmish.ts#L1108) refuses a sword attack with a permanent trigger due. The [standalone sheet](main.mjs#L332) can still resolve the weapon test and propose a Melee mark on 84. A public sheet roll can [save changes](main.mjs#L465) independently of the board. | Send combat weapon actions through the encounter or hold them until opening review ends. Keep required responses and GM corrections available. This was traced in source and the two roll paths, without a live client. |
| G5 · Area exemptions · pp. 38–39 | The [combat area](weave.ts#L255) includes both soldiers one yard apart. The planner allows [GM effect points](sorcery.ts#L277) but cannot link an agreed exemption to a particular person or object before applying the spell. | Let the GM confirm the exemption and its augmentation allocation in the preview. Preserve the selection through review and Undo. Do not assume a cost per person or silently exempt allies. |

## Two questions for the table

### T1 · Does a non-escalating Stunned hit still cost a Toughened soldier an action? · pp. 9, 11, 24

The feat limits the damage state. Page 11 recognises hits that leave the state unchanged. A ready Wounded soldier currently spends the action on a Stunned Blast even though the state stays Wounded. **Recommendation** — keep one lost action for a hit that gets through, clear Treated and report the unchanged state. A completely stopped hit should do none of these. Confirm whether Resilient should be offered when the soldier never enters Stunned before extending that option.

### T2 · What does a critical success buy on a field objective? · pp. 3, 5, 13–14, 20

On a four-success field objective, both 01 and 24 currently [advance the track by one](field.ts#L360). Page 3 allows twice the achievement or half the time. The [breach procedure](war.ts#L806) already offers both. **Recommendation** — give the GM the same choice on an ordinary field objective. If the benefit is extra information or saved time, keep one success and describe it. Preserve explicit combat, hazard, Dying and other special results. Never add a second progress bonus automatically.

## Coverage and limits

| Pages | Cross-checks and boundaries |
| --- | --- |
| 1–6 | Roll choices, advancement cap, objective progress and earlier group, approach and player award comparisons. T2 concerns ordinary field progress. |
| 7–12 | Trauma, Resilience, treatment, late infection, recovery, injury retirement, falls, fire and earlier hazard checks. The GM chooses danger, timing and fictional consequences. |
| 13–20 | Careful Attack, Riposte, round opening, battle support, casualties and siege progress. The earlier checks cover ambush, combat options and impact thresholds. |
| 21–35 | Imported soldier data, feat eligibility, spell study, weapon transfers, NPC armour and Tonk payouts. The existing creator handles enlistment. Prices, formation, playing the hand and assigning fictional consequences stay at the table. |
| 36–59 | Focus, death, anchored items, area membership, spell alteration, Resistance, supernatural stress and secret answers. The GM still judges intent, terrain, changing areas, blends and spells gone awry. |

The printed references to Influence, Stamina, Gambling and Survival do not introduce those skills on p. 2. Retain the existing GM rulings. No new skills, encounter balance adjustments or scenario content are proposed.

**Verification.** The local 0.13.0 package matched the installed system directory. Type checking passed. All **314 automated tests in 12 files** passed. The [Foundry 14.371 check](verify-core.mjs) passed with installed core data classes and simulated clients. Repeated runs of the new offline diagnostic produced identical results. The controlled cases use fresh imported fixtures with the required spells, no worn armour or shields and fixed dice. The new script exits with status 1 while comparisons differ. The normal test suite is unchanged.

This is a targeted audit. It does not exercise every spell combination or live multiplayer handoff. Before closing the findings, retest B2, B4–B5, B8, B10–B11 and G2–G4 with a GM and two player clients. Include reload, rejection of stale requests, Undo where supported and a check that secret results stay private. No world, installed package, game mechanic or version was changed.

### Repeat from the project root

```sh
./node_modules/.bin/tsc --noEmit
npm test
node foundry/verify-core.mjs
node foundry/playtests/rule-checks-060.mjs
node foundry/playtests/rule-checks-080.mjs
node foundry/playtests/rule-checks-0120.mjs
node foundry/playtests/rule-checks-0130.mjs
```

The core check requires a built package and a local Foundry 14.371 installation. The comparisons run directly against the source.
