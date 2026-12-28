// These are the only inputs allowed into an install. Never walk the working
// tree, the creator's public directory, or a previous archive to collect files.
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmod, lstat, readFile, readdir, utimes } from 'node:fs/promises'
import { join, relative, resolve } from 'node:path'

export const output = resolve('output/foundry')
export const local = join(output, 'black-company')
export const repository = 'https://github.com/anguskennedy/black-company-foundry'
export const source = JSON.parse(await readFile('foundry/static/system.json', 'utf8'))
assert.equal(source.id, 'black-company')
assert.match(source.version, /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/)
export const staged = join(output, 'release', source.version)
export const archive = source.id + '-' + source.version + '.zip'
// The Bazaar reads Manifest+ artwork outside Foundry, before the system's
// local "setup" image can be resolved. Pin its public URLs to this release.
const artworkBase = repository.replace('github.com/', 'raw.githubusercontent.com/') +
  '/v' + source.version + '/'
export const publishedManifest = {
  ...source,
  media: [
    { type: 'cover', url: artworkBase + 'foundry/static/company-cover.webp', caption: source.title },
    { type: 'icon', url: artworkBase + 'public/art/mark.svg', caption: source.title },
    ...source.media,
  ],
  url: repository,
  bugs: repository + '/issues',
  manifest: repository + '/releases/latest/download/system.json',
  download: repository + '/releases/download/v' + source.version + '/' + archive,
}

export const assets = {
  'foundry/static': [
    'system.json',
    'company.css',
    'en.json',
    'company-cover.webp',
    'ford.webp',
    'guard.svg',
    'heavy.svg',
    'partisan.svg',
    'regular.svg',
    'sorcerer.svg',
    'watch.svg',
    'README.md',
    'CHANGELOG.md',
  ],
  'public/art': ['ink.webp', 'grain.svg', 'mark.svg'],
}
export const libraries = [
  'lucide-react',
  'react',
  'react-dom',
  'scheduler',
  'zod',
  '@radix-ui/utils',
  '@radix-ui/react-dialog',
  '@radix-ui/react-compose-refs',
  '@radix-ui/react-context',
  '@radix-ui/react-dismissable-layer',
  '@radix-ui/react-focus-guards',
  '@radix-ui/react-focus-scope',
  '@radix-ui/react-id',
  '@radix-ui/react-portal',
  '@radix-ui/react-presence',
  '@radix-ui/react-primitive',
  '@radix-ui/react-slot',
  '@radix-ui/react-use-callback-ref',
  '@radix-ui/react-use-controllable-state',
  '@radix-ui/react-use-effect-event',
  '@radix-ui/react-use-layout-effect',
  'get-nonce',
  'react-remove-scroll',
  'react-remove-scroll-bar',
  'react-style-singleton',
  'tslib',
  'use-callback-ref',
  'use-sidecar',
]
export const fonts = { 'im-fell-english': 400, 'ibm-plex-sans': 500 }
export const dependencies = [
  ...libraries,
  'tailwindcss',
  '@fontsource/cinzel',
  '@fontsource/eb-garamond',
  ...Object.keys(fonts).map((name) => '@fontsource/' + name),
]
export const noticePath = (name) => 'licences/' + name.split('/').at(-1) + '.txt'
export const files = [
  ...Object.values(assets).flat(),
  ...dependencies.map(noticePath),
  ...Object.keys(fonts).map((name) => name + '.woff2'),
  'company.mjs',
  'generator.mjs',
  'generator.css',
  'flint.json',
  'stitch.json',
  'NOTICE.md',
  'LICENSE.txt',
  'THIRD-PARTY.md',
].sort()

export async function dependencyNotice(name) {
  // Radix's scrolling helpers use tslib 2, which can differ from the root version.
  const dir =
    name === 'tslib'
      ? join(
          createRequire(resolve('node_modules/react-remove-scroll/package.json')).resolve(
            'tslib/package.json',
          ),
          '..',
        )
      : join('node_modules', name)
  const { version, license, homepage, repository } = JSON.parse(
    await readFile(join(dir, 'package.json'), 'utf8'),
  )
  const notice = await readFile(join(dir, 'LICENSE')).catch((err) => {
    if (err.code !== 'ENOENT') throw err
    return readFile(join(dir, 'LICENSE.txt'))
  })
  const url =
    homepage ||
    (typeof repository === 'string' ? repository : repository?.url)
      ?.replace(/^git\+/, '')
      .replace(/\.git$/, '')
  assert(notice.length && version && license && url, 'Incomplete licence metadata: ' + name)
  const row = `| [${name}](${url}) | ${version} | [${license}](${noticePath(name)}) |`
  return { notice, row }
}

export async function checkFiles(dir, expected) {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true })
  const actual = []
  for (const entry of entries) {
    const path = relative(dir, join(entry.parentPath, entry.name))
    if (entry.isDirectory() && expected.some((file) => file.startsWith(path + '/'))) continue
    assert(entry.isFile(), 'Unexpected directory or link: ' + path)
    actual.push(path)
  }
  assert.deepEqual(actual.sort(), [...expected].sort(), 'Unexpected package contents in ' + dir)
}

export async function checksums(dir) {
  let text = ''
  for (const name of ['system.json', archive]) {
    const data = await readFile(join(dir, name))
    text += createHash('sha256').update(data).digest('hex') + '  ' + name + '\n'
  }
  return text
}

// Info-ZIP stores local time and file permissions. Normalise only generated
// copies, omit platform metadata and always create a new ZIP in a fresh folder.
export async function makeZip(cwd, prefix, destination) {
  const paths = files.map((file) => prefix + file)
  const time = new Date('2000-01-01T00:00:00Z')
  for (const path of paths) {
    const file = join(cwd, path)
    assert((await lstat(file)).isFile(), 'Expected a regular file: ' + path)
    await chmod(file, 0o644)
    await utimes(file, time, time)
  }
  execFileSync('zip', ['-q', '-X', '-D', destination, ...paths], {
    cwd,
    env: { ...process.env, TZ: 'UTC', ZIPOPT: '', COPYFILE_DISABLE: '1' },
  })
}

// Compare each member before a test extracts the ZIP. This also rejects stray
// paths, duplicate members, a second system folder and a stale embedded manifest.
export async function checkZip(zip, dir, prefix, manifest) {
  const unzip = (...args) =>
    execFileSync('unzip', args, {
      maxBuffer: 16 * 1024 * 1024,
      env: { ...process.env, UNZIP: '', UNZIPOPT: '', ZIPINFO: '', ZIPINFOOPT: '' },
    })
  assert.deepEqual(
    unzip('-Z1', zip).toString().trimEnd().split('\n'),
    files.map((name) => prefix + name),
  )
  unzip('-tq', zip)
  for (const name of files) {
    const expected = name === 'system.json' ? manifest : await readFile(join(dir, name))
    assert(unzip('-p', zip, prefix + name).equals(expected), 'Archive mismatch: ' + name)
  }
}
