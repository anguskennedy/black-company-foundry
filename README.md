# The Black Company for Foundry VTT

**Version 1.1.12** ([latest published release](https://github.com/anguskennedy/black-company-foundry/releases/latest)) for **Foundry 14 Stable 13, build 371**. This unofficial system uses The Black Company RPG Playtest 3.1.

Players can create their own soldiers inside Foundry. Use the system to manage a squad, resolve field objectives and hazards, run encounters, major battles and sieges, and track sorcery, injuries, stores, money and advancement across handovers. The [optional demonstration](foundry/README.md#optional-sample) is off by default.

[First session](foundry/TABLE-GUIDE.md) · [Playing guide](foundry/README.md) · [Soldier record format](FORMAT.md) · [Rulebook audit](foundry/RULEBOOK-AUDIT-0130.md)

## Install on The Forge or Foundry

In [The Forge Bazaar](https://forge-vtt.com/bazaar), choose **Install from Manifest URL**. In Foundry Setup, choose **Game Systems → Install System**. Paste this address in either installer.

```text
https://github.com/anguskennedy/black-company-foundry/releases/latest/download/system.json
```

Select **The Black Company** when you create your world. New players choose **Actors → Enlist a soldier**. Your whole draft saves automatically. Use **Resume enlistment** on any device with the same account in the same world. True names and private notes appear only in the player and GM views of the sheet. The GM manages replacements under **Actors → Enlistment**. See the [Forge setup guide](foundry/TABLE-GUIDE.md#install-on-the-forge) for accounts and update checks.

The first GM login adds **Journal → A Soldier’s Guide** for players. Open it there or under **Table & guide → Quick guide** for step-by-step help with enrolment, the soldier sheet and play.

## Build a local copy

Use Node.js 24.12+ or 26, npm and the Info-ZIP `zip` and `unzip` commands. From the repository root run

```sh
npm ci
npm run build:foundry
```

The build creates `output/foundry/black-company/` and `output/foundry/black-company.zip`. It needs no rulebook PDF, blank character forms or existing Foundry world.

## Install for development

1. Close Foundry. If replacing an existing installation, back it up first.
2. Copy the built `black-company` folder into the `Data/systems/` directory under your Foundry user data folder. Check that the file path ends in `Data/systems/black-company/system.json`.
3. Restart Foundry, select **The Black Company** when creating a test world and add a standard Player account. To let players join without a connected GM, enable **Create Actors** for **Player** under **Game Settings → User Permissions**. Players choose **Actors → Enlist a soldier** and finish with **Join the Company**. The [first session guide](foundry/TABLE-GUIDE.md) covers permissions, field tests, combat and reconnecting.

The local ZIP expands directly into `Data/systems/`. The [installation guide](foundry/static/README.md) includes backup and rollback instructions. The local build has no remote update URL. The manifest in `foundry/static/` is a build input.

## Stage a candidate

`npm run package:foundry` also prepares a versioned ZIP, a matching `system.json` and `SHA256SUMS` under `output/foundry/release/1.1.12/`. Run `npm run verify:foundry` to recheck the files without rebuilding. The generated files stay out of Git. Neither command publishes anything. See the [distribution checklist](DISTRIBUTION.md) before sharing any files.

## Verify changes

- `npm test` runs the portable rules and system tests in a fresh checkout.
- `npm run test:foundry` rebuilds the package and runs the Foundry tests plus an integration check against an installed copy of Foundry 14.371. Set `FOUNDRY_APP` to the application directory containing `common/server.mjs` and `package.json` if you use a different location from the default Mac install.
- `npm run test:foundry:install` uses the **Install System** screen to install the staged ZIP from a temporary local address. It has the same prerequisites as the multiplayer check.
- `npm run test:foundry:rolls` checks the soldier’s roll pop-up with a GM and a regular player.
- `npm run test:foundry:journal` checks automatic setup, player access, navigation and preservation of an earlier guide. `npm run journal:foundry` exports a separate copy for reference.
- `npm run test:foundry:demonstration` checks the GM setting, player view, blank Soldier sheets and preservation of an existing sample encounter in a temporary world.
- `npm run test:foundry:first-soldier` tests starting without a connected GM, resuming, joining and requiring GM approval for a replacement after deletion.
- `npm run test:foundry:enlistment` runs in-world creation, reconnect, private records, replacements and a reserve with a GM and two players. It uses the same setup as the multiplayer check.
- `npm run test:foundry:combat` checks encounter setup, cancellation, player access, round changes and ending combat in the Foundry tracker.
- `npm run test:foundry:live` runs a [local multiplayer rehearsal](foundry/playtests/MULTIPLAYER.md) with one GM and two players. It requires an activated Foundry 14.371 installation and Playwright Chromium.
- `node foundry/playtests/rule-checks-0120.mjs` compares selected outcomes with the playtest rules. The [0.12.0 audit](foundry/RULEBOOK-AUDIT-0120.md) records the ten fixes, two adopted rulings and five completed workflows.
- `node foundry/playtests/rule-checks-0130.mjs` repeats the [0.13.0 audit](foundry/RULEBOOK-AUDIT-0130.md). In 1.0.0 all 74 comparisons match, including the two agreed rulings and five workflows.

The system lives in `foundry/`. The shared wizard, styles, rules and soldier validation live in `src/`. In a fresh checkout, `npm run build` also builds Foundry. The development workspace shares its npm configuration with a separate local web character creator. The creator commands (`forms`, `dev`, `build:creator`, `preview` and `e2e`) require those local files. The standalone ledger, PDF tools, private game files, exports and Foundry software stay local.

## Rights and credits

The project's original code is licensed under [MIT](LICENSE). Permission to distribute the [RPG material and artwork](NOTICE.md) remains pending, including content embedded in source and compiled files. The build includes an index of bundled dependencies in `THIRD-PARTY.md` and their full licences in `licences/`.
