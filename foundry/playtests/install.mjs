// Rehearse Game Systems → Install System before a release exists on GitHub.
// Only the two retrieval URLs of our temporary manifest point to the fixture.
// The bytes of the ZIP and all files inside it are the real candidate.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { chromium } from '@playwright/test'
import { archive, files, local, publishedManifest, source, staged } from '../distribution.mjs'
import { rehearsal } from './local-world.mjs'

await rehearsal(
  async ({ url, systems }) => {
    const zip = await readFile(join(staged, archive))
    const retrieved = new Set()
    const fixture = createServer((req, res) => {
      const path = req.url.split('?')[0]
      if (path === '/system.json') {
        res.setHeader('Content-Type', 'application/json')
        res.end(
          JSON.stringify({
            ...publishedManifest,
            manifest: base + path,
            download: base + '/' + archive,
          }),
        )
      } else if (path === '/' + archive) {
        res.setHeader('Content-Type', 'application/zip')
        res.setHeader('Content-Length', zip.length)
        res.end(zip)
      } else {
        res.writeHead(404).end()
        return
      }
      retrieved.add(path)
    })
    fixture.listen(0, '127.0.0.1')
    await once(fixture, 'listening')
    const base = 'http://127.0.0.1:' + fixture.address().port
    let browser
    try {
      browser = await chromium.launch({ headless: true })
      const page = await browser.newPage()
      page.setDefaultTimeout(20000)
      const exitTour = page.locator('.step-button[data-action="exit"]')
      await page.addLocatorHandler(exitTour, async () => exitTour.click())
      await page.goto(url + '/setup')
      await page.locator('[data-action="tab"][data-tab="systems"]').click()
      const tab = page.locator('section[data-tab="systems"]')
      await tab.locator('button[data-action="installPackage"]').click()
      await page.locator('input[name="manifestURL"]').fill(base + '/system.json')
      await page.locator('button[data-action="installUrl"]').click()
      await tab.getByText(source.title, { exact: true }).first().waitFor()
      assert.deepEqual(retrieved, new Set(['/system.json', '/' + archive]))
      const installed = join(systems, source.id)
      const manifest = JSON.parse(await readFile(join(installed, 'system.json'), 'utf8'))
      assert.equal(manifest.id, source.id)
      assert.equal(manifest.version, source.version)
      for (const name of files) {
        if (name === 'system.json') continue
        const data = await readFile(join(installed, name))
        assert(data.equals(await readFile(join(local, name))), 'Incorrect install: ' + name)
      }
      console.log('INSTALL PASSED · Foundry 14.371 · ' + manifest.version)
    } catch (error) {
      console.error('Files requested:', ...retrieved)
      const page = browser?.contexts()[0]?.pages()[0]
      if (page)
        console.error(
          'Setup:',
          await page
            .locator('#notifications')
            .innerText({ timeout: 500 })
            .catch(() => ''),
        )
      throw error
    } finally {
      fixture.close()
      await browser?.close()
    }
  },
  { setup: true },
)
