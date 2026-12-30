import * as Dialog from '@radix-ui/react-dialog'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Feather,
  Link2,
  Link2Off,
  List,
  CircleHelp,
  LockKeyhole,
  RotateCcw,
  ScrollText,
  X,
} from 'lucide-react'
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { attackProfile } from './rules/gear'
import { skillUses } from './rules/guidance'
import { castingNote, spellFamilies, spellIssue, type Spell, type SpellChoice } from './rules/spells'
import { cap, dice, nicknames, skills, feats, extraFeats, nameColumn, type Skill } from './rules/tables'
import {
  derive,
  describe,
  displayKey,
  isTraining,
  isSpell,
  toggleSpell,
  toggleRootLink,
  toggleTraining,
  optionalKeys,
  record,
  roll,
  type Draft,
  type Question,
  type Option,
  type Reading,
  type PublicData,
} from './rules/engine'
export function Ink({ kind }: { kind: string }) {
  return <span aria-hidden className={'ink ' + kind} />
}
export function Modal({
  title,
  children,
  close,
  wide = false,
}: {
  title: string
  children: ReactNode
  close: () => void
  wide?: boolean
}) {
  return (
    <Dialog.Root open onOpenChange={(v) => !v && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="shade" />
        <Dialog.Content className={'modal paper ' + (wide ? 'wide' : '')} aria-describedby={undefined}>
          <div className="row ruled">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close className="icon" aria-label="Close">
              <X />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
export function Skills({
  ratings,
  changed = [],
}: {
  ratings: Record<Skill, number>
  changed?: Skill[]
}) {
  return (
    <div className="skills">
      {skills.map((k) => (
        <div className={changed.includes(k) ? 'gain' : ''} key={k}>
          <span>{cap(k)}</span>
          <b data-skill={k}>{ratings[k]}%</b>
        </div>
      ))}
    </div>
  )
}
function Details({
  s,
  ratings,
  full,
}: {
  s: PublicData
  ratings: Record<Skill, number>
  full: boolean
}) {
  const fields = [
    ['Background', s.background],
    ['Veteran', s.veteran === s.background ? '' : s.veteran],
    ['Highlight', s.highlight.story],
    ['Assignment', s.assignment],
    ['Complaint', s.complaint],
    ['Enlisted', s.site && s.site + ' · ' + s.service + ' years' + (s.age ? ' · Age ' + s.age : '')],
    ['Reason', s.motivation],
    ['Languages', s.languages.join(', ')],
    ['Rank', s.rank],
    ['Platoon', s.platoon],
    ['Appearance', s.appearance],
    ['Scars', s.scars],
    ['Friends', s.friends],
    ['Enemies', s.enemies],
    ['Notes', s.publicNotes],
  ]
  return (
    <>
      <dl>
        {fields.map(([k, v]) =>
          v ? (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ) : null,
        )}
      </dl>
      {(
        [
          ['Feats', s.feats],
          ['Flaws', s.flaws],
        ] as const
      ).map(
        ([label, list]) =>
          !!list.length && (
            <section key={label}>
              <h4>{label}</h4>
              {list.map((f, i) => (
                <p key={i}>
                  <strong>{[f.name, ...f.choices].join(' · ')}</strong>
                  {full && ' — ' + f.effect}
                </p>
              ))}
            </section>
          ),
      )}
      {!!s.spells.length && (
        <section>
          <h4>Sorcery</h4>
          {s.spells.map((f) => (
            <p key={f.id}>
              {full ? <strong>{f.name}</strong> : <SpellName spell={f} />}
              {full &&
                ' — ' +
                  [
                    f.casting,
                    f.range,
                    f.target,
                    f.duration,
                    f.components.join(' + ') || 'No components',
                    [f.effects, castingNote(f.name)].filter(Boolean).join(' '),
                  ].join(' · ')}
            </p>
          ))}
        </section>
      )}
      {(s.armour.name || s.items.some((i) => i.equipped) || full) && (
        <section>
          <h4>Equipment · {+s.weightLb.toFixed(2)} lb</h4>
          <p>
            {s.items
              .map(
                (i) =>
                  (i.quantity > 1 ? i.quantity + ' × ' : '') +
                  i.name +
                  (i.notes ? ' (' + i.notes.toLowerCase() + ')' : '') +
                  (i.equipped ? ' (equipped)' : '') +
                  (full ? ' · ' + i.weightLb + ' lb' : ''),
              )
              .join(', ')}
          </p>
          {full && (
            <div className="weaponLines">
              <h4>Attacks</h4>
              {s.weapons.map((w) => {
                const attack = attackProfile(w, ratings[w.skill], ratings.strength)
                return (
                  <div key={w.id}>
                    <p>
                      <strong>{w.name}</strong> · {cap(attack.skill)} {attack.rating}%
                    </p>
                    <p>
                      Hit <strong>{w.damage}</strong> · Critical <strong>{w.critical}</strong>
                    </p>
                    <p>
                      {w.range} · {w.notes}
                      {w.range === 'Melee / 10 yd' && ' ' + ratings.agility + '%'}
                    </p>
                  </div>
                )
              })}
            </div>
          )}
          {s.armour.type === 'none' && s.coins.cp > 0 && <p>Medium armour left in camp</p>}
          <p>
            {s.coins.cp} cp · {s.coins.sp} sp · {s.coins.gp} gp
          </p>
        </section>
      )}
    </>
  )
}
export function Sheet({
  s,
  ratings,
  changed,
  full = false,
}: {
  s: PublicData
  ratings: Record<Skill, number>
  changed?: Skill[]
  full?: boolean
}) {
  return (
    <article className="sheet paper">
      <div className="row">
        <div>
          <div className="kicker">Soldier record</div>
          <h2>{s.nickname || 'New recruit'}</h2>
        </div>
        <Ink kind="helm" />
      </div>
      <div className="row ruled">
        <h4>Skills</h4>
        <b className="small">Luck · {s.luck}%</b>
      </div>
      <Skills ratings={ratings} changed={changed} />
      <Details s={s} ratings={ratings} full={full} />
    </article>
  )
}
function Die({ value }: { value: string }) {
  return (
    <svg className="die" viewBox="0 0 120 126" aria-hidden>
      <path fill="currentColor" d="M60 1 115 32 115 94 60 125 5 94 5 32Z" />
      <g strokeWidth="1.25" fill="none" stroke="#f6e4bd">
        <path d="M60 5 111 34 111 92 60 121 9 92 9 34Z M60 6 20 84 100 84Z M9 34 60 22 111 34 100 84 60 121 20 84 9 34 M9 92 20 84 M100 84 111 92" />
        <path d="M60 22 20 84 100 84Z" />
      </g>
      <text x="60" y="74" textAnchor="middle" fontSize={value.length >= 3 ? 20 : 28} fill="#ffefcc">
        {value}
      </text>
    </svg>
  )
}
type Update = (d: Draft) => void
type StepProps = { q: Question; d: Draft; save: Update; r: Reading }

function Outcome({ q, r }: { q: Question; r: Reading }) {
  if (!q.result) return null
  return (
    <div className="result" role="status">
      <h2>{q.key === 'age' ? 'Age ' + r.data.age : q.result.label}</h2>
      {describe(q.result) && <p>{describe(q.result)}</p>}
      {q.key === 'background' && <p>Suggested feat · {r.suggestion}</p>}
      {q.key === 'leader' && <p>{r.data.highlight.story}</p>}
      {q.key === 'coin' && <p>Total load · {+r.data.weightLb.toFixed(2)} lb including coins</p>}
    </div>
  )
}
function Roller({ q, d, save, r }: StepProps) {
  const [spin, turn] = useState(false)
  const [open, show] = useState(false)
  const sides = q.die!.sides
  const rolled = q.answer?.method === 'manual' || q.answer?.method === 'die'
  const locked = rolled && !!q.result
  const choice = q.answer?.method === 'choice' && !!q.result
  const suggested =
    q.key === 'feat' && !q.result
      ? q.options.find((o) => o.label === r.suggestion && !o.disabled)
      : undefined
  function takeFeat(next: Draft) {
    const steps = derive(next).questions
    save({ ...next, step: steps[steps.findIndex((step) => step.key === q.key) + 1]?.key || 'review' })
  }
  const pickLabel: Record<string, string> = {
    background: 'Choose a background',
    veteran: 'Choose your past',
    highlight: 'Choose an event',
    crime: 'Choose a crime',
    assignment: 'Choose a post',
    feat: 'Browse feats',
    bonusfeat: 'Browse feats',
    flaw: 'Browse flaws',
    bonusflaw: 'Browse flaws',
    complaint: 'Choose a complaint',
    site: 'Choose where and when',
  }
  return (
    <>
      {suggested && (
        <div className="suggested">
          <div>
            <div className="kicker">Suggested for {r.data.background}</div>
            <h3>{suggested.label}</h3>
            <p>{suggested.hint}</p>
          </div>
          <button className="btn ghost" onClick={() => takeFeat(record(d, q.key, suggested.label))}>
            Take {suggested.label}
            <ArrowRight />
          </button>
        </div>
      )}
      <div className={'roller ' + (q.result ? 'resolved' : '')}>
        {!choice && (
          <button
            type="button"
            aria-label={locked ? 'Die result ' + q.answer!.value : 'Roll d' + sides}
            disabled={locked && !spin}
            className={'toss ' + (spin ? 'spin ' : '') + (locked ? 'settled' : '')}
            onAnimationEnd={() => turn(false)}
            onClick={() => {
              if (spin) {
                turn(false)
                return
              }
              if (locked) return
              save(roll(d, q))
              turn(!matchMedia('(prefers-reduced-motion: reduce)').matches)
            }}
          >
            <Die value={rolled ? q.answer!.value : 'd' + sides} />
            {!locked && <span>Roll</span>}
          </button>
        )}
        {(locked || choice) && <Outcome q={q} r={r} />}
        {!locked && q.choose && (
          <>
            {!choice && <span className="or">or</span>}
            <button className="link browse" onClick={() => show(true)}>
              {choice ? 'Change choice' : pickLabel[q.key] || 'Choose'}
              <ChevronRight />
            </button>
          </>
        )}
      </div>
      {q.key === 'background' && !locked && !choice && !q.reason && (
        <small className="commitHint">Choose before rolling. Valid rolls are final.</small>
      )}
      {open && (
        <Modal title={pickLabel[q.key] || q.title} close={() => show(false)}>
          <Choices
            d={d}
            q={q}
            save={(next) => {
              show(false)
              if (q.key === 'feat' || q.key === 'bonusfeat') takeFeat(next)
              else save(next)
            }}
          />
        </Modal>
      )}
    </>
  )
}

function Training({ r, d, save }: Omit<StepProps, 'q'>) {
  const [info, setInfo] = useState<Skill>()
  return (
    <section className="training">
      <div className="row trainingHead">
        <b aria-live="polite">{r.training.length} of 3 selected</b>
        <span className="marks" aria-hidden>
          {[0, 1, 2].map((i) => (
            <i key={i} className={i < r.training.length ? 'on' : ''} />
          ))}
        </span>
      </div>
      <div className="skillGrid">
        {skills.map((k) => {
          const chosen = r.training.includes(k)
          const rating = r.beforeTraining[k]
          const full = r.training.length === 3 && !chosen
          return (
            <div
              key={k}
              className={'skillPick ' + (chosen ? 'picked' : '')}
              onPointerEnter={(e) => {
                if (e.pointerType === 'mouse') setInfo(k)
              }}
              onPointerLeave={(e) => {
                if (e.pointerType === 'mouse') setInfo(undefined)
              }}
              onFocus={(e) => {
                if (e.target.matches(':focus-visible')) setInfo(k)
              }}
              onBlur={() => setInfo(undefined)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setInfo(undefined)
              }}
            >
              <button
                type="button"
                aria-pressed={chosen}
                aria-label={cap(k)}
                aria-describedby={'gloss-' + k}
                disabled={rating >= 70 || full}
                onClick={() => {
                  setInfo(undefined)
                  save(toggleTraining(d, r, k))
                }}
              >
                <b>
                  {cap(k)} {chosen && <Check size={15} />}
                </b>
                <span>
                  {rating}%
                  {rating < 70 ? (
                    <>
                      <ArrowRight size={13} />
                      <strong>{rating + 10}%</strong>
                    </>
                  ) : (
                    ' · At limit'
                  )}
                </span>
              </button>
              <button
                className="explain"
                aria-label={'About ' + cap(k)}
                aria-expanded={info === k}
                aria-controls={'gloss-' + k}
                onClick={(e) => {
                  e.currentTarget.focus({ preventScroll: true })
                  setInfo(k)
                }}
              >
                <CircleHelp />
              </button>
              <span role="tooltip" id={'gloss-' + k} hidden={info !== k}>
                {skillUses[k]}
              </span>
            </div>
          )
        })}
      </div>
    </section>
  )
}
function BackgroundFacts({ option }: { option: Option }) {
  const suggestion = option.suggestion === 'Sorcery' ? 'Sorcerer' : option.suggestion
  const feat = [...feats, ...extraFeats].find((f) => f.label === suggestion)
  const groups = [...new Set(option.ratings)].sort((a, b) => b - a)
  return (
    <span className="backgroundFacts">
      {groups.map((rating) => (
        <span key={rating}>
          <strong>{rating}%</strong>
          {skills
            .filter((_, i) => option.ratings?.[i] === rating)
            .map(cap)
            .join(', ')}
        </span>
      ))}
      {feat && (
        <small>
          Suggested feat · <strong>{feat.label}</strong> — {feat.hint}
        </small>
      )}
      {option.label === 'Priest' && <small>Also eligible for the Sorcerer feat.</small>}
    </span>
  )
}

function spellProfile(s: Spell) {
  return [s.casting, s.range, s.target, s.duration, s.components.join(' + ') || 'No components'].join(
    ' · ',
  )
}

function SpellName({
  spell,
  inspect,
}: {
  spell: Spell
  inspect?: {
    name: string
    expanded: boolean
    matched: boolean
    learned: boolean
    toggle: () => void
  }
}) {
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const tip = useRef<HTMLSpanElement>(null)
  const [open, setOpen] = useState(false)
  useLayoutEffect(() => {
    if (!open) return
    const panel = tip.current!
    const anchor = trigger.current!.getBoundingClientRect()
    const left = Math.max(
      12,
      Math.min(
        anchor.left + (anchor.width - panel.offsetWidth) / 2,
        document.documentElement.clientWidth - panel.offsetWidth - 12,
      ),
    )
    const above = anchor.top >= panel.offsetHeight + 12
    panel.style.left = left + 'px'
    panel.style.top = (above ? anchor.top - panel.offsetHeight : anchor.bottom) + 'px'
    panel.style.setProperty('--arrow', anchor.left + anchor.width / 2 - left + 'px')
    panel.dataset.side = above ? 'above' : 'below'
    const dismiss = () => panel.hidePopover()
    window.addEventListener('scroll', dismiss, true)
    window.addEventListener('resize', dismiss)
    return () => {
      window.removeEventListener('scroll', dismiss, true)
      window.removeEventListener('resize', dismiss)
    }
  }, [open])
  return (
    <span
      className="spellLookup"
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') tip.current?.hidePopover()
      }}
    >
      <button
        type="button"
        className={inspect ? 'inspectSpell' : 'spellName'}
        ref={trigger}
        popoverTarget={inspect ? undefined : id}
        aria-label={inspect ? 'Inspect ' + inspect.name : undefined}
        aria-expanded={inspect?.expanded}
        aria-description={inspect?.learned ? 'Already learned' : undefined}
        data-match={inspect?.matched}
        aria-describedby={inspect?.expanded ? 'spell-description' : id}
        onClick={
          inspect
            ? () => {
                tip.current?.hidePopover()
                inspect.toggle()
              }
            : undefined
        }
        onPointerEnter={(e) => {
          if (!inspect?.expanded && e.pointerType === 'mouse') tip.current?.showPopover()
        }}
        onFocus={(e) => {
          if (!inspect?.expanded && e.currentTarget.matches(':focus-visible'))
            tip.current?.showPopover()
        }}
        onBlur={() => tip.current?.hidePopover()}
      >
        {inspect?.name ?? spell.name}
        {inspect && spell.energy && <em> (Type)</em>}
        {inspect?.learned && <Check aria-hidden />}
      </button>
      <span
        ref={tip}
        popover="auto"
        role="tooltip"
        id={id}
        className="spellTooltip"
        onToggle={(e) => setOpen(e.newState === 'open')}
      >
        <span>
          <strong>{inspect?.name ?? spell.name}</strong>
          <span>
            {spell.effects} {castingNote(spell.name)}
          </span>
          <small>{spellProfile(spell)}</small>
        </span>
      </span>
    </span>
  )
}

