import { useState } from 'react'
import { BookOpen, Feather, Users, User } from 'lucide-react'
import { requestTitle, type PendingRow } from './requests'

type Shortcut = { label: string; run: () => Promise<unknown> }
type Props = {
  gm: boolean
  rows: PendingRow[]
  error: (e: unknown) => void
  soldier?: Shortcut
  enlist?: Shortcut
  journal?: Shortcut
  squad: () => Promise<unknown>
  activeGM?: string
}
function guide(gm: boolean) {
  return [
    [
      gm ? 'Seat the players' : 'Find your soldier',
      gm
        ? 'New players can choose Enlist a soldier in Actors. Use Enlistment to prepare sheets in advance, pause a recruit, allow a replacement or enlist a reserve.'
        : 'Choose Enlist a soldier to start your first soldier. Resume in this world on any device with the same account. You and the GM can open your private record on the sheet. Join the Company opens your sheet. Ask the GM for replacements. After joining, open your soldier in Actors and use In play to choose a skill.',
    ],
    [
      'Start a field objective',
      gm
        ? 'Open Squad and field play → Objective. Name the goal and set the successes needed. Choose an approach if one applies. Review public attempts here.'
        : 'Open Squad and field play → Objective. Choose an on-duty soldier you control, the skill and everyone taking part. Use Public chat. The GM reviews the result.',
    ],
    [
      'Fight on the map',
      gm
        ? 'Place tokens on the active scene. Choose Combat Encounters → New encounter to set sides and a goal. Review permanent triggers first. Advance rounds on the board. Review attacks here or enable Automatically apply player attacks in system settings.'
        : 'Target one opponent on the map and click a weapon on your sheet. Check the target, range and possible reply before rolling. Read the result in chat. Use Combat Encounters → Open encounter for other actions.',
    ],
    [
      'Resolve a spell',
      gm
        ? 'Review the cast, then request any outstanding response. When the owner replies, review the same spell again. Apply the final result once. Cancel if the target or situation has changed.'
        : 'Select Spells, check the centre and everyone affected, then cast. If asked to respond, make your choice here. A dice request may follow after the GM reviews it.',
    ],
    [
      'After a pause',
      'Reconnect with the same user. Check Requests before rolling again. A changed actor, encounter or squad can expire a proposal. Check the last chat result and the sheet with the GM before repeating a roll.',
    ],
    [
      'Finish the session',
      gm
        ? 'Use Squad and field play → Session to record decisions and review player choices. Check the annals before closing the session.'
        : 'Use Squad and field play → Session for player choices. Use Session on the soldier sheet for advancement. Check Wounds and Kit before the next session.',
    ],
  ]
}
export function TableView({ gm, rows, error, soldier, enlist, journal, squad, activeGM }: Props) {
  const [help, showHelp] = useState(false)
  const [busy, setBusy] = useState(false)
  const ready = rows.filter((row) => !row.waiting)
  const waiting = rows.filter((row) => row.waiting)
  async function run(action: () => Promise<unknown>) {
    if (busy) return
    setBusy(true)
    try {
      await action()
    } catch (e) {
      error(e)
    } finally {
      setBusy(false)
    }
  }
  const list = (items: PendingRow[]) =>
    items.map((row) => (
      <li key={row.id}>
        <div>
          <strong>{requestTitle(row)}</strong> · {row.who}
          {row.detail && <small>{row.detail}</small>}
        </div>
        {row.actions.length > 0 && (
          <div className="bc-table-actions">
            {row.actions.map((a, i) => (
              <button
                type="button"
                key={a.label}
                className={i === 0 && !row.waiting ? 'bc-primary' : ''}
                disabled={busy}
                onClick={() => run(a.run)}
              >
                {a.label}
              </button>
            ))}
          </div>
        )}
      </li>
    ))
  return (
    <div className="bc-paper bc-desk">
      <div className="bc-head">
        <div className="bc-identity">
          <div className="bc-crest" aria-hidden="true" />
          <div>
            <h3>{gm ? 'Game Master' : 'Player'}</h3>
            <h2>At the table</h2>
            <small>
              {activeGM ? 'Active GM · ' + activeGM : 'No active GM · reviews will wait'}
            </small>
          </div>
        </div>
      </div>
      <div className="bc-shortcuts">
        {soldier && (
          <button type="button" onClick={() => run(soldier.run)}>
            <User />
            {soldier.label}
          </button>
        )}
        {enlist && (
          <button
            className="bc-primary"
            type="button"
            disabled={busy}
            onClick={() => run(enlist.run)}
          >
            <Feather />
            {enlist.label}
          </button>
        )}
        <button type="button" onClick={() => run(squad)}>
          <Users />
          Squad and field play
        </button>
      </div>
      <nav aria-label="Table sections">
        <button type="button" aria-pressed={!help} onClick={() => showHelp(false)}>
          Requests · {ready.length}
        </button>
        <button type="button" aria-pressed={help} onClick={() => showHelp(true)}>
          <BookOpen />
          Quick guide
        </button>
      </nav>
      <div key={String(help)} className="bc-scroll">
        {help ? (
          <div className="bc-table-guide">
            {journal && (
              <button type="button" disabled={busy} onClick={() => run(journal.run)}>
                <BookOpen />
                {journal.label}
              </button>
            )}
            {guide(gm).map(([title, text], i) => (
              <details key={title} open={i === 0 || undefined}>
                <summary>{title}</summary>
                <p>{text}</p>
              </details>
            ))}
          </div>
        ) : (
          <>
            <div aria-live="polite" className="bc-heading">
              <h3>Your next action</h3>
              <small>{ready.length} pending</small>
            </div>
            {ready.length ? (
              <ul>{list(ready)}</ul>
            ) : (
              <p>
                You're up to date.{' '}
                {waiting.length
                  ? 'Wait for the other person before rolling again.'
                  : gm
                    ? 'Open the squad to set an objective or manage the roster.'
                    : soldier
                      ? 'Open your soldier above to choose a skill.'
                      : enlist
                        ? 'Choose your recruit above to begin or resume enlistment.'
                        : 'Ask the GM to open enlistment or assign you a soldier.'}
              </p>
            )}
            {waiting.length > 0 && (
              <>
                <div className="bc-heading">
                  <h3>{gm ? 'Waiting for a player' : 'Waiting for GM review'}</h3>
                </div>
                <ul>{list(waiting)}</ul>
              </>
            )}
            <small className="bc-table-hint">
              These are the same requests as in chat.{' '}
              {gm
                ? 'Review the original dice before applying a result.'
                : 'You can answer here or in chat. Use Public for shared rolls.'}
            </small>
          </>
        )}
      </div>
    </div>
  )
}
