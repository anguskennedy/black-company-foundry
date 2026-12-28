# Portable soldier file v1

[JSON Schema](soldier.schema.json) is generated from the same strict Zod definition in [src/schema.ts](src/schema.ts) used for input and export. Run `npm run schema` after a schema change. The test suite compares the generated schema to the checked-in file. Cross-field checks in [src/validate-soldier.ts](src/validate-soldier.ts) also enforce service, skill totals, prerequisites, entitlements and equipment rules.

Use UTF-8 JSON. The top level has format `black-company.soldier`, schemaVersion `1`, rulesVersion `3.1-20261109`, purpose `share`, a UUID soldierId and ISO UTC exportedAt. The UUID persists across exports. Keep both assigns a new UUID to the incoming copy. A batch is validated before any changes. Unsupported versions or corrupt files leave the existing data intact.

| Field | Meaning for a rollable sheet |
| --- | --- |
| nickname, rank, platoon, background, veteran, highlight, assignment, complaint, motivation, service, site, age, languages | Public identity and history. Use codes for stable background, veteran, site, highlight and assignment identifiers. Highlight carries an event label, outcomes and readable story. Service and age are years. |
| appearance, scars, friends, enemies, publicNotes | Treat all values as plain text. |
| skills | Twelve keyed entries in p. 2 order. Each contains a percentage rating and a separate advancement flag. Keep luck at 50, outside the skill list. |
| feats, flaws | Preserve ordered entries and their choices. Repeated Sorcerer entries each grant five slots. Retain the original ID when translating labels. |
| items, weightLb, armour, coins | Item weight is for the line quantity in pounds. Total includes coins at 16 per pound. Medium armour uses `type=medium` with `equipped` true if worn. Leaving it in camp uses `type=none`, an empty name and `equipped=false`. The 40 lb item is omitted from the carried load. A ready shield is independent. Coin keys are cp, sp and gp. |
| weapons | Each profile references a skill key, ordinary and critical damage, range, notes, quantity and optional ammunition. Heavy weapons compare the listed skill with Strength. A thrown dagger or spear uses Agility. Two spear profiles represent one item. Ammunition references the matching inventory stack. |
| spells | Ordered by learning. Preserve ID, energy, root, casting, range, target, duration, components, effects, augmentations, preparation and ingredient depletion. Null magnitude means no exceptional Magnitude. Spell Expert is a feat choice and leaves the baseline cost intact. |
| state | Initial stress and damage, conditions, injuries, infection, treatment and dying counters are separate from permanent data. The contract is for starting soldiers. |

Two corrections preserve schema 1 compatibility. The importer recognises the earlier Abjuration sentence and the melee-only range and note pair on the two-handed spear. It updates just those values to the current descriptions before validation. A Heavy weapon keeps its base skill in the file. Use the lower of that rating and Strength when attacking. The `critical` field already contains the critical damage state.

The transport has no system IDs, macros or executable content. Both generators use [the same public record](src/enlistment.ts). **Join the Company** in [Foundry enlistment](foundry/README.md#player-enlistment) writes it directly to the player's existing recruit and initialises their live sheet. The world receives no draft, private identity, personal rolls or private notes.

For a standalone export, use **Actors → Import soldier** in the [Black Company Foundry system](foundry/README.md). Its importer validates the public file and creates a linked soldier Actor with a separate live play record. The generic Foundry document importer expects a different format. Matching soldier IDs reopen the existing Actor without overwriting any data.

Private files have format `black-company.backup` and purpose `private`. They include the draft ID, current step, completion flag, chronological decisions and overrides, private name and naming choices, and private notes. Restore these only through Soldiers in the standalone app. Older private name labels are accepted and displayed as Male or Female. Skill and spell choices retain separate log slots even though each group appears on a single screen. In the private decision log, an optional `autoRoot: true` marks a root linked to its branches by **Learn both** or by the link toggle. That marker follows the root when slots move. Toggling the link appends a new choice in the same slot with the marker when linked and without it when independent. Unmarked roots, including those in older saves, count as independent selections. Shared sheets omit this history. The shared file is projected from public data and works without the log.

## Local squad membership

A local squad entry stores its soldier ID and active or reserve status. The app derives its public details through the same validation and privacy checks used for sharing. Only while an edit is incomplete or unsafe to share does the squad keep the last valid public sheet. The next valid edit restores the link. On load, older squad entries with matching private IDs follow the local record.

Shared JSON from another player stands alone until replaced or linked to a private record with the same ID. Replacing a linked entry with a shared file uses that file until the next local edit or private backup restore. **Keep both** assigns the incoming record a different ID. Nicknames never determine membership. These local storage changes leave the portable formats unchanged.

The JSON examples and PDF samples use fictional characters and are recreated by `npm test`. Example soldier IDs are stable, so repeated rehearsals exercise duplicate detection.
