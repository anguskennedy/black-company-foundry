import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowRight, LockKeyhole, Feather } from 'lucide-react'
import { Wizard } from '../src/ui'
import { derive, type Draft } from '../src/rules/engine'
import { shared } from '../src/enlistment'
import { DraftProgress } from './draft-progress'
import type { EnlistmentHost } from './recruit'
import '../src/style.css'
import './generator.css'

function PrivateRecord({ draft }: { draft: Draft }) {
  const r = derive(draft)
  return (
    <details className="choose">
      <summary>
        Private identity <LockKeyhole />
      </summary>
      <p>
        {r.given} · {r.region} · {r.style}
      </p>
      {r.privateNotes && <p className="privateEntry">{r.privateNotes}</p>}
    </details>
  )
}

function Generator({ host, progress }: { host: EnlistmentHost; progress: DraftProgress }) {
  const [draft, setDraft] = useState(progress.initial)
  const [legacy, setLegacy] = useState(!!host.saveLegacy)
  const [alternative, setAlternative] = useState(progress.alternative)
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)
  const [saving, setSaving] = useState(progress.started)
  const timer = useRef<number | undefined>(undefined)
  const finishing = useRef(false)
  function report(error: unknown) {
    setFailure(
      error instanceof Error && error.name === 'Error'
        ? error.message
        : 'Could not save to Foundry. Check your connection and try again before switching devices.',
    )
    setSaving(false)
  }
  async function sync() {
    clearTimeout(timer.current)
    setSaving(true)
    const confirmed = await progress.flush()
    setSaving(false)
    setFailure('')
    return confirmed
  }
  useEffect(() => {
    if (host.joinedId || alternative) return
    if (progress.started) void sync().catch(report)
    host.beforeClose = async () => {
      if (!finishing.current) await sync()
    }
    return () => {
      clearTimeout(timer.current)
      host.beforeClose = undefined
    }
  }, [host, progress, alternative])
  const sheet = useSyncExternalStore(host.watchConnection, host.sheetStatus)
  const r = derive(draft)
  if (alternative) {
    const choose = (selected: Draft) => {
      try {
        progress.choose(selected)
        setDraft(selected)
        setAlternative(undefined)
      } catch (error) {
        report(error)
      }
    }
    return (
      <main className="page privateRecord">
        <h1>Two drafts found</h1>
        <p>
          This browser has changes that didn’t reach Foundry. Choose which draft to keep. It will
          replace the other copy.
        </p>
        {failure && (
          <p className="warning" role="alert">
            {failure}
          </p>
        )}
        {(
          [
            ['Foundry', alternative],
            ['This browser', draft],
          ] as const
        ).map(([place, d]) => (
          <button className="link" key={place} onClick={() => choose(d)}>
            {place} · {derive(d).data.nickname || 'New recruit'} · {d.log.length} decisions ·{' '}
            {d.log.length ? new Date(d.log.at(-1)!.at).toLocaleString() : 'Just started'}
          </button>
        ))}
        <button className="link" onClick={host.close}>
          Decide later
        </button>
      </main>
    )
  }
  if (host.joinedId)
    return (
      <main className="page privateRecord">
        <div className="kicker">Private record</div>
        <h1>{r.data.nickname}</h1>
        <p>
          {legacy
            ? 'This older record is still in this browser. Save it in Foundry to open it on other devices and share it with the GM.'
            : 'Visible on this sheet to the player and GM.'}
        </p>
        <PrivateRecord draft={draft} />
        {legacy && (
          <button
            className="btn"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              try {
                await host.saveLegacy!(JSON.stringify(draft))
                setLegacy(false)
              } catch (error) {
                report(error)
              } finally {
                setBusy(false)
              }
            }}
          >
            Save to Foundry
          </button>
        )}
        {failure && (
          <p className="warning" role="alert">
            {failure}
          </p>
        )}
        <button className="link" onClick={host.close}>
          Close record
        </button>
      </main>
    )

  function save(next: Draft) {
    if (finishing.current) return
    try {
      progress.edit(next)
      setDraft(next)
      setFailure('')
      setSaving(true)
      clearTimeout(timer.current)
      if (next.step === draft.step && next.log.at(-1)?.method === 'write')
        timer.current = window.setTimeout(() => void sync().catch(report), 350)
      else void sync().catch(report)
    } catch (error) {
      report(error)
    }
  }
  async function finish(join: boolean) {
    if (finishing.current) return
    finishing.current = true
    setBusy(true)
    try {
      const confirmed = await sync()
      if (join) await host.join(JSON.stringify(shared(draft)), confirmed)
      else await host.close()
    } catch (error) {
      report(error)
      setBusy(false)
      finishing.current = false
    }
  }
  const privacyNotice = (
    <p className="privacyNotice">
      <LockKeyhole size={15} /> Foundry saves your true name and private notes. Only you and the GM
      can see them on your sheet.
    </p>
  )
  const review = (
    <div className="review">
      <div className="kicker">End of enlistment</div>
      <h1>{r.data.nickname}</h1>
      <p className="lead">
        {r.data.background} · {r.data.assignment}
      </p>
      {r.warning && <p className="warning">{r.warning}</p>}
      <p className="commission">
        {host.reserve
          ? 'This soldier will join the squad in reserve.'
          : host.handover
            ? 'Your GM will finish the handover in Squad so your borrowed soldier returns to its previous owner.'
            : host.previous
              ? 'You will take over this soldier. ' +
                host.previous +
                ' will keep their own sheet and history.'
              : 'This will be your soldier in Foundry. Your sheet will open when you join.'}{' '}
        Check your choices now. Joining ends character creation.
      </p>
      {sheet === 'offline' && (
        <p className="warning">
          A GM needs to be online once to put your first sheet in the world. You can save and close
          now, then resume when the GM returns.
        </p>
      )}
      {sheet === 'preparing' && (
        <p role="status">Preparing your sheet. If it stays here, save and resume to try again.</p>
      )}
      <div className="actions">
        <button className="btn" disabled={busy || sheet !== 'ready'} onClick={() => finish(true)}>
          <Feather /> {busy ? 'Joining…' : 'Join the Company'} <ArrowRight />
        </button>
      </div>
      {privacyNotice}
      {(r.given || r.privateNotes) && <PrivateRecord draft={draft} />}
    </div>
  )
  return (
    <>
      {failure && (
        <p className="saveWarning" role="alert">
          {failure}{' '}
          <button type="button" onClick={() => void sync().catch(report)}>
            Retry save
          </button>
        </p>
      )}
      <div inert={busy}>
        <Wizard
          d={draft}
          save={save}
          home={() => finish(false)}
          privacyNotice={privacyNotice}
          review={review}
          exitLabel="Save & close"
          status={
            <span className="draftStatus" role="status">
              {failure
                ? 'Save incomplete'
                : saving
                  ? 'Saving…'
                  : progress.started
                    ? 'Saved in Foundry'
                    : 'Saves in Foundry'}
              {sheet === 'offline' && ' · Join when the GM is online'}
            </span>
          }
        />
      </div>
    </>
  )
}

// Access only the host attached to this window by the Foundry application.
// Never accept a join command or player identity from a URL or postMessage.
const host = (window.frameElement as (HTMLElement & { company?: EnlistmentHost }) | null)?.company
if (host) {
  const root = createRoot(document.getElementById('root')!)
  try {
    root.render(<Generator host={host} progress={new DraftProgress(host, localStorage)} />)
  } catch {
    root.render(
      <main className="page privateRecord" role="alert">
        <h1>Cannot open this record</h1>
        <p>Check your connection and reopen the game. Your saved data has been left untouched.</p>
        <button className="link" onClick={host.close}>
          Close
        </button>
      </main>,
    )
  }
}
