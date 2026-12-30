# First session in Foundry

**The Black Company 1.1.12** · Playtest 3.1 · Foundry VTT 14 Stable 13, build 371

[Install on The Forge](#install-on-the-forge) · [Install locally](../README.md#install-for-development) · [Player reference](#player-reference) · [If play stalls](#if-play-stalls) · [Full reference](README.md)

Open **Actors → Table & guide**. The same button appears in the title bar of the soldier sheet, squad window and encounter board. When someone needs you, its label changes to **Table · 1 request** or the current count. The button opens **At the table**. Choose **Requests** for pending actions or **Quick guide** for help with your role.

## Install on The Forge

The GM installs the system once. It includes the generator. Players join through the game invitation and need no local installation.

### Install from a manifest and check for updates

Copy this address for installation and future update checks.

```text
https://github.com/anguskennedy/black-company-foundry/releases/latest/download/system.json
```

1. Open [The Bazaar](https://forge-vtt.com/bazaar) and choose **Install from Manifest URL**. Paste the address above. Confirm **The Black Company** and the expected version. [Forge guide to custom installation](https://forums.forge-vtt.com/t/what-is-the-bazaar/4877)
2. For later releases, open **Check for Updates** or **Update All** and check custom packages. Review the proposed version and select the system update when the table is ready. Back up your world before applying an update. [Forge custom package checks](https://forums.forge-vtt.com/t/server-update-changelog/3635?page=10)

### Optional manual installation

For a one-off install, use [My Foundry](https://forge-vtt.com/setup) → **Table Tools → Summon Import Wizard**. Turn off **Install found packages from the Bazaar**. Select the ZIP `output/foundry/black-company.zip`, click **Analyze** and confirm a single system with no worlds. Importing replaces any existing copy of that system on the account. This ZIP has no update URL. Use the manifest above for update checks. [Custom upload instructions](https://forums.forge-vtt.com/t/how-to-upload-a-modified-version-of-a-module-system/10510)

### Start the game

When nobody is playing, restart the affected server if prompted. For a new campaign, choose **Create a New Game → Blank new Game** in Game Manager or **Create World** in Foundry Setup. Select **The Black Company** and keep the game private. [World creation guide](https://forums.forge-vtt.com/t/how-to-create-a-foundry-vtt-world-on-the-forge/660)

Check the game's Foundry version. This build was tested on **14.371**. Changing the account default can affect other campaigns. [Forge version settings](https://forums.forge-vtt.com/t/foundry-vtt-version-selection/16637)

With [Automatic User Management](https://forums.forge-vtt.com/t/the-user-manager/11039) enabled, use the game invitation link. Each player can sign in separately. Enable **Create Actors** as described below before sending invitations so new arrivals can finish their first soldier immediately.

Demonstration content is off by default. To try the [sample soldiers and encounter](README.md#optional-sample), the GM can select **Game Settings → The Black Company → Enable demonstration content** and save.

## A Soldier’s Guide

When the GM first opens a new or upgraded world, the system adds **Journal → A Soldier’s Guide**. Players have read-only access. They can also open it from **Table & guide → Quick guide**. The nine pages walk through enlistment and the soldier sheet, with examples for tests, combat, damage and sorcery. The journal works with demonstration content off and contains no adventure material.

The system keeps an earlier imported guide with its existing access settings. If players cannot see it, right-click the entry and check **Configure Ownership → All Players → Observer**. The GM can edit, rename or move the journal. Removing it also removes the shortcut and the system will respect that choice on later logins.

## Before the session

1. **GM** · To let players finish while the GM is away, open **Game Settings → User Permissions**, tick **Create Actors** for **Player** and save. This grants general Actor creation rights to the role. The player interface guides first soldiers through enlistment and reserves replacements for the GM. For stricter permissions, leave it off and use **Actors → Enlistment** to issue sheets. Without that permission, the active GM also prepares a sheet automatically when a new player starts.
2. **Players** · Choose **Actors → Enlist a soldier**. Foundry saves your choices and rolls as you go. Use **Save & close** to pause, then **Resume enlistment** on any device with the same player account in this world. For a draft started before 1.1.11, resume once in the original browser. With Create Actors or a prepared sheet, you can finish without a connected GM. Review earlier choices in **Decisions**.
3. **Players** · Check your sheet, then choose **Join the Company**. Foundry assigns your new soldier, puts them on duty and opens the sheet. Use **Record → Private record** for your true name and private notes. Foundry saves these with your soldier. Only you and the GM can open this record on your sheet. For older soldiers, open the record in the original browser and choose **Save to Foundry**.
4. **Everyone** · Open **Table & guide** and select your soldier's name. Check you can use **In play**. Choose **Public** in chat for shared rolls. Agree who will run reviews. Some actions require the active GM shown in Table to be online. Keep the same accounts after a disconnect.

### Replacements and reserves

Use **Pause** to suspend enlistment. **Reopen** lets the player continue. After the first recruit, only a GM can select **Allow replacement**. Clearing an assignment or deleting a sheet does not reopen first enlistment. Players keep their current soldier while they roll another. The first soldier stays in the world with their history. Use **Enlist a reserve** as GM to make an unassigned soldier.

If you already have a blank Soldier sheet as GM, open it and select **Create a soldier**. Choose **Save & close** to pause and **Resume enlistment** on that sheet to continue. **Join the Company** fills the same sheet with the finished soldier.

If a player borrowed their soldier through a handover, complete the switch in **Actors → Squad and field play → Squad → Player handover**. Choose the player and new soldier, then **Review handover**. Confirm the assignment and any change in ownership. Use the same process to assign a reserve or a sample soldier.

## Try a field objective

No map is needed. The GM opens **Squad and field play → Objective**, names a task such as finding a crossing and sets a goal of two successes. The GM can choose an approach. A player selects **Objective**, reviews the roller, skill and participants, then chooses **Roll for GM review**.

The GM opens **Requests → Review field result**. Check the dice and the proposed outcome. On an ordinary critical success choose double achievement, half the time or a greater narrative achievement. Confirm once. Everyone should see the same progress and the result in **Annals**. Resolve the next attempt against that updated progress.

## Run an encounter

1. The GM places the soldiers and any NPCs on the active scene. Use the same linked soldier for ongoing play and separate tokens for distinct enemies. Check the grid scale and token elevations. Range includes height, so 60 feet straight up measures 20 yards. The GM still checks cover, sight and access between levels.
2. The GM chooses **Combat Encounters → New encounter**, reviews the participants and sides, sets an objective and chooses **Start encounter**. A field objective and an encounter each have their own progress. [Encounter setup and resolutions](README.md#running-an-encounter)
3. Everyone can open the board from **Combat Encounters → Open encounter**. The same button shows the current round. Use **Round** for opening checks, **Roster** to select combatants, **Action** for options and **Roll details** to review the roll and costs. These shortcuts move within the board and preserve the current selection. **Roll details** appears when there is an action to resolve.
4. The GM clears any permanent triggers before attacks. Target one enemy on the map and click a weapon on **In play**. You can also choose a visible opponent under **Target** in the pop-up. Check range, grip, attack options, possible wounds and the reply on a miss. Roll once in Public chat. The encounter board remains available for attacks and other actions.
5. The GM reviews a player's proposal in **Table** or chat. A GM’s own action usually applies immediately. To automate public player weapon attacks, the GM can enable **Configure Settings → The Black Company → Automatically apply player attacks**. An active GM must be connected. Attacks with manual Edges or Snags, inscribed true names, alternative counter weapons and other actions still go to review. Check **Last action** and advance rounds on the board. Use **Undo** for the last supported change. **Replay** restores the encounter's starting state. End Combat keeps the actor sheets and drops the encounter record.

## Player reference

| I want to… | Where to go |
| --- | --- |
| Roll a skill | **In play** → click a skill or weapon. Check the pop-up, choose a grip or modifier if applicable and press **Roll**. Check the chat result before adjusting anything. |
| Add an Edge or Snag | Agree the circumstances with the GM. Choose **Additional Edges/Snags** before rolling. Include only extras the preview has not counted. Check your stress choice. The adjustment clears after the roll. |
| Apply a hit manually | **Wounds** → enter the incoming hit and check armour. Apply it once. Skip this if the board already applied the damage. |
| Treat someone or recover | Use first aid on the board in combat. Outside combat open **Care**. Use **Trauma** for trauma checks. |
| Find a spell | **Spells → Grimoire** → search by name or a status such as Prepared, Active or Spent. Clearing the search shows all known spells. |
| Change a spell | **Target** goes to the selected spell and its options. **Augment** goes to the capacities. **Summary** jumps to the cost and casting controls. Only the action button in that section submits the spell. |
| Answer a request | **Table → Requests**. Check the soldier and choose the response or dice button. Do this once, either here or on the original chat card. |
| Issue equipment | As GM, preview and add missing templates under **Items → Equipment catalogue**. Drag an item onto an owned Soldier outside combat. Confirm quantity and unit weight. |
| Receive or spend coins | Open **Kit → Receive or spend**. Choose **Receive** or **Spend**, enter the amount and select the currency. Check the new balance before confirming. |
| Check equipment or supplies | Open **Kit → Add equipment** and choose **Catalogue** or **Other gear and loot**. Use **Stores** in the squad for transfers. Check the recipient and quantity before confirming a transfer. |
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
