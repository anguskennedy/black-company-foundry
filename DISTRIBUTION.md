# Distribution checklist for 1.1.11

The build runs locally. It does not contact GitHub, create a tag, upload files or change repository visibility. A passing test does not clear the rights below.

## Licensing and outstanding permissions

| Material | Current position | What to record |
| --- | --- | --- |
| Original implementation | [MIT](LICENSE) confirmed for original code only | Retain the copyright and permission notices and the [scope notice](NOTICE.md) with the code. |
| Game and setting | Pending | Obtain written terms for the name, branding, playtest material, text, tables, characters and examples used in this implementation, or remove uncleared material. Check the permitted channels, modification rights and required credits. |
| Art and visual assets | Pending | Record creator, source and reuse terms for the setup cover, ford map, ink texture, mark, grain and six NPC SVGs. Replace any assets without permission. |
| Third-party code and fonts | Separate upstream licences | Keep the bundled index and all upstream notices, including both Lucide and Feather terms. Recheck on dependency changes. |
| Foundry | Separate licensed host required | Review the current [package development terms](https://foundryvtt.com/article/license/). Keep the Foundry application, local activation and world data out of source and archives. |

[Arc Dream Publishing](https://shop.arcdream.com/pages/about) identifies the licensed RPG. Its [contact page](https://arcdream.com/home/social-media/) is a starting point for permissions. Ask separately about downloadable system files and public source with forks. Keep private correspondence outside the repository. Record the approved public credits and conditions here when settled.

Check `src/rules/`, `foundry/`, fixtures, generated soldiers, the compiled `company.mjs` and `generator.mjs` files and guides for game material. The package omits the PDF but includes game content. If the release location changes, update the repository URL in `foundry/distribution.mjs` and rebuild.

A GitHub download and a listing in Foundry's catalogue are separate decisions. Before any catalogue submission, review [Foundry's AI content policy](https://foundryvtt.com/article/ai-policy/) against the origin of the writing, artwork and promotional material. Record assistance accurately and review the generated code. No listing or AI declaration is part of this build.

## Rehearse locally

Use a clean checkout with Node 24.12+ or 26, npm, Info-ZIP `zip` and `unzip`. The first block needs no Foundry installation.

```sh
npm ci
npm test
npm run package:foundry
npm run verify:foundry
(cd output/foundry/release/1.1.11 && shasum -a 256 -c SHA256SUMS)
```

The version comes from [system.json](foundry/static/system.json). Update the [changelog](foundry/static/CHANGELOG.md) and version references alongside it. Each rebuild uses an explicit file list and normalised ZIP metadata. Compare the checksums of two builds made with the same tools. Verification checks both ZIP layouts, exact file bytes, the embedded and standalone manifests, dependency notices and hashes. A checksum detects changed bytes. Treat the release account and its access controls as the source of trust.

Run these separately with [Foundry 14.371 and Chromium](foundry/playtests/MULTIPLAYER.md). Each rebuilds the candidate.

```sh
npm run test:foundry
npm run test:foundry:install
npm run test:foundry:journal
npm run test:foundry:rolls
npm run test:foundry:demonstration
npm run test:foundry:enlistment
npm run test:foundry:first-soldier
npm run test:foundry:combat
npm run test:foundry:equipment
npm run test:foundry:live
```

The installer test serves the candidate ZIP on loopback and changes only the two retrieval URLs in a temporary copy of the standalone manifest. The multiplayer test starts a fresh world from the ZIP. Neither checks GitHub access. For manual testing use `output/foundry/black-company.zip`. It expands to a system folder with no public update URL.

## Publish a release

1. Review outstanding permissions, retain the rights notices and credits, and get explicit approval for the release. Confirm the manifest and package will be accessible without signing in. A private repository or draft release cannot serve as a public installer.
2. Run the checks on the exact reviewed commit. Confirm the package ID stays `black-company` and the version is `1.1.11`. Prepare the tag `v1.1.11` at that commit only after approval.
3. Attach **only these three files** from `output/foundry/release/1.1.11/` to the stable GitHub release. Use the [changelog](foundry/static/CHANGELOG.md) for the notes. Mark the approved release as latest. GitHub source archives and the manual ZIP are unsuitable for the manifest download.

   | Asset | Purpose |
   | --- | --- |
   | `system.json` | Standalone [Foundry manifest](https://foundryvtt.com/article/system-development/) for installation and updates |
   | `black-company-1.1.11.zip` | Version-pinned download with the identical manifest at its root |
   | `SHA256SUMS` | SHA-256 hashes of those two files |

4. Check the manifest, ZIP and the `cover` and `icon` media URLs from a signed-out session, following redirects. Compare both images with the matching files in the tagged commit. Confirm the downloaded manifest and ZIP against the local checksums. Test **Game Systems → Install System → Manifest URL** on a fresh 14.371 server, then check for updates. Only then share the [stable address](https://docs.github.com/en/repositories/releasing-projects-on-github/linking-to-releases) with players.

### Manifest and versioned download

```text
https://github.com/anguskennedy/black-company-foundry/releases/latest/download/system.json
https://github.com/anguskennedy/black-company-foundry/releases/download/v1.1.11/black-company-1.1.11.zip
```

For a later version keep the first address fixed and issue a new version, tag, ZIP and checksums. Never silently replace a published ZIP. If a build is faulty, stop recommending it, point latest back to a known good compatible release if available and ship a higher patch version. For existing tables, [restore the previous system and matching world backup](foundry/static/README.md#update-or-roll-back).
