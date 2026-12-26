# First session in Foundry

**The Black Company 0.15.0** · Playtest 3.1 · Foundry VTT 14 Stable 13, build 371

[Install the system](../README.md#install-for-development) · [Player reference](#player-reference) · [If play stalls](#if-play-stalls) · [Full reference](README.md)

Open **Actors → Table & guide**. The same button appears in the title bar of the soldier sheet, squad window and encounter board. When someone needs you, its label changes to **Table · 1 request** or the current count. The button opens **At the table**. Choose **Requests** for pending actions or **Quick guide** for help with your role.

## Before the session

1. **GM** · Create a world using The Black Company. Create a Foundry user for each player. In Actors, use **Import soldier** with an [Annals soldier export](../FORMAT.md) or add the optional samples Stitch and Flint. Importing the same soldier again opens the existing record and preserves play changes.
2. **GM** · Open **Squad and field play → Squad**. Under **Player handover**, choose the player and soldier, then **Review handover**. Confirm the assignment and check any grant of Owner access. Assigned soldiers are on duty. Use **Call up** for an unassigned soldier on duty.
3. **Players** · Sign in as separate users. Open **Table & guide** and select your soldier's name. Check that you can use **In play** and that chat is set to **Public** for shared rolls. The GM can grant Observer access for another soldier you need to see.
4. **Everyone** · Agree who will run GM reviews. The active GM appears in the Table window. Some actions require that GM to be online. Keep the same accounts after a disconnect.

## Try a field objective

No map is needed. The GM opens **Squad and field play → Objective**, names a task such as finding a crossing and sets a goal of two successes. The GM can choose an approach. A player selects **Objective**, reviews the roller, skill and participants, then chooses **Roll for GM review**.

The GM opens **Requests → Review field result**. Check the dice and the proposed outcome. On an ordinary critical success choose double achievement, half the time or a greater narrative achievement. Confirm once. Everyone should see the same progress and the result in **Annals**. Resolve the next attempt against that updated progress.

## Run an encounter

1. The GM places the soldiers and any NPCs on the active scene. Use the same linked soldier for ongoing play and separate tokens for distinct enemies. Check the scene's grid scale for range.
2. Choose **New encounter**, review the participants and sides, set an objective and choose **Start encounter**. A field objective and an encounter each have their own progress. [Encounter setup and resolutions](README.md#running-an-encounter)
3. Use **Round** for opening checks, **Roster** to select combatants, **Action** for options and **Roll details** to review the roll and costs. These shortcuts move within the board and preserve the current selection. **Roll details** appears when there is an action to resolve.
4. The GM clears any permanent triggers before attacks. A player selects a ready soldier they own and an opponent. Check range, weapon, ammunition and modifiers. A weapon on the sheet offers **Attack on encounter board** during combat.
5. The GM reviews a player's proposal in **Table** or chat. A GM's own action usually applies immediately. Check **Last action** and advance rounds on the board. Use **Undo** for the last supported change. **Replay** restores the encounter's starting state. End Combat keeps the actor sheets and drops the encounter record.

## Player reference

| I want to… | Where to go |
| --- | --- |
| Roll a skill | **In play** → choose the skill and an available roll mode. Check the chat result before adjusting anything. |
| Apply a hit manually | **Wounds** → enter the incoming hit and check armour. Apply it once. Skip this if the board already applied the damage. |
| Treat someone or recover | Use first aid on the board in combat. Outside combat open **Care**. Use **Trauma** for trauma checks. |
| Find a spell | **Spells → Grimoire** → search by name or a status such as Prepared, Active or Spent. Clearing the search shows all known spells. |
| Change a spell | **Target** goes to the selected spell and its options. **Augment** goes to the capacities. **Summary** jumps to the cost and casting controls. Only the action button in that section submits the spell. |
| Answer a request | **Table → Requests**. Check the soldier and choose the response or dice button. Do this once, either here or on the original chat card. |
| Check equipment or supplies | **Kit** on the soldier, **Stores** in the squad. Check the recipient and quantity before confirming a transfer. |
| Finish a session | Open **Session** in the squad for shared decisions and player choices. Use **Session** on a soldier for individual advancement. |

### When a spell needs another player

For example, Flint directs Fire Talent at an area containing Stitch. Flint checks the centre, affected list and any agreed exemptions. The GM reviews the cast and requests the next response. If Stitch can buy off a Snag, Stitch's owner chooses whether to take stress **before** rolling. The GM reviews the answer and requests the dice. Stitch rolls once as instructed. The GM reviews the reply and applies the final result. A decision and a dice request are separate steps.

**Decline spell request** sends a refusal to the GM. The GM reviews that reply to close the request. **Cancel spell** closes a pending exchange without applying its proposed effects. [Sorcery reference](README.md#shared-sorcery-in-060)

## If play stalls

| What you see | What to check |
| --- | --- |
| The soldier is missing or read-only | Check the assigned Foundry user and Owner access. Observer access lets you read a sheet. Handovers can change the assigned character. |
| An action is unavailable | Check the active scene, sides, who owns the soldier, **Round** for outstanding triggers, and **Roll details** for range or equipment warnings. |
| The count is zero but a roll has been sent | The count covers actions for you. Look under **Waiting for GM review** or **Waiting for a player**. Ask the other person to open Table. |
| A client reconnected | Sign in with the same account. Open **Requests** and check the original chat card. The list uses the world's chat history. Keep pending cards until the exchange finishes. |
| A review expired | A sheet, permission, token, objective or round may have changed. Check **Last action**, **Annals** and chat before resubmitting. A second proposal against old progress cannot be applied. Cancel an obsolete spell exchange before starting it again. |
| Something should stay secret | Use the GM-only tools for secret answers. Private, self and blind tests may require manual changes. Public rolls, notes and outcomes can be read by other players. |

The GM still judges the fiction, including line of sight, natural fire spread and effects on untracked objects. See the [two table rulings](README.md#two-table-rulings) for Toughened and critical field successes.
