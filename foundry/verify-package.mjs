import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  archive,
  assets,
  checkFiles,
  checksums,
  checkZip,
  dependencies,
  dependencyNotice,
  files,
  local,
  noticePath,
  output,
  publishedManifest,
  source,
  staged,
} from './distribution.mjs'

const read = (dir, file) => readFile(join(dir, file))
const assertCopy = async (name, path) =>
  assert((await read(local, name)).equals(await readFile(path)), 'Mismatched copy of ' + path)

export async function verifyPackage(dir = staged) {
  await checkFiles(local, files)
  await checkFiles(dir, ['system.json', archive, 'SHA256SUMS'])
  const manual = await read(local, 'system.json')
  const manifest = await read(dir, 'system.json')
  assert.deepEqual(JSON.parse(manual), source)
  assert.deepEqual(JSON.parse(manifest), publishedManifest)
  const artwork = JSON.parse(manifest).media
  assert.deepEqual(artwork.filter((m) => m.type === 'setup'), source.media)
  for (const [type, path] of [
    ['cover', 'foundry/static/company-cover.webp'],
    ['icon', 'public/art/mark.svg'],
  ]) {
    const entries = artwork.filter((m) => m.type === type)
    assert.equal(entries.length, 1, 'Expected a single Bazaar ' + type)
    assert.equal(
      entries[0].url,
      'https://raw.githubusercontent.com/anguskennedy/black-company-foundry/v' +
        source.version + '/' + path,
    )
    await assertCopy(path.split('/').at(-1), path)
  }
  for (const key of ['url', 'bugs', 'manifest', 'download']) assert(!Object.hasOwn(source, key))
  assert.deepEqual(source.compatibility, { minimum: '14.371', verified: '14.371', maximum: '14' })
  const refs = [
    ...source.esmodules,
    ...source.styles,
    ...source.languages.map((lang) => lang.path),
    ...source.media.map((entry) => entry.url.replace('systems/' + source.id + '/', '')),
    source.license,
    source.readme,
    source.changelog,
  ]
  for (const file of refs) assert(files.includes(file), 'Missing manifest resource: ' + file)
  const wizard = (await read(local, 'generator.mjs')).toString()
  assert.doesNotMatch(wizard, /black-company\.backup|privateIdentity|Private-only reminder|\/Users\//)
  const styles = (await read(local, 'generator.css')).toString()
  for (const [, path] of styles.matchAll(/url\((?!data:)([^)]+)\)/g)) {
    assert(path.startsWith('./') && files.includes(path.slice(2)), 'Missing wizard asset: ' + path)
  }
  for (const [folder, names] of Object.entries(assets)) {
    for (const name of names) await assertCopy(name, join(folder, name))
  }
  assert((await read(local, source.changelog)).toString().includes('## ' + source.version + '\n'))
  await assertCopy(source.license, 'LICENSE')
  await assertCopy('NOTICE.md', 'NOTICE.md')
  const index = (await read(local, 'THIRD-PARTY.md')).toString()
  for (const name of dependencies) {
    const { notice, row } = await dependencyNotice(name)
    assert(index.includes(row), 'Missing dependency credit: ' + name)
    assert(notice.equals(await read(local, noticePath(name))), 'Altered upstream notice: ' + name)
  }
  await checkZip(join(output, 'black-company.zip'), local, 'black-company/', manual)
  await checkZip(join(dir, archive), local, '', manifest)
  assert.equal((await read(dir, 'SHA256SUMS')).toString(), await checksums(dir))
  console.log(
    'Verified both ZIP layouts, manifests, dependency notices and checksums for',
    source.version,
  )
}

if (import.meta.main) await verifyPackage()
