import { useState, type ReactNode } from 'react'
import { Feather, Pause, Play, Users } from 'lucide-react'

type RecruitProps = {
  name: string
  message: string
  label?: string
  run?: () => void
  samples?: ReactNode
}
export function RecruitSheet({ name, message, label, run, samples }: RecruitProps) {
  return (
    <div className="bc-paper bc-empty">
      <div className="bc-crest" aria-hidden="true" />
      <span className="bc-kicker">Company enlistment</span>
      <h2>{name}</h2>
      <p>{message}</p>
      {label && (
        <button className="bc-primary" type="button" onClick={run}>
          <Feather aria-hidden="true" /> {label}
        </button>
      )}
      {samples && <div className="bc-row">{samples}</div>}
    </div>
  )
}

type Row = {
  id: string
  name: string
  current?: string
  replacement: boolean
  state: 'open' | 'paused' | 'closed'
}
type Props = {
  rows: Row[]
  reserve: string
  run: (ids: string[], action: 'open' | 'pause' | 'reserve') => Promise<void>
}

export function RecruitmentPanel({ rows, reserve, run }: Props) {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const fresh = rows.filter((r) => r.state === 'closed' && !r.replacement)
  async function act(...args: Parameters<Props['run']>) {
    if (busy) return
    setBusy(true)
    setProblem('')
    try {
      await run(...args)
    } catch (error) {
      setProblem((error as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="bc-paper bc-desk bc-muster">
      <div className="bc-head">
        <div className="bc-identity">
          <div className="bc-crest" aria-hidden="true" />
          <div>
            <h3>The Black Company</h3>
            <h2>Enlistment</h2>
            <small>One recruit per player at a time</small>
          </div>
        </div>
      </div>
      <div className="bc-scroll">
        <p>
          New players can choose <b>Enlist a soldier</b> in Actors. You can prepare sheets ahead of
          time, pause a recruit or authorise a replacement.
        </p>
        {fresh.length > 1 && (
          <button
            className="bc-primary"
            type="button"
            disabled={busy}
            onClick={() =>
              act(
                fresh.map((r) => r.id),
                'open',
              )
            }
          >
            <Users /> Open for all new players ({fresh.length})
          </button>
        )}
        {problem && <p role="alert">{problem}</p>}
        <ul aria-label="Player enlistment">
          {rows.map((row) => (
            <li key={row.id}>
              <div>
                <strong>{row.name}</strong>
                <small>
                  {row.current || 'No soldier assigned'}
                  {row.state === 'open'
                    ? ' · Recruit open'
                    : row.state === 'paused'
                      ? ' · Paused'
                      : !row.replacement
                        ? ' · Can enlist'
                        : ''}
                </small>
              </div>
              {row.state === 'open' ? (
                <button disabled={busy} type="button" onClick={() => act([row.id], 'pause')}>
                  <Pause /> Pause
                </button>
              ) : (
                <button
                  disabled={busy}
                  className={row.replacement ? '' : 'bc-primary'}
                  type="button"
                  onClick={() => act([row.id], 'open')}
                >
                  {row.state === 'paused' ? (
                    <>
                      <Play /> Reopen
                    </>
                  ) : row.replacement ? (
                    'Allow replacement'
                  ) : (
                    'Open enlistment'
                  )}
                </button>
              )}
            </li>
          ))}
        </ul>
        {!rows.length && <p>Create a player account in Foundry to open enlistment for it.</p>}
        <small>
          Pausing keeps the draft. A replacement gets a new sheet. The previous soldier stays in the
          world with their history intact.
        </small>
        <div className="bc-heading">
          <h3>GM reserves</h3>
        </div>
        <button type="button" disabled={busy} onClick={() => act([], 'reserve')}>
          <Feather />
          {reserve}
        </button>
      </div>
    </div>
  )
}
