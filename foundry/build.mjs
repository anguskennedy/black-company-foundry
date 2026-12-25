import { build, runnerImport } from 'vite'
import { readFile, writeFile, copyFile, mkdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'

const outDir = resolve('output/foundry/black-company')
// Build with an isolated public directory. Never ship the web app's private forms.
await build({
  configFile: false,
  publicDir: 'foundry/static',
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    outDir,
    emptyOutDir: true,
    target: 'es2023',
    lib: { entry: 'foundry/main.mjs', formats: ['es'], fileName: () => 'company.mjs' },
  },
})
const {
  module: { shared },
} = await runnerImport(resolve('src/files.ts'), { configFile: false })
const {
  module: { example },
} = await runnerImport(resolve('tests/fixtures.ts'), { configFile: false })
for (const name of ['stitch', 'flint']) {
  const sample = shared(example(name === 'flint'))
  sample.exportedAt = '2026-12-24T00:00:00.000Z'
  await writeFile(join(outDir, name + '.json'), JSON.stringify(sample, null, 2))
}
for (const art of ['ink.webp', 'grain.svg', 'mark.svg']) {
  await copyFile('public/art/' + art, join(outDir, art))
}
await mkdir(join(outDir, 'licences'), { recursive: true })
for (const font of ['im-fell-english', 'ibm-plex-sans']) {
  const dir = 'node_modules/@fontsource/' + font
  const weight = font === 'ibm-plex-sans' ? 500 : 400
  await copyFile(
    join(dir, 'files', font + '-latin-' + weight + '-normal.woff2'),
    join(outDir, font + '.woff2'),
  )
  await copyFile(join(dir, 'LICENSE'), join(outDir, 'licences', font + '.txt'))
}
for (const name of ['react', 'react-dom', 'scheduler', 'zod', 'lucide-react']) {
  const dir = 'node_modules/' + name
  const licence = await readFile(join(dir, 'LICENSE')).catch(() => readFile(join(dir, 'LICENSE.txt')))
  await writeFile(join(outDir, 'licences', name + '.txt'), licence)
}
const zip = resolve('output/foundry/black-company.zip')
execFileSync('zip', ['-q', '-r', '-FS', zip, 'black-company'], { cwd: resolve(outDir, '..') })
console.log('System archive', zip)
