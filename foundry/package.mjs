// Local staging only. No credentials, network, Git tags or releases.
import { copyFile, mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import {
  archive,
  checkFiles,
  checksums,
  files,
  local,
  makeZip,
  output,
  publishedManifest,
  staged,
} from './distribution.mjs'
import { verifyPackage } from './verify-package.mjs'

const temp = await mkdtemp(join(output, '.package-'))
try {
  const root = join(temp, 'install')
  const candidate = join(temp, 'release')
  await mkdir(join(root, 'licences'), { recursive: true })
  await mkdir(candidate)
  for (const name of files) {
    if (name !== 'system.json') await copyFile(join(local, name), join(root, name))
  }
  const manifest = join(candidate, 'system.json')
  await writeFile(manifest, JSON.stringify(publishedManifest, null, 2) + '\n')
  await copyFile(manifest, join(root, 'system.json'))
  await makeZip(root, '', join(candidate, archive))
  await writeFile(join(candidate, 'SHA256SUMS'), await checksums(candidate))
  await verifyPackage(candidate)

  // Never overwrite an unrelated file or remove another version's assets.
  await mkdir(dirname(staged), { recursive: true })
  const names = ['system.json', archive, 'SHA256SUMS']
  await mkdir(staged).catch(async (err) => {
    if (err.code !== 'EEXIST') throw err
    await checkFiles(staged, names)
  })
  for (const name of names) await rename(join(candidate, name), join(staged, name))
  console.log('Staged locally in', staged)
} finally {
  await rm(temp, { recursive: true, force: true })
}
