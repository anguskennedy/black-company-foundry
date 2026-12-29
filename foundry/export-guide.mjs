import { mkdir, writeFile } from 'node:fs/promises'
import { guide } from './player-guide.mjs'

await mkdir('output/foundry', { recursive: true })
await writeFile('output/foundry/Soldiers-Guide.json', JSON.stringify(guide, null, 2) + '\n')
