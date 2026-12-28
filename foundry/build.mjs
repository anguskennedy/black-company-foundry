import tailwindcss from '@tailwindcss/vite'
import { build, runnerImport } from 'vite'
import { readFile, writeFile, copyFile, mkdir, mkdtemp, rename, rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
import {
  assets,
  checkFiles,
  checkZip,
  dependencies,
  dependencyNotice,
  files,
  fonts,
  libraries,
  local as outDir,
  makeZip,
  noticePath,
  output,
} from './distribution.mjs'

const result = await build({
  configFile: false,
  publicDir: false,
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    outDir,
    emptyOutDir: true,
    target: 'es2023',
    lib: { entry: 'foundry/main.mjs', formats: ['es'], fileName: () => 'company.mjs' },
  },
})
// The wizard runs in its own document so Foundry, modules and the generator
// keep their own styles, dialogs, focus, key bindings and scrolling.
const wizard = await build({
  configFile: false,
  publicDir: 'public',
  plugins: [tailwindcss()],
  define: { 'process.env.NODE_ENV': '"production"' },
  experimental: {
    renderBuiltUrl(file, { type }) {
      if (type === 'public') {
        assert(['art/grain.svg', 'art/ink.webp'].includes(file))
        return './' + file.slice(4)
      }
    },
  },
  build: {
    outDir,
    copyPublicDir: false,
    emptyOutDir: false,
    target: 'es2023',
    lib: {
      entry: 'foundry/generator.tsx',
      formats: ['es'],
      fileName: () => 'generator.mjs',
      cssFileName: 'generator',
    },
  },
})
// A new runtime dependency needs an explicit notice before it can ship.
const bundled = new Set()
for (const { output } of [result, wizard].flat()) {
  for (const chunk of output) {
    if (chunk.type !== 'chunk') continue
    for (const id of Object.keys(chunk.modules)) {
      const pkg = id.split('/node_modules/').at(-1)
      if (pkg !== id)
        bundled.add(
          pkg
            .split('/')
            .slice(0, pkg.startsWith('@') ? 2 : 1)
            .join('/'),
        )
    }
  }
}
assert.deepEqual(bundled, new Set(libraries), 'Review bundled library notices')
for (const [dir, names] of Object.entries(assets)) {
  for (const name of names) await copyFile(join(dir, name), join(outDir, name))
}
const {
  module: { shared },
} = await runnerImport(resolve('src/enlistment.ts'), { configFile: false })
const {
  module: { example },
} = await runnerImport(resolve('tests/fixtures.ts'), { configFile: false })
for (const name of ['stitch', 'flint']) {
  const sample = shared(example(name === 'flint'))
  sample.exportedAt = '2026-12-24T00:00:00.000Z'
  await writeFile(join(outDir, name + '.json'), JSON.stringify(sample, null, 2))
}
await copyFile('LICENSE', join(outDir, 'LICENSE.txt'))
await copyFile('NOTICE.md', join(outDir, 'NOTICE.md'))
await mkdir(join(outDir, 'licences'), { recursive: true })
const index = [
  '# Bundled software and fonts',
  '',
  'Lucide also includes the Feather MIT notice in its licence file.',
  '',
  '| Package | Version | Terms |',
  '| --- | --- | --- |',
]
for (const name of dependencies) {
  const dir = join('node_modules', name)
  const { notice, row } = await dependencyNotice(name)
  await writeFile(join(outDir, noticePath(name)), notice)
  index.push(row)
  if (name.startsWith('@fontsource/') && Object.hasOwn(fonts, name.split('/')[1])) {
    const font = name.split('/')[1]
    await copyFile(
      join(dir, 'files', font + '-latin-' + fonts[font] + '-normal.woff2'),
      join(outDir, font + '.woff2'),
    )
  }
}
await writeFile(join(outDir, 'THIRD-PARTY.md'), index.join('\n') + '\n')
await checkFiles(outDir, files)
const temp = await mkdtemp(join(output, '.manual-'))
try {
  const zip = join(temp, 'black-company.zip')
  await makeZip(output, 'black-company/', zip)
  await checkZip(zip, outDir, 'black-company/', await readFile(join(outDir, 'system.json')))
  await rename(zip, join(output, 'black-company.zip'))
  console.log('Verified manual archive', join(output, 'black-company.zip'))
} finally {
  await rm(temp, { recursive: true, force: true })
}
