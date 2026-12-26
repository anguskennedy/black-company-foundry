# Foundry 0.12.0 against the playtest rulebook

**The Black Company RPG Playtest 3.1 · v.261109 · pp. 1–59 · Foundry VTT 14 Stable 13, build 371**

Reviewed at `497cbc5`. [Playing guide](README.md) · [Previous audit](RULEBOOK-AUDIT-080.md) · [Repeatable checks](playtests/rule-checks-0120.mjs)

> **[0.13.0 status](README.md#changes-in-0130)** · T1 and T2 are adopted. Maintaining the same Protection preserves concentration (pp. 38, 52). A major battle contribution costs one stress and keeps preparation stress spent (pp. 7, 19, 37, 59). G1–G5 are implemented. All 69 comparisons match, including 15 added for these rulings and workflows. The [earlier checks](playtests/rule-checks-080.mjs) also pass 48 of 48. The findings below describe the original 0.12.0 review.

> **[0.12.2 status](README.md#changes-in-0122)** · All 54 comparisons now match. B8–B10 are fixed, including the six remaining cases. Siege evasion uses the dodge restriction on p. 9. The five workflows and two rulings below remain open. The battle support change leaves the stress procedure in T2 unchanged.

> **[0.12.1 status](README.md#changes-in-0121)** · B1–B7 are fixed. All 11 previously differing comparisons for those seven issues now match. The diagnostic exercises the explicit recovery choice when offered. Of 54 comparisons, 48 match and six still show B8–B10. The five workflows and two rulings remain open, including who operates spell dice on separate clients. The original review below describes 0.12.0.

**Fix the lost actions and permanent changes before using more fights to judge balance.** Blast can cost a soldier two actions. A conscious casualty can lose a prepared spell. A dead sorcerer can pay permanent Power. These outcomes can change a fight or a character even if the dice are correct.

I found **10 issues affecting results**, **5 incomplete workflows** and **2 rules questions**. The 10 issues group 17 differences in 54 new comparisons. The other 37 matched. B9 depends on treating evasion of siege impact as dodging. The patch numbers below are proposals. No rules or world records changed during this review.

## Suggested 0.12.1 · Actions, spell targets and costs

### B1 · Blast can take two actions · pp. 9, 23, 45

Hit an unarmoured Stitch for Stunned before she acts. [Spell damage](skirmish.ts#L1038) spends the current action. [Next round](skirmish.ts#L1486) she is still Stunned and [owes another skip](skirmish.ts#L183). Hit her after she acts instead and she loses exactly one action.

**Pass when** both orders cost exactly one action and Stunned ends when that action is lost. Preserve the Resilient opportunity for eligible soldiers. At the table, record which action paid for the stun and disregard a duplicate skip.

### B2 · Dying can erase prepared spells while conscious · pp. 9–10, 37–38

Prepare Blast. A 30-foot fall on 84 leaves the soldier Dying, conscious and with zero preparations. A 20-foot fall on the same roll leaves them Maimed with Blast intact. A head injury on 89 correctly removes it on loss of consciousness. The [hazard](field.ts#L209) passes damage severity into [interruption](sorcery.ts#L305) as if Dying always meant unconscious. The GM chooses between incapacitation and unconsciousness.

**Pass when** damage breaks concentration, a conscious incapacitated soldier keeps the preparation but cannot cast, and sleep or unconsciousness removes it without refunding stress. Check the same distinction in [sheet damage](main.mjs#L305), [spells](skirmish.ts#L1038), [attacks](skirmish.ts#L1196), [care](campaign.ts#L271) and [siege impact](war.ts#L786). Keep a note of prepared spells before resolving a severe hit until fixed.

### B3 · Fire Talent can let a held target escape or stop the cast · pp. 9, 48–49

Have a second sorcerer maintain Hold while the first ignites a fire. [Ignite](weave.ts#L1191) requests Agility from every affected soldier. A held target rolls 01 and escapes despite being unable to move or defend. An unconscious or Dying target instead causes the whole cast to fail during the attempted test. A free target correctly tests once.

**Pass when** eligibility is checked per target before drawing dice. Keep the valid results in a mixed group. Where a target cannot defend, let the GM resolve any consequence the book leaves open. No automatic critical failure is specified.

### B4 · Fire Talent skips NPC Luck · pp. 3, 15, 48

Ignite the same minor fire on a free, ordinary enemy. [The damage branch](weave.ts#L1191) tests soldiers only. The enemy goes straight to Wounded with no roll. That also removes any chance of a critical result.

**Pass when** the most affected soldier's player tests Luck for an eligible NPC. Success favours an ally and hurts an enemy. Check both allegiances and both critical outcomes against the fire table. Compare [siege NPC resolution](war.ts#L702). Until then, resolve the NPC response separately. G4 covers who operates the dice.

### B5 · Triggered Dispel bypasses the live target check · pp. 46–47, 55, 57

Anchor Dispel, then trigger it against someone with no matching Protection. [Resolution](weave.ts#L1200) reads a missing effect and throws a TypeError. Target the maker's own Protection and it removes it. Direct Dispel correctly refuses this. The [validation](weave.ts#L870) that defers selection at creation is also bypassed on activation.

**Pass when** the spell is checked again at activation. Reject missing, expired or self-cast effects cleanly before spending the anchor, action or stress. Test a valid spell cast by someone else and the ordinary insufficient-power outcome. Inspect Thaumaturgy too, since it shares the bypass and adds knowledge, duration and target restrictions. Only Dispel was reproduced here.

### B6 · Incapable helpers can spend permanent Power · pp. 9, 57

Split the ten-point cost of permanence 5/5 between the maker and another sorcerer. A healthy contributor works, but the same contribution succeeds at both Dying and Slain. [Helper selection](anchor-panel.tsx#L291) and [payment](weave.ts#L778) need to agree about who can participate.

**Pass when** every contributor can work at confirmation. If one became incapable between selection and payment, nobody loses Power and the original anchor remains. Check valid shares still cost ten in total. An existing enchantment can survive its maker's death. That does not grant a dead maker another action. Verify every helper manually before paying.

### B7 · An item can give Sense to the wrong person · pp. 53, 57

Flint puts a one-round Sense spell in an amulet. Stitch activates the item and pays one stress. [Item use](weave.ts#L917) charges Stitch, then [target selection](weave.ts#L1128) gives Sense to Flint. Protection used the same way correctly affects Stitch.

**Pass when** the user gets the self-centred effect and pays once, while the maker's anchor and stress are accounted for separately. Check the wearer's location, duration and expiry. Distinguish this deliberate use from a permanent trigger at round start. Until fixed, give the information to the wearer.

## Suggested 0.12.2 · Battle, siege and Luck

### B8 · Battle support can carry a defence past its expiry · pp. 14, 19, 23

Start with the reduction from either Careful Attack or Nimble. [Contribute a prepared spell](war.ts#L314) instead of attacking. The action is spent but [the old reduction](skirmish.ts#L869) still applies. In two separate trials a subsequent army halberd hit was Wounded. Without a previous defence the same hit was Maimed.

**Pass when** committing support expires each until-next-action defence just like another action. Check an extra action too. Cancelling before commitment must preserve the defence and Undo must restore it. This can be fixed independently of T2.

### B9 · Siege evasion ignores injuries that prevent dodging · pp. 9, 20

An exposed human with a current Maimed leg, gut or chest injury can still roll Agility on 13 to get clear. [Impact eligibility](war.ts#L595) checks Hold and general ability but misses the [ordinary restriction on dodging](play.ts#L282). An arm injury correctly allows the roll.

**Reading used here** — getting out of the way of an incoming siege shot counts as dodging. Page 20 describes the movement without naming a separate kind of defence. If the table treats that movement differently, reclassify these three comparisons. Otherwise, block just that escape roll for a current disabling injury, including on GM review. Leave unrelated Agility tests and healed locations alone.

### B10 · Long-range Blast ignores personal Luck modifiers · pp. 4, 19, 23, 45

Prepare Blast with sufficient range, then earn the Company victory Edge. A Lucky caster releases at 150 yards and accepts the risk. [Normal Luck](play.ts#L387) shows both sources. [Errancy](weave.ts#L1103) rolls one die and leaves the Company Edge available for a later test.

**Pass when** errancy uses the normal Luck choices. Here, accepting the risk rolls two and keeps the better result. Declining rolls once. Both consume the next-test bonus once resolved. Preserve critical miss direction. Test exactly 100 yards without an errancy roll or a spent bonus. Releasing a prepared spell needs no second control roll.

## Five workflows that still need help

These are places where the group can already adjudicate the result but the system leaves part of the procedure to them. The identifiers below belong to this audit.

| ID and pages | What still needs doing at the table | Useful change |
| --- | --- | --- |
| **G1 · Stubborn** · pp. 20, 24, 36 | An eligible soldier fails a [siege Strength test](war.ts#L645) on 84 with no retry offered. [Learning a spell](weave.ts#L621) also goes straight to another month after 84. Ask the player before settling either result. | Reuse the [ordinary retry decision](rolls.mjs#L12) on failed skill tests, including a test that already costs stress. Check the stress limit, charge the retry once and apply only the final outcome. A Luck roll is a separate case. |
| **G2 · Spells on other sheets** · pp. 38, 50 | Flint casts fixed-duration Keenness on Stitch's sword. Flint has no [effect row](magic-panel.tsx#L468) and Stitch is not the caster. [Conversion to concentration](weave.ts#L551) refuses both. The GM can handle early ending. | Let the caster find and manage their own fixed spells across recipients. Check every affected sheet on conversion. The sword crumbles once when the spell actually ends. |
| **G3 · Dampening and field hazards** · pp. 12, 38, 46, 48 | With Dampening Fire active, the [field procedure](field.ts#L195) still gives Wounded, Maimed and Dying on 84 for minor fire, major fire and burning oil. Check the source and the area before applying damage. | Ask whether the actual source is inside the matching active effect, as already considered for [Ignite](weave.ts#L1181) and [Blast](skirmish.ts#L1070). A record on the victim alone cannot establish that. Keep fire outside the area dangerous. |
| **G4 · Who rolls for spells** · pp. 3–4, 48, 57 | By inspection, [GM anchor review](encounter.mjs#L1030) draws dice locally. [Ordinary casting](encounter.mjs#L1842) also uses the caster's dice for [other soldiers' responses](weave.ts#L464). The GM may end up rolling a player's test. | Route required responses to players using the battle and siege request process. Preserve the submitted dice through GM review. Test two different owners, a GM trigger, declining a request, stale targets and Undo. |
| **G5 · Permanent triggers** · p. 57 | The [round reminder](anchor-panel.tsx#L250) and [once-per-round record](weave.ts#L907) exist. A due Blast can still resolve after the maker has already cast Sense that round. Review every due condition before anyone acts. | Give the GM a round-opening review for activation or conditions unmet. Preserve one decision per anchor per round through reload and Undo. Deliberately using an item remains a separate action with its own cost. |

## Two questions to settle before changing the rules in Foundry

### T1 · Does maintaining Protection break that same spell? · pp. 38, 52

Cast Protection, convert it to Concentration and use [Maintain](weave.ts#L583) in combat. The action removes both the focus and the protection it is supposed to strengthen. Page 38 ends concentration on any combat action. Page 52 allows an action concentrating on Protection for one more step of protection until the next action.

**Recommendation** — let the specific action maintain that same spell and give the temporary improvement. Other combat actions still break concentration. If the table reads p. 38 literally, offer that improvement only while Protection has a fixed duration. Keep this choice explicit.

### T2 · Is contributing a prepared spell the same as releasing it? · pp. 19, 37

Starting at zero stress, preparing Blast leaves one. [Committing battle support](war.ts#L329) removes the preparation and charges one more, leaving two. Ordinary release or cancellation returns the preparation stress. Page 19 specifies one stress and Power in place of the Company roll, without saying whether this counts as a release.

**Recommendation** — retain the current distinct support procedure pending a ruling. If the contribution counts as a release, return the preparation stress once and apply the support cost once, leaving one in this example. Neither reading grants an additional attack. The defence expiry in B8 is independent of this decision.

## Coverage since the previous audit

| Rulebook area | Evidence and remaining boundary |
| --- | --- |
| Tests, group play, handover and advancement · pp. 1–6 | Earlier comparisons cover roll constraints and approach modifiers. New cases matched awards to two soldiers played by one player, duplicate prevention, ordinary and critical advancement failures and the Magnitude benefit. G1 and G4 concern special tests. |
| Stress, injury, treatment and field play · pp. 7–12 | Timely first aid, infection the next day and injury controls matched. B1–B3 and G3 concern interactions with magic. Keep the [adopted Medicines and GM roll rulings](README.md#changes-in-090). |
| Combat, equipment, armies and siege · pp. 13–20 | Earlier action and equipment comparisons passed. New checks matched casualty percentages on 03, 40, 95 and 100 and impact thresholds through metal. B8–B10 and T2 concern the transition between actions and rolls. The GM still judges terrain, positioning and comparable threats. |
| Soldiers, traits, stores, NPCs and money · pp. 21–35 | The system uses the existing character import. Recruit half-pay, coin conversion, all four gambling grades, a lost Tonk drop and critical forage matched. The group plays the hand and agrees prices, wages and fictional circumstances. No extra skills or card rules are assumed. |
| Sorcery, spells, anchors, fields and Magnitude · pp. 36–59 | The main exposure is in who acts, who pays, who receives an effect and when it expires. The GM still judges changing areas, trigger conditions, combined spell effects and work intervals beyond the six printed on p. 57. No extrapolated timetable or new spell effects are proposed. |

## Verification and limits

- Type checking passed. **263 tests passed** in 12 files, including 232 Foundry tests in nine files. The installed system matched the local package byte for byte. The [core verification](verify-core.mjs) passed against the installed package using Foundry 14.371 with simulated clients.
- **77 earlier comparisons matched** across the [0.6.0 checks](playtests/rule-checks-060.mjs) and [0.8.0 checks](playtests/rule-checks-080.mjs). Those counts are separate from the test suite.
- The [new diagnostic](playtests/rule-checks-0120.mjs) uses fresh fixture soldiers, controlled rolls and the project's own rules functions. The caster has the spells needed for each comparison. Armour and shields start off. Names make the examples readable. No saved character or scenario is required.
- The new run produced **37 matches and 17 differences** across B1–B10. Ten additional observations inform G1–G3, G5 and T1–T2. G4 is a source review. Observations are excluded from the comparison count.
- These are representative checks. They do not cover every possible spell combination, every screen, or live play with separate GM and player clients. Confirm B1, B3–B7 and G4–G5 with two player accounts and a GM, including reload and Undo, before relying on multiplayer behaviour.

### Repeat from the project root

```sh
./node_modules/.bin/tsc --noEmit
npm test
node foundry/playtests/rule-checks-060.mjs
node foundry/playtests/rule-checks-080.mjs
node foundry/playtests/rule-checks-0120.mjs
```

Read the final counts. The diagnostic prints `MATCH` for agreement, `DIFF` for a result to investigate and `OBSERVE` where a workflow or interpretation needs review. It exits normally after printing the comparisons, even with differences.
