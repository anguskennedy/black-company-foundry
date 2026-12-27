# The Black Company for Foundry VTT

Unofficial system for Playtest 3.1. Use a licensed Foundry VTT 14 Stable 13, build 371. The rulebook and Foundry application are separate.

## Install by hand

1. Shut down Foundry. Back up any existing system folder and affected worlds outside your active user data directory.
2. Open the ZIP. If it contains a folder called `black-company`, put that folder into `Data/systems/`. If it opens directly to `system.json`, extract its contents into a new `Data/systems/black-company/` folder. Replace the old folder as a whole.
3. Check for exactly one `Data/systems/black-company/system.json`. Restart Foundry. Check the version under **Game Systems** before opening a world.

## Start a table

Create a test world with **The Black Company**. Open **Actors → Table & guide → Quick guide**. Import a soldier or try Stitch and Flint. Give each player ownership of the appropriate actor. **Table & guide → Requests** collects rolls and decisions waiting for that account. Reconnect with the same account to finish a pending action.

## Update or roll back

A manual installation without a manifest URL needs a fresh install to join an update channel. Back up first. To roll back, stop Foundry, put back the previous system folder and restore the matching world backup if needed.

See [changes](CHANGELOG.md), [code licence](LICENSE.txt), [rights and credits](NOTICE.md) and [bundled dependencies](THIRD-PARTY.md).
