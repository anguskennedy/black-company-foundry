# The Black Company for Foundry VTT

Unofficial system for Playtest 3.1. Use a licensed Foundry VTT 14 Stable 13, build 371. The rulebook and Foundry application are separate.

## Install from a manifest

In The Forge, open **Bazaar → Install from Manifest URL**. In Foundry Setup, open **Game Systems → Install System**. Paste this address to install the latest release and enable update checks.

```text
https://github.com/anguskennedy/black-company-foundry/releases/latest/download/system.json
```

## Install by hand

1. Shut down Foundry. Back up any existing system folder and affected worlds outside your active user data directory.
2. Open the ZIP. If it contains a folder called `black-company`, put that folder into `Data/systems/`. If it opens directly to `system.json`, extract its contents into a new `Data/systems/black-company/` folder. Replace the old folder as a whole.
3. Check for exactly one `Data/systems/black-company/system.json`. Restart Foundry. Check the version under **Game Systems** before opening a world.

## Start a table

Create a world with **The Black Company** and add a Foundry account for each player.

When the GM first connects, the system adds **Journal → A Soldier’s Guide**. Players can read it there or under **Table & guide → Quick guide**. It covers character creation and the soldier sheet. Any earlier copy keeps its contents and access settings. You can edit, rename or delete your world’s copy.

1. To let players finish while the GM is away, open **Game Settings → User Permissions**, tick **Create Actors** for **Player** and save. This grants general Actor creation rights to the role. The player interface guides first soldiers through enlistment and reserves replacements for the GM. For stricter permissions, leave it off and use **Actors → Enlistment** to issue sheets.
2. Choose **Actors → Enlist a soldier**. Foundry saves your choices and rolls as you go. Use **Save & close** to pause, then **Resume enlistment** on any device with the same player account in this world. For a draft started before 1.1.11, resume once in the original browser. With Create Actors or a prepared sheet, you can finish without a connected GM.
3. Review the soldier and choose **Join the Company**. Foundry opens the finished sheet and assigns the soldier to the player. If the player has a borrowed soldier, the GM completes the switch under **Squad → Player handover**.

Foundry saves the entire draft, including the true name and private notes. After joining, only the player and GM can open **Record → Private record** on the sheet. For an older finished soldier, open the private record in the original browser and choose **Save to Foundry**. Sheet visibility is a game convention. Foundry can send underlying data to connected clients, so keep real personal secrets out of game notes.

As GM, use **Allow replacement** to keep the previous soldier and their history, or **Enlist a reserve** to create an unassigned soldier. If you already have a blank Soldier sheet, choose **Create a soldier** there. You can resume on that sheet and **Join the Company** to complete it.

Open **Actors → Table & guide** for the quick guide and requests awaiting your account.

## Roll from a soldier sheet

Click a skill or weapon under **In play**. Check the roll and any grip, technique or stress choices. Only the GM sees **GM override**. Choose **Roll d100** or **Roll 2d100** to roll, or press **Escape** to cancel. In combat, target a single opponent on the map or choose one in the weapon pop-up. Check the range and possible reply. Roll once using Public chat.

Agree any extra circumstances with the GM. Choose **Additional Edges/Snags** for this roll only. Leave out anything already counted in the preview. Check the total and the stress choice before rolling. Chat shows the adjustment.

The GM can enable **Automatically apply player attacks** in **Configure Settings → The Black Company**. The active GM validates and applies public weapon attacks. Manual Edges or Snags, other actions, inscribed true names and alternative counter weapons still need review. Use **Undo** on the encounter board to reverse the last supported action.

## Run an encounter

Place the participants on the scene. As GM, choose **Combat Encounters → New encounter**. Check the sides and objective, then choose **Start encounter**. Players and GMs can return to the board through **Open encounter** in the same tab. **End Combat** returns the GM to **New encounter**.

## Optional demonstration

The GM can turn on **Game Settings → The Black Company → Enable demonstration content** for this world. This adds shortcuts in **Actors** for Stitch, Flint and Cinder Ford. The setting starts off. Turning it off again hides the shortcuts and keeps anything you created.

## Pay and expenses

On the **Kit** tab, choose **Receive or spend** beside the balance. Choose **Receive** or **Spend** and enter the amount and currency. Check the new balance before confirming. Only the selected currency changes. **Cancel** or **Escape** leaves the balance untouched.

## Equipment

On a soldier’s **Kit** tab, click **Add equipment** beside **Carried supplies**. Pick an item from **Catalogue** or choose **Other gear and loot** to enter a name. Check the quantity, unit weight and effect on carried weight. **Add to kit** saves it. **Cancel** or **Escape** closes the window without changing anything. To convert loose gear, select the new item in **Catalogue**, choose the loose gear under **Source** and click **Convert stack**.

Open **Items → Equipment catalogue** as GM to preview and create the missing standard equipment. These reusable templates are visible to players. Existing names and profiles are skipped. Use **Create Item** for loose gear and set its permissions before sharing it.

The illustrations come from Foundry’s built-in icon library. Existing catalogue items display the new artwork automatically if they still use their original category symbol. You can keep your own images and item names.

Drag a template from Items onto an enlisted Soldier sheet outside combat. Confirm quantity and unit weight in pounds. Enter a weight when none is supplied. The gear appears in **Kit**. Use **Stores** to move existing supplies between Soldiers.

## Update or roll back

A manual installation without a manifest URL needs a fresh install to join an update channel. Back up first. To roll back, stop Foundry, put back the previous system folder and restore the matching world backup if needed.

See [changes](CHANGELOG.md), [code licence](LICENSE.txt), [rights and credits](NOTICE.md) and [bundled dependencies](THIRD-PARTY.md).
