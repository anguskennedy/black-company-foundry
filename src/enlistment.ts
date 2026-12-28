import { soldierSchema, type Soldier } from './schema'
import {
  derive,
  optionalKeys,
  answer,
  isTraining,
  isSpell,
  type Draft,
  type Reading,
} from './rules/engine'
import { skills, version } from './rules/tables'
import { spells } from './rules/spells'
import { check, validate } from './validate-soldier'

export const envelope = (d: Draft) => ({
  soldierId: d.id,
  schemaVersion: 1 as const,
  rulesVersion: version,
  exportedAt: new Date().toISOString(),
})
export function shared(d: Draft): Soldier {
  const r = derive(d)
  check(r.complete, 'Review the unfinished decisions first.')
  const freeText = [
    ...r.questions.filter((q) => q.answer?.method === 'write').map((q) => q.result?.label || ''),
    ...optionalKeys.filter((k) => k !== 'privateNotes').map((k) => r.data[k]),
  ]
  check(
    !r.given || !freeText.some((t) => new RegExp('\\b' + r.given + '\\b', 'i').test(t)),
    'Your given name appears in a public entry. Remove it before sharing.',
  )
  return validate(
    soldierSchema.parse({
      ...envelope(d),
      format: 'black-company.soldier',
      purpose: 'share',
      ...r.data,
      skills: Object.fromEntries(skills.map((k) => [k, { rating: r.ratings[k], advancement: false }])),
      state: {
        stress: 'No stress',
        damage: 'No damage',
        conditions: [],
        injuries: [],
        infection: false,
        treated: false,
        dyingSuccess: 0,
        dyingFailure: 0,
      },
    }),
  )
}

export function validateDraft(d: Draft, r: Reading = derive(d)) {
  check(r.questions.some((q) => q.key === d.step) || d.step === 'review', 'Unknown creation step.')
  check(!d.finished || r.complete, 'Finished backup has missing answers.')
  const allowed = new Set<string>(optionalKeys)
  for (const q of r.questions) allowed.add(q.key)
  for (const e of d.log) {
    const q = r.questions.find((t) => t.key === e.key)
    if (e.autoRoot)
      check(
        isSpell(e.key) && e.method === 'choice' && spells.some((s) => !s.root && s.name === e.value),
        'Invalid linked spell root in backup.',
      )
    if (q && ['manual', 'die'].includes(e.method))
      check(
        q.die &&
          answer(q, e) &&
          String(+e.value) === e.value &&
          (!e.input || Number(e.input) === +e.value || (e.input === '00' && e.value === '100')),
        'Bad roll in backup.',
      )
    if (q && e.method === 'choice') {
      // A later edit can remove the spell the player originally specialised in.
      const previouslyKnown = e.key === 'expert' && spells.some((spell) => spell.name === e.value)
      check(
        ((isTraining(e.key) || isSpell(e.key)) && !e.value) || previouslyKnown || answer(q, e),
        'Unrecognised choice in backup.',
      )
    }
    if (q && e.method === 'write')
      check(q.free && e.value.length <= q.free, 'Unrecognised written entry.')
    if (optionalKeys.some((k) => k === e.key))
      check(
        e.method === 'write' && e.value.length <= (e.key.endsWith('Notes') ? 3000 : 120),
        'Invalid notes.',
      )
    check(
      allowed.has(e.key) ||
        /^(veteran|hero|duty|cost|leader|rival|crime|offence|bonusfeat|bonusflaw|(bonus)?feat(InitiateGM|SpecialistGM|Skill|Use)|(bonus)?flaw(Vow|Fear)|spell([1-9]|10)|expert|shield|worn|given)$/.test(
          e.key,
        ),
      'Unknown backup field.',
    )
  }
}
