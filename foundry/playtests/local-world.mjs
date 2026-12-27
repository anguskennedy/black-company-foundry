// The installer and multiplayer tests use fresh data directories. Only
// the multiplayer test needs a disposable world. Both bind to loopback.
import { execFileSync, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdir, mkdtemp, readFile, writeFile, symlink, rm, access } from 'node:fs/promises'
import { createServer } from 'node:net'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import assert from 'node:assert/strict'

import { archive, source, staged } from '../distribution.mjs'
import { verifyPackage } from '../verify-package.mjs'

const json = async (path) => JSON.parse(await readFile(path, 'utf8'))

export async function rehearsal(test, { setup = false } = {}) {
  const app = resolve(
    process.env.FOUNDRY_APP || '/Applications/Foundry Virtual Tabletop.app/Contents/Resources/app',
  )
  const license = resolve(
    process.env.FOUNDRY_LICENSE ||
      join(homedir(), 'Library/Application Support/FoundryVTT/Config/license.json'),
  )
  const { release } = await json(join(app, 'package.json'))
  assert.equal(release.generation + '.' + release.build, '14.371')
  await access(license)
  await verifyPackage()
  const { version } = source
  const probe = createServer()
  probe.listen(0, '127.0.0.1')
  await once(probe, 'listening')
  const { port } = probe.address()
  await new Promise((resolve) => probe.close(resolve))
  const url = 'http://127.0.0.1:' + port
  const world = 'test-' + randomUUID().slice(0, 8)
  const root = await mkdtemp(join(tmpdir(), 'company-test-'))
  const config = join(root, 'Config')
  const worlds = join(root, 'Data', 'worlds', world)
  const systems = join(root, 'Data', 'systems')
  let child,
    log = '',
    done
  try {
    const dirs = setup ? [config, systems] : [config, systems, worlds]
    await Promise.all(dirs.map((dir) => mkdir(dir, { recursive: true })))
    await symlink(license, join(config, 'license.json'))
    await writeFile(
      join(config, 'options.json'),
      JSON.stringify({ port, hostname: 'localhost', upnp: false, telemetry: false }),
    )
    if (!setup) {
      // Exercise the actual flat distribution ZIP in a clean system folder.
      const installed = join(systems, source.id)
      execFileSync('unzip', ['-q', join(staged, archive), '-d', installed])
      assert.deepEqual(
        await json(join(installed, 'system.json')),
        await json(join(staged, 'system.json')),
      )
      await writeFile(
        join(worlds, 'world.json'),
        JSON.stringify({
          id: world,
          title: 'Local rehearsal',
          system: 'black-company',
          coreVersion: '14.371',
          systemVersion: version,
          compatibility: { minimum: '14', verified: '14.371' },
        }),
      )
    }
    // Foundry uses hostname for invitation links. Restrict the actual socket
    // independently, in this short-lived server process only.
    const guard = new URL(
      'data:text/javascript,' +
        encodeURIComponent(`
    import { Server } from 'node:net'
    const listen=Server.prototype.listen
    Server.prototype.listen=function(...args) {
      const port=typeof args[0]==='object'?args[0].port:args[0]
      if(Number(port)!==${port})throw Error('Unexpected rehearsal listener')
      const cb=args.find(x=>typeof x==='function')
      return listen.call(this,{port:${port},host:'127.0.0.1'},...(cb?[cb]:[]))
    }`),
    )
    child = spawn(
      process.execPath,
      [
        '--import',
        guard.href,
        join(app, 'main.mjs'),
        '--dataPath=' + root,
        ...(setup ? [] : ['--world=' + world]),
        '--noupnp',
        '--port=' + port,
      ],
      { stdio: ['ignore', 'pipe', 'pipe'] },
    )
    done = once(child, 'exit')
    for (const stream of [child.stdout, child.stderr])
      stream.on('data', (chunk) => {
        log = (log + chunk).slice(-3000)
      })
    for (let i = 0; !log.includes('Server started and listening'); i++) {
      if (child.exitCode !== null || i >= 450)
        throw Error(
          'Temporary Foundry server did not start. Check core version, licence and EULA acceptance.',
        )
      await delay(100)
    }
    // Allow the core to initialise its invitation links after binding.
    await delay(12000)
    await test({ url, world, version, systems })
  } finally {
    if (child && child.exitCode === null && child.signalCode === null) {
      child.kill('SIGTERM')
      const kill = setTimeout(() => child.kill('SIGKILL'), 12000)
      try {
        await done
      } finally {
        clearTimeout(kill)
      }
    }
    await rm(root, { recursive: true, force: true })
  }
}
