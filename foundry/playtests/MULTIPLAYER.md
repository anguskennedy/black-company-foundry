# Local multiplayer rehearsal

Run this from the repository root after `npm ci`. The portable suite uses `npm test`. The separate `npm run test:foundry` command checks the built system with installed core data classes and simulated clients. This rehearsal opens three separate Chromium sessions against a running Foundry 14.371 server.

## Run the checks

1. Install Foundry VTT 14 Stable 13, build 371. Complete the normal activation and licence acceptance in Foundry. Close the application before testing.
2. Use the default Mac installation, or set `FOUNDRY_APP` to the directory containing `main.mjs`, `common/server.mjs` and `package.json`. Set `FOUNDRY_LICENSE` to the local path of an existing activated `Config/license.json` if using a different user data location. Keep the licence file private.
3. If needed, install Playwright's browser with `npx playwright install chromium`.
4. Run `npm run test:foundry:install` to try the installer. A new Foundry setup fetches a manifest and the actual ZIP from a server on loopback. The check reads back the system identity, version and installed files. Look for **INSTALL PASSED**. This check uses temporary download addresses, so it works before publication.
5. Run `npm run test:foundry:enlistment`. Look for **ENLISTMENT PASSED**. Two regular players start their own first recruits from Actors and Table without general Actor creation permission. They roll a soldier and sorcerer, resume after a pause, a reload and a linked spell choice, then join directly. The check exercises double submission, ownership, assignment, private records, roster counts and opening recruits for unassigned accounts as a group. The GM also starts and resumes a blank Soldier sheet and fills the same Actor. A saved review fixture shortens the replacement, reserve and blank sheet checks.
6. Run `npm run test:foundry:demonstration`. Look for **DEMONSTRATION PASSED**. A GM enables the optional examples and creates Cinder Ford. The check covers the default, player view, blank Soldier sheets, setting persistence and access to the existing encounter after the shortcuts are hidden. The soldier file importer stays absent with either setting.
7. Run `npm run test:foundry:first-soldier`. The independent enlistment test enables Create Actors in a disposable world. Three players join at different times with no GM, resume drafts, submit twice, roll from their own sheets and reconnect. The first player resumes an older draft in a fresh browser. The player and GM can view private details from new browsers, while an observer can see the sheet without the private record. The GM returns to three soldiers. The other test keeps Create Actors off. A new player starts without a connected GM, saves a draft and resumes. When the GM returns the same draft joins the world. The GM then deletes the test soldier and checks that replacement still requires approval.
8. Run `npm run test:foundry:combat`. The GM cancels setup, starts a fight and advances the round. Check that the tracker opens the same board for both accounts and resets after **End Combat**.
9. Run `npm run test:foundry:equipment`. The GM previews the catalogue, cancels and then creates the items. The check loads all 63 illustrations and verifies the GM and player views, including earlier imports, renamed items and custom artwork. A player opens **Kit → Add equipment**, dismisses the pop-up with Escape and Cancel, checks the weight preview, adds two weapons, switches between **Catalogue** and **Other gear and loot**, checks duplicate names and converts loose gear. The player also receives and spends coins, cancels a change and checks that overspending is blocked. The GM sees the same quantities, weight and balance.
10. Run `npm run test:foundry:live`. Look for **LIVE PASSED** and the version number. A missing dependency, timeout or failed assertion exits with an error.
11. Run `npm run test:foundry:journal`. Look for **GUIDE PASSED**. A standard player opens the automatically created journal in a fresh world. The rehearsal checks navigation, the Quick guide shortcut, access changes and a previous manual import.
12. Run `npm run test:foundry:rolls`. Look for **ROLL DIALOG PASSED**. Check attack choices, skill rolls, cancellation, GM overrides and the Dying test with a standard player and GM.

Each command rebuilds the package, starts an isolated server on a free loopback port and links to the installed licence. The multiplayer rehearsal extracts the staged ZIP into a new system folder and creates a temporary world with a random name. The test checks the world identity before adding fixtures. It never joins a saved world. The server shuts down and its temporary directory is removed on completion or test failure. This local setup requires permission to create symbolic links. Never point it at a hosted game.

## What to watch for

| Check | Expected result |
| --- | --- |
| Map targets | A single visible opponent populates the weapon pop-up. Picking one of two identical enemies in the pop-up replaces the map targets. Check range again after moving the token. |
| Additional Edges/Snags | A player cancels an armour Snag with an Edge, rolls Melee with an Edge and makes a group Command test with a Snag. The GM sees the adjustments in chat. Each new roll starts at None. |
| Automatic attacks | Enable automatic application. The GM still reviews a player attack with a manual Edge. Check a subsequent automatic melee miss, a ranged hit and Undo on both clients. |
| Round opening | A standalone attack is blocked while a permanent trigger awaits review. Once resolved, the weapon pop-up and board use the same encounter action. |
| Navigation | Board shortcuts move focus. Flint can find Fire Talent by name, clear the search and return to the active spell. |
| Responding to an area spell | A prepared exemption survives release. The GM reviews the source and target. Stitch can recover the request after reconnecting. Flint has no button to respond for Stitch. |
| Stress and dice | The response choice precedes the roll. The GM applies the final result once. Undo restores treatment, stress and spell state, which survive reload on all clients. |
| Refusal | Stitch declines. The GM reviews the refusal. The pending question, reply and private review close together. Extinguishing causes no new injury. |
| Concurrent field rolls | Both players send controlled critical successes against the same objective. The GM reconnects and double-clicks the first review. Applying double progress advances the objective by two. The second card remains in chat and leaves the current request list. |
| Handover | Flint's player gains temporary Owner access to a reserve. Their Table shortcut follows the assignment. Returning to Flint restores the reserve's earlier access and preserves existing ownership. |

The script uses fixture data and system actions to set up the combat and the competing attempts. It exercises actual windows, chat records, permissions and review dialogs. It deliberately controls the field-test dice. The spell response uses the normal dice roller. This local test covers one GM, two players and the stock system in Chromium. Remote latency, other browsers and third-party modules remain separate playtest conditions.

For a manual pass, use the [first session guide](../TABLE-GUIDE.md). Have one player disconnect after the GM requests a response and rejoin as the same user. Check the count from both player accounts. Confirm the result in the original chat card and verify it on the affected sheet.
