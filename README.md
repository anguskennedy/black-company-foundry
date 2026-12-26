# The Black Company for Foundry VTT

Development source for a Foundry VTT game system based on **The Black Company RPG Playtest 3.1**. The current build is **[0.15.0](foundry/README.md#changes-in-0150)**, tested against **Foundry 14 Stable 13, build 371**.

Use the system to manage a squad, resolve field objectives and hazards, run encounters, major battles and sieges, and track sorcery, injuries, stores, money and advancement across handovers. Stitch and Flint are optional sample soldiers. The system works with your own characters and scenes.

[First session](foundry/TABLE-GUIDE.md) · [Playing guide](foundry/README.md) · [Soldier import format](FORMAT.md) · [Rulebook audit](foundry/RULEBOOK-AUDIT-0130.md)

## Build a local copy

Use Node.js 24.12+ or 26, npm and the `zip` command. From the repository root run

```sh
npm ci
npm run build:foundry
```

The build creates `output/foundry/black-company/` and `output/foundry/black-company.zip`. It needs no rulebook PDF, blank character forms or existing Foundry world.

## Install for development

1. Close Foundry. If replacing an existing installation, back it up first.
2. Copy the built `black-company` folder into the `Data/systems/` directory under your Foundry user data folder. Check that the file path ends in `Data/systems/black-company/system.json`.
3. Restart Foundry, select **The Black Company** when creating a test world and open **Actors → Table & guide**. The [first session guide](foundry/TABLE-GUIDE.md) covers permissions, field tests, combat and reconnecting.

There is no published release or installation URL yet. The manifest in `foundry/static/` is a build input. The compiled system and ZIP stay out of Git.

## Verify changes

- `npm test` runs the portable rules and system tests in a fresh checkout.
- `npm run test:foundry` rebuilds the package and runs the Foundry tests plus an integration check against an installed copy of Foundry 14.371. Set `FOUNDRY_APP` to the application directory containing `common/server.mjs` and `package.json` if you use a different location from the default Mac install.
- `npm run test:foundry:live` runs a [local multiplayer rehearsal](foundry/playtests/MULTIPLAYER.md) with one GM and two players. It requires an activated Foundry 14.371 installation and Playwright Chromium.
- `node foundry/playtests/rule-checks-0120.mjs` compares selected outcomes with the playtest rules. The [0.12.0 audit](foundry/RULEBOOK-AUDIT-0120.md) records the ten fixes, two adopted rulings and five completed workflows.
- `node foundry/playtests/rule-checks-0130.mjs` repeats the [0.13.0 audit](foundry/RULEBOOK-AUDIT-0130.md). In 0.15.0 all 74 comparisons match, including the two agreed rulings and five workflows.

The system lives in `foundry/`. Shared rules, soldier validation and schema code live in `src/`. In a fresh checkout, `npm run build` also builds Foundry. The development workspace shares its npm configuration with a separate local web character creator. The creator commands (`forms`, `dev`, `build:creator`, `preview` and `e2e`) require those local files. The creator interface, private game files, exports and Foundry software are excluded.

## Publication status

This is a private development repository. The code licence and permissions for distributing game content and artwork still need review before publication. The build includes third-party licence notices in `black-company/licences/`.