function SpellDetail({
  choice,
  matchesSpell,
  known,
  remaining,
  learn,
}: {
  choice: SpellChoice
  matchesSpell: (s: Spell) => boolean
  known: Spell[]
  remaining: number
  learn: (s: Spell) => void
}) {
  const panel = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    panel.current?.scrollIntoView({ block: 'nearest' })
  }, [choice])
  const sample = choice.variants[0]
  const matching = choice.variants.filter(matchesSpell)
  const unlearned = (matching.length ? matching : choice.variants).filter(
    (s) => !known.some((k) => k.id === s.id),
  )
  const available = unlearned.filter((s) => remaining >= 2 || !spellIssue(s, known))
  return (
    <div className="spellDetail" ref={panel}>
      <div id="spell-description">
        <strong>{choice.name}</strong> — {sample.effects} {castingNote(sample.name)}
        <small>{spellProfile(sample)}</small>
      </div>
      {!unlearned.length ? (
        <small>Already learned</small>
      ) : !available.length ? (
        <small>Needs 2 slots with {sample.energy ? 'the matching Blast' : choice.root}.</small>
      ) : (
        <>
          {sample.energy && (
            <small>
              Choose a type to learn {choice.name}.
              {choice.root &&
                (remaining === 1
                  ? ' Only types with a matching Blast are available.'
                  : ' A 2-slot choice includes the matching Blast.')}
            </small>
          )}
          <div className={sample.energy ? 'energyChoices' : 'learnSpell'}>
            {available.map((spell) => {
              const pair = !!spellIssue(spell, known)
              return (
                <button
                  key={spell.id}
                  aria-label={
                    pair
                      ? 'Learn both · 2 slots — ' + spell.root + ' and ' + spell.name
                      : 'Learn ' + spell.name
                  }
                  aria-describedby="spell-description"
                  aria-description={pair ? undefined : '1 slot'}
                  onClick={() => learn(spell)}
                >
                  {spell.energy || (pair ? 'Learn both ·' : 'Learn ·')}{' '}
                  <span>{pair ? '2 slots' : '1 slot'}</span>
                </button>
              )
            })}
            {!sample.energy && spellIssue(sample, known) && <small>Includes {choice.root}</small>}
          </div>
        </>
      )}
    </div>
  )
}

