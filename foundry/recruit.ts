// Keep the original world, player and recruit key for browser draft upgrades.
export const recruitKey = (world: string, player: string, actor: string) =>
  'black-company.enlistment.1.' + JSON.stringify([world, player, actor])

export type Recruit = {
  user: string
  previous: string
  paused: boolean
}

export function checkRecruit(
  grant: Recruit | undefined,
  player: string,
  owner: boolean,
  enlisted: boolean,
  current: string,
  actor: string,
) {
  if (enlisted) throw Error('This soldier has already joined the Company.')
  if (!grant || grant.user !== player || !owner || grant.paused)
    throw Error('Enlistment is closed. Ask the GM to open a recruit for you.')
  if (current !== grant.previous && current !== actor)
    throw Error('Your assigned soldier changed. Ask the GM to pause and reopen enlistment.')
}

export type EnlistmentHost = {
  key: string
  readProgress: () => string
  saveProgress: (expected: string, next: string) => Promise<void>
  saveLegacy?: (text: string) => Promise<void>
  beforeClose?: () => Promise<void>
  previous: string
  reserve: boolean
  handover: boolean
  sheetStatus: () => 'ready' | 'preparing' | 'offline'
  watchConnection: (refresh: () => void) => () => void
  joinedId?: string
  close: () => void
  join: (publicSoldier: string, expected: string) => Promise<void>
}
