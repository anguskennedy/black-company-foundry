import { z } from 'zod'
import { draftSchema } from '../src/draft-schema'
import { validateDraft } from '../src/enlistment'
import { createDraft, type Draft } from '../src/rules/engine'
import type { EnlistmentHost } from './recruit'

type BrowserStore = Pick<Storage, 'getItem' | 'setItem'>
const browserSchema = draftSchema.extend({
  synced: z.string().default(''),
  sending: z.string().default(''),
})
const conflict = 'This recruit changed elsewhere. Close and reopen to see the latest decisions.'

function readDraft(text: string) {
  const draft = draftSchema.parse(JSON.parse(text))
  validateDraft(draft)
  return draft
}

// Preserve the old browser key for upgrades and for interrupted saves. Compare
// against the last acknowledged version, never a laptop's local clock.
export class DraftProgress {
  private raw: string | null
  private confirmed: string
  private sending = ''
  private current: Draft
  private writing?: Promise<void>
  private readonly storage: BrowserStore
  private readonly host: EnlistmentHost
  alternative?: Draft

  constructor(host: EnlistmentHost, storage: BrowserStore) {
    this.storage = storage
    this.host = host
    this.confirmed = host.readProgress()
    if (host.joinedId && this.confirmed) {
      this.raw = null
      this.current = readDraft(this.confirmed)
    } else {
      this.raw = storage.getItem(host.key)
      const { synced, sending, ...local } =
        this.raw === null
          ? { ...createDraft(), synced: '', sending: '' }
          : browserSchema.parse(JSON.parse(this.raw))
      validateDraft(local)
      this.current = local
      if (!host.joinedId && this.confirmed && this.confirmed !== synced) {
        const remote = readDraft(this.confirmed)
        if (
          this.raw &&
          sending !== this.confirmed &&
          JSON.stringify(local) !== synced &&
          JSON.stringify(local) !== JSON.stringify(remote)
        ) {
          // Both devices have unsent changes. Ask before replacing either.
          this.alternative = remote
        } else {
          this.cache(sending === this.confirmed ? local : remote)
        }
      } else if (!host.joinedId && synced && !this.confirmed)
        throw Error('Draft no longer in Foundry')
    }
    if (host.joinedId && host.joinedId !== this.current.id) throw Error('Wrong soldier')
  }
  get initial() {
    return this.current
  }
  get started() {
    return this.raw !== null
  }
  choose(draft: Draft) {
    if (
      !this.alternative ||
      (draft !== this.current && draft !== this.alternative) ||
      this.host.readProgress() !== this.confirmed
    )
      throw Error(conflict)
    this.cache(draft)
    this.alternative = undefined
  }
  private cache(next: Draft) {
    if (this.storage.getItem(this.host.key) !== this.raw) throw Error(conflict)
    const text = JSON.stringify({ ...next, synced: this.confirmed, sending: this.sending })
    this.storage.setItem(this.host.key, text)
    this.raw = text
    this.current = next
  }
  edit(draft: Draft) {
    if (
      this.host.joinedId ||
      this.alternative ||
      (!this.writing && this.host.readProgress() !== this.confirmed)
    )
      throw Error(conflict)
    this.cache(draft)
  }
  private async drain() {
    if (this.host.joinedId || this.alternative) throw Error(conflict)
    while (this.started) {
      if (
        this.storage.getItem(this.host.key) !== this.raw ||
        this.host.readProgress() !== this.confirmed
      )
        throw Error(conflict)
      // Normalise optional fields to the same order after a reload.
      const next = JSON.stringify(draftSchema.parse(this.current))
      if (next === this.confirmed) return
      this.sending = next
      this.cache(this.current)
      await this.host.saveProgress(this.confirmed, next)
      this.confirmed = next
      this.sending = ''
      this.cache(this.current)
    }
  }
  async flush() {
    if (!this.writing)
      this.writing = this.drain().finally(() => {
        this.writing = undefined
      })
    await this.writing
    return this.confirmed
  }
}
