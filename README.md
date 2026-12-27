# The Black Company for Foundry VTT

**[1.0.0](foundry/README.md#changes-in-100) · private candidate** for **Foundry 14 Stable 13, build 371**. This unofficial system uses The Black Company RPG Playtest 3.1. There is no public release or install URL yet.

Use the system to manage a squad, resolve field objectives and hazards, run encounters, major battles and sieges, and track sorcery, injuries, stores, money and advancement across handovers. Stitch and Flint are optional sample soldiers. The system works with your own characters and scenes.

[First session](foundry/TABLE-GUIDE.md) · [Playing guide](foundry/README.md) · [Soldier import format](FORMAT.md) · [Rulebook audit](foundry/RULEBOOK-AUDIT-0130.md)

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
3. Restart Foundry, select **The Black Company** when creating a test world and open **Actors → Table & guide**. The [first session guide](foundry/TABLE-GUIDE.md) covers permissions, field tests, combat and reconnecting.

The local ZIP expands directly into `Data/systems/`. The [installation guide](foundry/static/README.md) includes backup and rollback instructions. The local build has no remote update URL. The manifest in `foundry/static/` is a build input.

## Stage a candidate

`npm run package:foundry` also prepares a versioned ZIP, a matching `system.json` and `SHA256SUMS` under `output/foundry/release/1.0.0/`. Run `npm run verify:foundry` to recheck the files without rebuilding. The generated files stay out of Git. Neither command publishes anything. See the [distribution checklist](DISTRIBUTION.md) before sharing any files.

## Verify changes

- `npm test` runs the portable rules and system tests in a fresh checkout.
- `npm run test:foundry` rebuilds the package and runs the Foundry tests plus an integration check against an installed copy of Foundry 14.371. Set `FOUNDRY_APP` to the application directory containing `common/server.mjs` and `package.json` if you use a different location from the default Mac install.
- `npm run test:foundry:install` uses the **Install System** screen to install the staged ZIP from a temporary local address. It has the same prerequisites as the multiplayer check.
- `npm run test:foundry:live` runs a [local multiplayer rehearsal](foundry/playtests/MULTIPLAYER.md) with one GM and two players. It requires an activated Foundry 14.371 installation and Playwright Chromium.
- `node foundry/playtests/rule-checks-0120.mjs` compares selected outcomes with the playtest rules. The [0.12.0 audit](foundry/RULEBOOK-AUDIT-0120.md) records the ten fixes, two adopted rulings and five completed workflows.
- `node foundry/playtests/rule-checks-0130.mjs` repeats the [0.13.0 audit](foundry/RULEBOOK-AUDIT-0130.md). In 1.0.0 all 74 comparisons match, including the two agreed rulings and five workflows.

The system lives in `foundry/`. Shared rules, soldier validation and schema code live in `src/`. In a fresh checkout, `npm run build` also builds Foundry. The development workspace shares its npm configuration with a separate local web character creator. The creator commands (`forms`, `dev`, `build:creator`, `preview` and `e2e`) require those local files. The creator interface, private game files, exports and Foundry software are excluded.

## Rights and credits

The project's original code is licensed under [MIT](LICENSE). Permission to distribute the [RPG material and artwork](NOTICE.md) remains pending, including content embedded in source and compiled files. Keep the repository and both packages private. The build includes an index of bundled dependencies in `THIRD-PARTY.md` and their full licences in `licences/`.