function SpellSelection({ r, d, save }: Omit<StepProps, 'q'>) {
  const [filter, setFilter] = useState('')
  const [removal, setRemoval] = useState<Spell>()
  const [changedRoot, setChangedRoot] = useState('')
  const [preview, setPreview] = useState<SpellChoice>()
  const known = r.data.spells
  const rootsWithBranches = new Set(known.map((s) => s.root).filter(Boolean))
  const remaining = r.spellCount - known.length
  const query = filter.trim().toLowerCase()
  const matchesSpell = (s: Spell) =>
    (s.name + ' ' + s.effects + ' ' + castingNote(s.name)).toLowerCase().includes(query)
  const matches = (choice: SpellChoice) => choice.variants.some(matchesSpell)
  const families = spellFamilies.filter(({ root, branches }) => matches(root) || branches.some(matches))

  function inspect(choice: SpellChoice) {
    return (
      <SpellName
        key={choice.name}
        spell={choice.variants[0]}
        inspect={{
          name: choice.name,
          expanded: preview === choice,
          matched: !!query && matches(choice),
          learned: choice.variants.every((s) => known.some((k) => k.id === s.id)),
          toggle: () => setPreview(preview === choice ? undefined : choice),
        }}
      />
    )
  }
  const focusCount = useRef(false)
  // Focus as soon as the choice renders. A later animation frame could steal
  // focus from a player who has already tabbed to the new root's link button.
  useLayoutEffect(() => {
    if (!focusCount.current) return
    focusCount.current = false
    const target = document.getElementById('spell-count')
    target?.focus({ preventScroll: true })
    if (target && target.getBoundingClientRect().top < 56) target.scrollIntoView({ block: 'start' })
  })
  function toggle(s: Spell) {
    setPreview(undefined)
    setFilter('')
    setRemoval(undefined)
    setChangedRoot('')
    focusCount.current = true
    save(toggleSpell(d, r, s))
  }
  return (
    <section className="grimoire">
      <div className="row" id="spell-count" tabIndex={-1}>
        <strong role="status">
          {known.length} of {r.spellCount} selected
        </strong>
        {remaining > 0 && (
          <input
            type="search"
            placeholder="Find a spell…"
            aria-label="Find a spell"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value)
              setPreview(undefined)
            }}
          />
        )}
      </div>
      {known.length > 0 && <small>Hover or tap a selected spell for details.</small>}
      <div className="knownSpells">
        {known.map((s) => (
          <div className="knownSpell" key={s.id}>
            {rootsWithBranches.has(s.name) && (
              <button
                className="rootLink"
                aria-label={'Link ' + s.name + ' to its branches'}
                aria-pressed={r.linkedRoots.has(s.name)}
                title={
                  r.linkedRoots.has(s.name)
                    ? 'Unlink and keep ' + s.name
                    : 'Relink ' + s.name + ' to its branches'
                }
                onClick={() => {
                  save(toggleRootLink(d, r, s))
                  setChangedRoot(s.name)
                }}
              >
                {r.linkedRoots.has(s.name) ? <Link2 aria-hidden /> : <Link2Off aria-hidden />}
              </button>
            )}
            <SpellName spell={s} />
            <button
              className="removeSpell"
              aria-label={'Remove ' + s.name}
              aria-description={
                r.linkedRoots.has(s.root) && !known.some((t) => t.id !== s.id && t.root === s.root)
                  ? 'Also removes ' + s.root
                  : undefined
              }
              onClick={() => (known.some((t) => t.root === s.name) ? setRemoval(s) : toggle(s))}
            >
              <X />
            </button>
          </div>
        ))}
      </div>
      {rootsWithBranches.size > 0 && (
        <small className="spellHint" id="linked-roots" role="status">
          {changedRoot && rootsWithBranches.has(changedRoot)
            ? r.linkedRoots.has(changedRoot)
              ? changedRoot + ' will be removed with its last branch.'
              : changedRoot + ' will stay if you remove its branches.'
            : 'Linked roots are removed with their last branch. Tap the chain to unlink or relink a root.'}
        </small>
      )}
      {removal && (
        <Modal title={'Remove ' + removal.name + '?'} close={() => setRemoval(undefined)}>
          <p>
            You’ll also lose{' '}
            {known
              .filter((s) => s.root === removal.name)
              .map((s) => s.name)
              .join(', ')}
            . These spells require {removal.name}.
          </p>
          <div className="actions">
            <button className="btn" onClick={() => toggle(removal)}>
              Remove spells
            </button>
            <button className="link" onClick={() => setRemoval(undefined)}>
              Cancel
            </button>
          </div>
        </Modal>
      )}
      {remaining > 0 && (
        <>
          {remaining === 1 && (
            <small className="warning">
              One slot left. Choose a root or a branch of a root you already know.
            </small>
          )}
          {families.length === 0 ? (
            <p>No matching spells.</p>
          ) : (
            <table className="spellTable" aria-label="Spells overview">
              <thead>
                <tr>
                  <th scope="col">Root spell</th>
                  <th scope="col">Branch spells</th>
                </tr>
              </thead>
              {families.map(({ root, branches }) => (
                <tbody key={root.name}>
                  <tr>
                    <th scope="row">{inspect(root)}</th>
                    <td>
                      <div className="spellBranches">{branches.map(inspect)}</div>
                    </td>
                  </tr>
                  {preview && (preview === root || branches.includes(preview)) && (
                    <tr>
                      <td colSpan={2}>
                        <SpellDetail
                          choice={preview}
                          matchesSpell={matchesSpell}
                          known={known}
                          remaining={remaining}
                          learn={toggle}
                        />
                      </td>
                    </tr>
                  )}
                </tbody>
              ))}
            </table>
          )}
        </>
      )}
    </section>
  )
}

