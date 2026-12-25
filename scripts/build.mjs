import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'

// Keep the original web build in a combined workspace. A clone only has Foundry.
const target = existsSync('index.html') ? 'build:creator' : 'build:foundry'
execFileSync(process.execPath, [process.env.npm_execpath, 'run', target], { stdio: 'inherit' })
