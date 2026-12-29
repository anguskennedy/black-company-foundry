import { useRef, useState, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowRight, LockKeyhole, Feather } from 'lucide-react'
import { Wizard } from '../src/ui'
import { createDraft, derive, type Draft } from '../src/rules/engine'
import { shared, validateDraft } from '../src/enlistment'
import { draftSchema } from '../src/draft-schema'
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

function Generator({
  host,
  initial,
  raw,
}: {
  host: EnlistmentHost
  initial: Draft
  raw: string | null
}) {
  const [draft, setDraft] = useState(initial)
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)
  const last = useRef(raw)
  const sheet = useSyncExternalStore(host.watchConnection, host.sheetStatus)
  const r = derive(draft)
  if (host.joinedId)
    return (
      <main className="page privateRecord">
        <div className="kicker">For your eyes only</div>
        <h1>{r.data.nickname}</h1>
        <p>
          These details stay in this browser. Anyone using the same browser profile may have access.
        </p>
        <PrivateRecord draft={draft} />
        <button className="link" onClick={host.close}>
          Close record
        </button>
      </main>
    )

  function save(next: Draft) {
    if (busy) return
    try {
      if (localStorage.getItem(host.key) !== last.current) {
        setFailure(
          'Another window changed this recruit. Close and reopen to resume the latest draft.',
        )
        return
      }
      const text = JSON.stringify(next)
      localStorage.setItem(host.key, text)
      last.current = text
      setDraft(next)
      setFailure('')
    } catch {
      setFailure('Cannot save this decision. Check storage in this browser and try again.')
    }
  }
  async function finish() {
    if (busy) return
    setBusy(true)
    try {
      if (localStorage.getItem(host.key) !== last.current)
        throw Error('Another window changed this recruit. Reopen enlistment before joining.')
      // This is the same allow-listed, validated public record used by standalone exports.
      await host.join(JSON.stringify(shared(draft)))
    } catch (error) {
      setFailure((error as Error).message)
      setBusy(false)
    }
  }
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
          Your draft is saved. A GM needs to be online once to put your first sheet in the world.
          You can save and close now, then resume when the GM returns.
        </p>
      )}
      {sheet === 'preparing' && (
        <p role="status">Preparing your sheet. If it stays here, save and resume to try again.</p>
      )}
      <div className="actions">
        <button className="btn" disabled={busy || sheet !== 'ready'} onClick={finish}>
          <Feather /> {busy ? 'Joining…' : 'Join the Company'} <ArrowRight />
        </button>
      </div>
      <p>
        Your true name, private notes and rolls stay in this browser. Only the public sheet goes to
        Foundry.
      </p>
      <PrivateRecord draft={draft} />
    </div>
  )
  return (
    <>
      {failure && (
        <p className="saveWarning" role="alert">
          {failure}
        </p>
      )}
      <div inert={busy}>
        <Wizard
          d={draft}
          save={save}
          home={host.close}
          review={review}
          exitLabel="Save & close"
          status={
            <span className="draftStatus">
              {failure
                ? 'Check draft'
                : sheet === 'offline'
                  ? 'Saves here · Join when the GM is online'
                  : raw || draft.log.length
                    ? 'Saved in this browser'
                    : 'Saves in this browser'}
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
    const raw = localStorage.getItem(host.key)
    const draft = raw === null ? createDraft() : draftSchema.parse(JSON.parse(raw))
    if (host.joinedId && host.joinedId !== draft.id) throw Error('Wrong soldier')
    validateDraft(draft)
    root.render(<Generator host={host} initial={draft} raw={raw} />)
  } catch {
    root.render(
      <main className="page privateRecord" role="alert">
        <h1>Cannot open this record</h1>
        <p>
          Use the browser where you began enlistment and check storage access. Your saved data has
          been left untouched.
        </p>
        <button className="link" onClick={host.close}>
          Close
        </button>
      </main>,
    )
  }
}