function Choices({ d, q, save }: { d: Draft; q: Question; save: Update }) {
  const [filter, search] = useState('')
  const opts = q.options.filter((o) => o.label.toLowerCase().includes(filter.toLowerCase()))
  const long = q.options.length > 12
  const choices = (
    <>
      {long && (
        <input
          className="search"
          placeholder="Filter choices…"
          aria-label="Filter choices"
          type="search"
          value={filter}
          onChange={(e) => search(e.target.value)}
        />
      )}
      <div className={'options ' + (q.options.length > 4 && !long ? 'grid2' : '')}>
        {!opts.length && <p>No matching choices</p>}
        {opts.map((o) => (
          <button
            aria-pressed={q.result?.label === o.label}
            key={o.label}
            disabled={!!o.disabled}
            onClick={(e) => {
              save(record(d, q.key, o.label))
              const source = e.currentTarget
              if (!q.die && (long || q.options.length >= 10))
                requestAnimationFrame(() => {
                  if (!source.isConnected) return
                  const btn = document.querySelector<HTMLElement>('#prompt .controls .btn')
                  btn?.focus({ preventScroll: true })
                  btn?.scrollIntoView({ block: 'nearest' })
                })
            }}
          >
            <span>
              <b>{o.label}</b>
              {o.gm && <i> · GM approval</i>}
              <small>{describe(o)}</small>
              {o.disabled && <small className="warning">{o.disabled}</small>}
              {o.detail && !o.disabled && <small className="itemDetail">{o.detail}</small>}
              {o.ratings && <BackgroundFacts option={o} />}
            </span>
            {q.result?.label === o.label ? <Check /> : <ChevronRight />}
          </button>
        ))}
      </div>
    </>
  )
  return choices
}
export function Notes({ d, save }: { d: Draft; save: Update }) {
  const latest = new Map(d.log.map((e) => [e.key, e.value]))
  return (
    <details className="choose">
      <summary>
        Personal details & notes <ChevronDown />
      </summary>
      <p>Optional. Only the private notes stay off the shared sheet.</p>
      <div className="notes">
        {optionalKeys.map((k) => (
          <label key={k}>
            {displayKey(k)}
            {k.endsWith('Notes') ? (
              <textarea
                maxLength={3000}
                value={latest.get(k) || ''}
                onChange={(e) => save(record(d, k, e.target.value, 'write'))}
              />
            ) : (
              <input
                maxLength={120}
                value={latest.get(k) || ''}
                onChange={(e) => save(record(d, k, e.target.value, 'write'))}
              />
            )}
          </label>
        ))}
      </div>
    </details>
  )
}
function Prompt({ d, q, save, r }: StepProps) {
  const a = q.answer
  const worn = q.key === 'armour' ? r.questions.find((step) => step.key === 'worn') : undefined
  return (
    <>
      <div className="row">
        <span className="kicker">Step {q.key === 'veteran' ? '1A' : q.step} of 11</span>
        {q.private && (
          <span className="ref">
            <LockKeyhole size={14} /> Private
          </span>
        )}
      </div>
      <h1>{q.title}</h1>
      <p className="lead">{q.help}</p>
      {q.die && <Roller q={q} d={d} save={save} r={r} />}
      {q.free && (!q.die || !q.result || a?.method === 'write' || a?.method === 'choice') && (
        <div className="write">
          <label>
            {q.die ? 'Or write your own' : q.title}
            <input
              maxLength={q.free}
              value={a?.method === 'write' ? a.value : ''}
              onChange={(e) => save(record(d, q.key, e.target.value, 'write'))}
            />
          </label>
          {q.key === 'nickname' && (
            <button
              className="link"
              onClick={() => save(record(d, q.key, nicknames[dice(nicknames.length) - 1], 'write'))}
            >
              <RotateCcw />
              Suggest a nickname
            </button>
          )}
        </div>
      )}
      {q.reason && !isTraining(q.key) && !isSpell(q.key) && (
        <p className="warning" role="alert">
          {q.reason}
        </p>
      )}

      {isSpell(q.key) ? (
        <SpellSelection r={r} d={d} save={save} />
      ) : isTraining(q.key) ? (
        <Training d={d} r={r} save={save} />
      ) : (
        !q.die && !!q.options.length && <Choices d={d} q={q} save={save} />
      )}
      {worn && (
        <section className="wear">
          <h3>{worn.title}</h3>
          <Choices d={d} q={worn} save={save} />
        </section>
      )}
      {q.key === 'nickname' && <Notes d={d} save={save} />}
      {r.warning && <p className="warning">{r.warning}</p>}
    </>
  )
}
export function Wizard({
  d,
  privacyNotice,
  save,
  home,
  review,
  exitLabel = 'Soldiers',
  status,
}: {
  d: Draft
  privacyNotice?: ReactNode
  save: Update
  home: () => void
  review: ReactNode
  exitLabel?: string
  status?: ReactNode
}) {
  const [panel, open] = useState('')
  const r = derive(d)
  // Group related choices on screen while retaining individual log entries and old saved positions.
  const stepKey = (key: string) =>
    isTraining(key) ? 'skill1' : isSpell(key) ? 'spell1' : key === 'worn' ? 'armour' : key
  const qs = r.questions.filter((q) => stepKey(q.key) === q.key)
  const q = qs.find((q) => q.key === stepKey(d.step)),
    i = q ? qs.indexOf(q) : qs.length
  const pendingKeys = new Set(r.pending.map((question) => stepKey(question.key)))
  const pending = qs.filter((q) => pendingKeys.has(q.key))
  const firstPending = qs.indexOf(pending[0])
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
    document.querySelector<HTMLElement>('#prompt')?.focus({ preventScroll: true })
  }, [d.step])
  const go = (step: string) => {
    save({ ...d, step })
    open('')
  }
  const back = () => (i ? go(qs[i - 1].key) : home())
  const next = () => go(qs[i + 1]?.key || pending[0]?.key || 'review')
  const revisit = pending.filter((x) => x !== q && qs.slice(qs.indexOf(x) + 1).some((y) => y.answer))
  const removed = [
    ...new Set(
      d.log
        .filter(
          (e) => !r.questions.some((x) => x.key === e.key) && !optionalKeys.some((k) => k === e.key),
        )
        .map((e) => e.key),
    ),
  ]
  const sheet = (
    <Sheet
      full={!q}
      s={r.data}
      ratings={r.ratings}
      changed={
        q?.result?.bonus ||
        (q?.key === 'skill1'
          ? r.training
          : skills.filter((_, i) => (q?.result?.ratings?.[i] ?? 0) > 30))
      }
    />
  )
  return (
    <main className="page wizard">
      <div className="row toolbar">
        <button className="link" onClick={home}>
          <ArrowLeft />
          {exitLabel}
        </button>
        {status}
        <button className="link" onClick={() => open('Decisions')}>
          <List />
          Decisions
        </button>
      </div>
      <div className="wizardBody">
        <div className="min-w-0">
          {q ? (
            <div id="prompt" tabIndex={-1} data-question={q.key}>
              <div className="progress">
                {Array.from({ length: 11 }, (_, n) => (
                  <span key={n} className={n < q.step ? 'filled' : ''} />
                ))}
              </div>
              <Prompt key={q.key} q={q} d={d} save={save} r={r} />
              {(q.key === 'nickname' || q.private) && privacyNotice}
              {q.key === 'extra' && removed.includes('bonusfeat') && (
                <p className="warning">
                  The second flaw, its feat and any surplus spells are excluded from this sheet.
                </p>
              )}
              {!!revisit.length && (
                <button className="link warning" onClick={() => go(revisit[0].key)}>
                  Revisit · {revisit.map((x) => x.title).join(', ')}
                </button>
              )}
              <div
                className={
                  'row controls ' +
                  (q.options.length >= 10 && !q.die && !isTraining(q.key) && !isSpell(q.key)
                    ? 'floating'
                    : '')
                }
              >
                <button className="link" onClick={back}>
                  <ArrowLeft />
                  Back
                </button>
                <button className="btn" disabled={pending.includes(q)} onClick={next}>
                  {i === qs.length - 1 ? 'Review soldier' : 'Continue'}
                  <ArrowRight />
                </button>
              </div>
            </div>
          ) : (
            <>
              {!r.complete ? (
                <button className="btn" onClick={() => go(r.pending[0].key)}>
                  Revisit {r.pending[0].title}
                </button>
              ) : (
                review
              )}
              <Notes d={d} save={save} />
              <div className="controls">
                <button className="link" onClick={back}>
                  <ArrowLeft />
                  Back to creation
                </button>
              </div>
            </>
          )}
        </div>
        <aside className={q ? '' : 'reviewSheet'}>{sheet}</aside>
      </div>
      <button className="mobileSheet" onClick={() => open('Live sheet')}>
        <ScrollText />
        <span>{r.data.nickname || r.data.background || 'New recruit'}</span>View sheet <ChevronRight />
      </button>
      {panel && (
        <Modal title={panel} close={() => open('')}>
          {panel === 'Live sheet' ? (
            sheet
          ) : (
            <>
              <p>Revisit a choice or check a roll. Valid rolls stay fixed.</p>
              <div className="options">
                {qs.map((x, j) => (
                  <button
                    key={x.key}
                    disabled={j > firstPending && !x.answer && !r.complete}
                    onClick={() => go(x.key)}
                  >
                    <span>
                      {x.title}
                      <small>
                        {x.private
                          ? 'Private'
                          : x.key === 'skill1'
                            ? r.training.map(cap).join(', ') || 'Pending'
                            : isSpell(x.key)
                              ? r.data.spells.length + ' of ' + r.spellCount + ' selected'
                              : x.key === 'armour'
                                ? [
                                    x.result?.label || 'Pending',
                                    r.questions.find((step) => step.key === 'worn')?.result?.label,
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')
                                : x.result?.label || x.reason || 'Pending'}
                      </small>
                    </span>
                    <ChevronRight />
                  </button>
                ))}
                {r.complete && (
                  <button onClick={() => go('review')}>
                    Review soldier <ChevronRight />
                  </button>
                )}
              </div>
              {!!removed.length && (
                <p>Earlier decisions left out of this sheet: {removed.map(displayKey).join(', ')}.</p>
              )}
              <details className="choose">
                <summary>
                  Private log · {d.log.length} entries
                  <ChevronDown />
                </summary>
                {d.log.map((e, i) => (
                  <p key={i}>
                    {e.key === 'style' ? 'Sex' : displayKey(e.key)} · {e.method} ·{' '}
                    {e.key === 'style' ? nameColumn(e.value) : (e.input ?? (e.value || 'Removed'))}
                    {e.note && ' — ' + e.note}
                  </p>
                ))}
              </details>
            </>
          )}
        </Modal>
      )}
    </main>
  )
}
export function Mast({ page, go }: { page: string; go: (p: string) => void }) {
  return (
    <header>
      <div className="row page">
        <button onClick={() => go('home')} className="brand">
          <Ink kind="skull" />
          The Annals
        </button>
        <nav>
          {[
            ['home', 'Soldiers', Feather],
            ['squad', 'Squad', ScrollText],
            ['guide', 'Field notes', BookOpen],
          ].map(([p, label, Icon]) => (
            <button
              key={String(p)}
              aria-current={page === p ? 'page' : undefined}
              onClick={() => go(String(p))}
            >
              <Icon />
              {String(label)}
            </button>
          ))}
        </nav>
      </div>
    </header>
  )
}
