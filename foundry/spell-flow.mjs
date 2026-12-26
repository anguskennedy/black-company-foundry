import { weave, taint } from './weave'
import { remainingQuestions } from './sorcery'
import { values, postRoll, chooseExtra, chooseErrancy } from './rolls.mjs'
import { snapshot } from './approach.mjs'

const id = 'black-company'
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const clean = (value) => JSON.parse(JSON.stringify(value))
const dialog = () => foundry.applications.api.DialogV2
const chat = () => foundry.documents.ChatMessage
const flag = (msg, k) => msg?.getFlag(id, k)
const messages = () => game.messages?.contents ?? []
const owner = (a, user) => !!user && (user.isGM || a?.testUserPermission?.(user, 'OWNER'))
const uuid = (a) => a.uuid ?? a.id

// A player may see only one recipient of an area spell, even on a self-targeted
// Dispel. Only the GM can resolve the same casting across the complete roster.
const sharedCounter = (m) =>
  ['cast', 'release'].includes(m.action) && ['dispel', 'thaumaturgy'].includes(m.id)

function stamp(field) {
  return JSON.stringify([
    field.doc?.id,
    field.f.revision,
    field.self,
    Object.keys(field.r.names)
      .sort()
      .map((k) => {
        const a = field.get(k)
        return [k, uuid(a), a._stats?.modifiedTime, field.r.pc[k]?.approach?.revision]
      }),
    Object.entries(field.distances).sort(),
  ])
}
function roller(field, author, pc, gm) {
  if (gm) return game.users?.activeGM ?? (author.isGM ? author : game.user.isGM ? game.user : null)
  const actor = field.get(pc)
  const owns = !author.isGM && owner(actor, author)
  if (owns && pc === field.self) return author
  const owners = (game.users?.contents ?? []).filter((u) => !u.isGM && owner(actor, u))
  return (
    owners.find((u) => u.active && u.character?.id === actor.id) ??
    (owns ? author : undefined) ??
    owners.find((u) => u.active) ??
    owners[0] ??
    game.users?.activeGM ??
    (author.isGM ? author : null)
  )
}
function validate(step, answer, roll) {
  if (step.kind === 'roll') {
    const dice = values(roll)
    if (
      roll?.formula !== step.formula ||
      dice.length !== step.n ||
      dice.some((v) => !Number.isInteger(v) || v < 1 || v > step.faces)
    )
      throw Error('Wrong spell roll.')
    return dice
  }
  if (
    roll ||
    (step.kind === 'taint'
      ? answer !== '' && !taint.includes(answer)
      : step.kind === 'bonus'
        ? !answer || typeof answer !== 'object'
        : typeof answer !== 'boolean')
  )
    throw Error('Invalid spell choice.')
  return answer
}
async function answerStep(step, actor) {
  const { kind, label } = step
  if (kind === 'roll') {
    const roll = await new foundry.dice.Roll(step.formula).evaluate({ allowInteractive: true })
    return { roll }
  }
  if (kind === 'pay')
    return {
      answer: !!(await dialog().confirm({
        window: { title: actor.name + ' · Snag' },
        content: '<p>' + foundry.utils.escapeHTML(label) + '</p>',
        yes: { label: 'Take 1 stress' },
        no: { label: 'Roll twice · keep worse' },
        rejectClose: true,
      })),
    }
  if (kind === 'bonus') return { answer: await chooseExtra(snapshot(actor), step.req, step.kept) }
  if (kind === 'errancy') return { answer: await chooseErrancy(actor.name, step.edges) }
  if (kind === 'taint') {
    if (!game.user.isGM) throw Error('GM only.')
    const options = [...new Set(taint)].map((x) => '<option>' + x + '</option>').join('')
    const answer = await dialog().prompt({
      window: { title: 'Tainted flaw' },
      content:
        '<label>GM choice<select name="flaw"><option value="">Roll 2d10</option>' +
        options +
        '</select></label>',
      ok: { label: 'Continue', callback: (_e, b) => b.form.elements.flaw.value },
      rejectClose: true,
    })
    return { answer }
  }
  const answer = await dialog().confirm({
    window: {
      title:
        kind === 'retry'
          ? 'Stubborn · failed skill test'
          : kind === 'save'
            ? 'Power failed'
            : 'Use the Edge?',
    },
    content: '<p>' + foundry.utils.escapeHTML(label) + '</p>',
    yes: { label: kind === 'retry' ? 'Retry' : 'Yes' },
    no: { label: kind === 'retry' ? 'Keep failure' : 'No' },
    rejectClose: true,
  })
  return { answer: !!answer }
}

// Recompute through the same rules on every review. Only the initiating pass can
// prompt locally. A later pass stops at the first missing response, before writes.
async function evaluate(field, author, series, initial = false) {
  const { m, rows } = series
  let areaReview = ''
  const rolls = [],
    wait = {}
  let index = 0
  const take = async (pc, step, gm = false) => {
    const user = roller(field, author, pc, gm)
    const local = user === author || (!!user?.id && user.id === author.id)
    const request = clean({ ...step, pc, gm, player: user?.id ?? '' })
    const row = rows[index]
    if (row) {
      if (!same(row.step, request)) throw Error('Spell response or ownership changed.')
      index++
      return row.value
    }
    if (!initial || !local) {
      if (!initial && !user) throw Error('Choose an owner or an active GM.')
      wait.step = request
      throw wait
    }
    const { roll, answer } = await answerStep(request, field.get(pc))
    if (roll) rolls.push(roll)
    const value = validate(request, answer, roll)
    rows.push({ step: request, value })
    index++
    return value
  }
  const self = field.self
  const draw = (n, faces = 100, req = {}) => {
    if (!req.pc && req.label === 'Errancy · Luck' && Object.keys(field.r.pc).length)
      throw Error('Choose the most affected soldier for long-range Luck.')
    const pc = req.pc ?? self
    return take(
      pc,
      {
        kind: 'roll',
        n,
        faces,
        formula: n + 'd' + faces,
        label: req.label ?? (m.action === 'feed' ? 'Spirit feeding' : 'Power · ' + m.id),
      },
      !!req.gm || !field.r.pc[pc],
    )
  }
  try {
    const result = await weave(
      {
        ...field,
        confirmArea: async (text) => {
          areaReview = text
          if (
            initial &&
            author.isGM &&
            !(await dialog().confirm({
              window: { title: 'Confirm spell area · GM' },
              content: '<p>' + foundry.utils.escapeHTML(text) + '</p>',
              yes: { label: 'Confirm area' },
              rejectClose: false,
            }))
          )
            throw Error('Spell area not confirmed. Nothing applied.')
        },
        chooseErrancy: (_name, edges, pc) =>
          take(pc, { kind: 'errancy', edges, label: 'Blast errancy · Luck' }),
        responsePay: (pc, skill) =>
          take(pc, {
            kind: 'pay',
            label:
              skill + ' · Take 1 stress to roll once, or roll twice and keep the worse result?',
          }),
        responseRisk: (pc, label) =>
          take(pc, {
            kind: 'risk',
            label: label + ' · Risk 1 stress to roll twice and keep the better result?',
          }),
        chooseTaint: () =>
          take(self, { kind: 'taint', label: 'GM · roll or choose a Tainted flaw' }, true),
      },
      self,
      m,
      draw,
      () =>
        take(self, {
          kind: 'save',
          label:
            'Take 1 stress to keep control? A failed preparation releases the spell immediately.',
        }),
      author.isGM,
      (dice, pc, label) =>
        take(pc, {
          kind: 'retry',
          label:
            label +
            ' · ' +
            dice.join(' / ') +
            ' failed. Take 1 stress to retry? Keep all original costs and the new result.',
        }),
      (_s, req, kept) =>
        take(self, { kind: 'bonus', label: 'Unstable field · spend two points', req, kept }),
    )
    if (index !== rows.length) throw Error('Unexpected additional spell responses.')
    return { result, rolls, areaReview }
  } catch (e) {
    if (e !== wait) throw e
    return { step: wait.step, rolls, areaReview }
  }
}

export function spellFlow({ fieldFor, save, verify, card }) {
  const view = (title, outcome, lines = []) => card({ title, outcome, lines })
  const current = (series) => {
    const author =
      game.users?.get(series.author) ?? (series.author === game.user.id ? game.user : undefined)
    if (!author) throw Error('Spell initiator is unavailable.')
    const field = fieldFor(series, author)
    if (!owner(field.get(field.self), author) || stamp(field) !== series.stamp)
      throw Error('Spell participants, ownership or positions changed. Start again.')
    return { field, author }
  }
  const close = (msg, key, content) => msg.update({ content, ['flags.' + id + '.-=' + key]: null })
  const issued = (msg) => flag(msg, 'spellAsk')
  const replyFor = (ask) =>
    messages().find(
      (x) => x.author?.id === ask.step.player && flag(x, 'spellReply')?.ref === ask.ref,
    )
  async function issue(series, step, field) {
    const user = game.users.get(step.player)
    if (!user) throw Error('No owner available for this response.')
    const ref = foundry.utils.randomID()
    const title = 'Spell response · ' + field.r.names[step.pc]
    const content = view(title, step.label, [
      user.name + ' · ' + (step.formula ?? 'Decision required'),
      'No changes applied yet.',
    ])
    // The order and accepted responses stay with the GM. Send the player only their next step.
    const queue = await chat().create({
      content: view('Pending spell', title, [step.label]),
      whisper: [game.user.id],
      flags: { [id]: { spellQueue: JSON.stringify({ series, step, ref }) } },
    })
    if (!queue) throw Error('Unable to save spell review.')
    try {
      const actor = field.get(step.pc)
      const ask = {
        queue: queue.id,
        ref,
        step,
        actor: uuid(actor),
        time: actor._stats?.modifiedTime,
        combat: field.doc?.id,
        revision: field.f.revision,
      }
      if (
        !(await chat().create({
          content,
          whisper: [...new Set([user.id, game.user.id])],
          flags: { [id]: { spellAsk: ask } },
        }))
      )
        throw Error('Unable to request spell response.')
    } catch (e) {
      await close(queue, 'spellQueue', 'Request failed.')
      throw e
    }
  }
  // A foretelling never enters a player request, chat message or shared roll.
  async function foretell(field, a, m) {
    if (!game.user.isGM) throw Error('GM only.')
    const caster = field.r.pc[field.self]
    if (caster?.focus.id !== 'necromancy') throw Error('Requires Necromancy.')
    const left = remainingQuestions(caster)
    const answered = await dialog().confirm({
      window: { title: 'Necromancy · GM only' },
      content:
        '<p>' +
        left +
        (left === 1 ? ' question remains.' : ' questions remain.') +
        (caster.questionsLeft
          ? ''
          : ' Older ritual. Check any earlier answers against your notes and end the spell when due.') +
        ' Decide the answer privately before rolling Power. Silence spends no question.</p>',
      yes: { label: 'Answer and roll Power' },
      no: { label: 'Silence' },
      rejectClose: false,
    })
    if (!answered) return
    verify(field, a, game.user)
    const result = await weave(field, field.self, m, async (n) =>
      values(await new foundry.dice.Roll(n + 'd100').evaluate({ allowInteractive: false })),
    )
    verify(field, a, game.user)
    await save(field, a, { ...result, outcome: 'Question answered', lines: [] }, game.user)
    await dialog().prompt({
      window: { title: 'Foretelling · GM only' },
      content: card(result),
      ok: { label: 'Done' },
      rejectClose: false,
    })
  }
  async function start(field, a, m, mode = 'public') {
    if (m.action === 'prophecy') return foretell(field, a, m)
    if (
      game.user.isGM &&
      messages().some((msg) => {
        const pending = flag(msg, 'spellQueue')
        if (!pending || !msg.author?.isGM || typeof pending !== 'string') return false
        const { series } = JSON.parse(pending)
        return (
          series.caster === uuid(a) &&
          series.stamp === stamp(field) &&
          series.m.action === m.action &&
          series.m.id === m.id &&
          series.m.index === m.index
        )
      })
    )
      throw Error('Review or cancel the pending spell request in chat first.')
    const series = {
      self: field.self,
      author: game.user.id,
      caster: uuid(a),
      combat: field.doc?.id ?? '',
      revision: field.f.revision,
      stamp: stamp(field),
      m,
      rows: [],
    }
    const { result, step, rolls, areaReview } = await evaluate(field, game.user, series, true)
    verify(field, a, game.user)
    const ask =
      !game.user.isGM &&
      (step ||
        areaReview ||
        result.approach ||
        field.combat ||
        sharedCounter(m) ||
        (m.choices?.spend?.blend && m.choices.partner && m.choices.partner !== field.self) ||
        Object.keys(result.changes).some((k) => k !== field.self))
    const summary = result
      ? card(result)
      : view(a.name + ' · ' + m.id, 'Awaiting GM · response needed', [step.label])
    const data = {
      speaker: chat().getSpeaker({ actor: a, token: a.token }),
      content: result ? card(result, !!ask) : summary,
    }
    if (ask) {
      data.flags = { [id]: { casting: { ...series, summary } } }
    }
    if (!(await postRoll(rolls, data, mode))) throw Error('Unable to post the spell.')
    if (ask) return ui.notifications.info('Waiting for GM review.')
    if (step) return issue(series, step, field)
    return save(field, a, result, game.user)
  }
  async function respond(message, decline = false) {
    const ask = issued(message)
    if (!message.author?.isGM || !ask || ask.step.player !== game.user.id || replyFor(ask))
      throw Error('Expired spell request.')
    const actor = await fromUuid(ask.actor)
    if (!actor || !owner(actor, game.user)) throw Error('Check ownership of the requested soldier.')
    if (
      actor._stats?.modifiedTime !== ask.time ||
      (ask.combat &&
        game.combats.get(ask.combat)?.getFlag(id, 'skirmish')?.revision !== ask.revision)
    )
      throw Error('Spell target changed. Ask the GM to cancel this request.')
    const { roll, answer } = decline ? {} : await answerStep(ask.step, actor)
    if (!same(issued(message), ask) || replyFor(ask)) throw Error('Already answered or closed.')
    const content = view(actor.name, decline ? 'Declined' : ask.step.label, [
      roll
        ? values(roll).join(' / ')
        : typeof answer === 'boolean'
          ? answer
            ? 'Yes'
            : 'No'
          : 'Awaiting GM review',
    ])
    if (
      !(await postRoll(
        roll ? [roll] : [],
        {
          content,
          speaker: chat().getSpeaker({ actor }),
          flags: { [id]: { spellReply: { ref: ask.ref, request: message.id, decline, answer } } },
        },
        'public',
      ))
    )
      throw Error('Unable to post response.')
  }
  async function cancel(request) {
    const ask = issued(request)
    if (!game.user.isGM || !request.author?.isGM || !ask) throw Error('Expired request.')
    const queue = game.messages.get(ask.queue)
    if (flag(queue, 'spellQueue')) await close(queue, 'spellQueue', 'Spell cancelled.')
    const reply = replyFor(ask)
    await close(request, 'spellAsk', 'Spell cancelled. No changes applied.')
    if (reply && flag(reply, 'spellReply')?.request === request.id)
      await close(
        reply,
        'spellReply',
        flag(reply, 'spellReply').decline
          ? 'Response declined. Spell cancelled.'
          : 'Spell cancelled. No changes applied.',
      )
  }
  async function review(message) {
    if (
      !game.user.isGM ||
      message.blind ||
      message.whisper.length ||
      !message.author ||
      (game.users?.activeGM && !game.user.isActiveGM)
    )
      throw Error('The active GM must review a public response.')
    const reply = flag(message, 'spellReply')
    let series, author, field, request, queue
    if (reply) {
      request = game.messages.get(reply.request)
      const ask = issued(request)
      queue = game.messages.get(ask?.queue)
      const saved = JSON.parse(flag(queue, 'spellQueue') || 'null')
      if (
        !request?.author?.isGM ||
        !queue?.author?.isGM ||
        !saved ||
        saved.ref !== reply.ref ||
        ask.ref !== reply.ref ||
        !same(ask.step, saved.step) ||
        message.author.id !== saved.step.player ||
        replyFor(ask) !== message
      )
        throw Error('This spell response expired or was already reviewed.')
      if (reply.decline) return cancel(request)
      series = saved.series
      ;({ field, author } = current(series))
      if (message.rolls.length !== Number(saved.step.kind === 'roll'))
        throw Error('Unexpected spell dice.')
      const value = validate(saved.step, reply.answer, message.rolls[0])
      series.rows.push({ step: saved.step, value })
    } else {
      const original = flag(message, 'casting')
      if (!original || message.author.isGM || original.author !== message.author.id)
        throw Error('Expired spell request.')
      author = message.author
      if (!Array.isArray(original.rows))
        throw Error('Start this spell again using the current version.')
      series = clean(original)
      field = fieldFor(series, author)
      const a = field.get(field.self)
      if (!owner(a, author) || a.type !== 'soldier' || stamp(field) !== series.stamp)
        throw Error('Spell no longer current.')
      let i = 0
      for (const row of series.rows) {
        if (
          row.step.gm ||
          row.step.player !== (author.id ?? '') ||
          !owner(field.get(row.step.pc), author)
        )
          throw Error('Only the requested player may answer.')
        row.value = validate(
          row.step,
          row.value,
          row.step.kind === 'roll' ? message.rolls[i++] : undefined,
        )
      }
      if (i !== message.rolls.length) throw Error('Unexpected spell rolls.')
    }
    const { result, step, areaReview } = await evaluate(field, author, series)
    const content = result
      ? card(result)
      : view('Request next response', field.r.names[step.pc], [step.label])
    if (!reply && result && content !== series.summary) throw Error('The spell result changed.')
    // Validate the original request first. Keep the GM's additional recipients
    // out of the public card, and replay only the already verified choices.
    let applied = result,
      reviewer = author
    if (result && !field.combat && !author.isGM && sharedCounter(series.m)) {
      field = fieldFor(series, game.user)
      reviewer = game.user
      applied = (await evaluate(field, author, series)).result
      if (!applied) throw Error('Review the spell again with the GM.')
    }
    if (
      !(await dialog().confirm({
        window: { title: result ? 'Apply spell and costs?' : 'Request spell response?' },
        content:
          (areaReview ? view('Confirm spell area', areaReview) : '') +
          (applied !== result ? card(applied) : content),
        yes: { label: result ? 'Apply spell' : 'Request response' },
      }))
    )
      return
    verify(field, field.get(field.self), reviewer)
    if (queue && !flag(queue, 'spellQueue')) throw Error('Spell already closed.')
    if (step) await issue(series, step, field)
    else await save(field, field.get(field.self), applied, reviewer)
    if (queue) await close(queue, 'spellQueue', 'Response reviewed.')
    if (request) await close(request, 'spellAsk', 'Response reviewed.')
    await close(message, reply ? 'spellReply' : 'casting', content)
  }
  function requests(message, offer) {
    const ask = issued(message)
    if (ask && message.author?.isGM) {
      if (ask.step.player === game.user.id && !replyFor(ask)) {
        offer(ask.step.formula ? 'Roll ' + ask.step.formula : 'Respond', () => respond(message))
        offer('Decline spell request', () => respond(message, true))
      }
      if (game.user.isGM) offer('Cancel spell', () => cancel(message))
      return true
    }
    if (game.user.isGM && (flag(message, 'casting') || flag(message, 'spellReply'))) {
      offer('Review spell', () => review(message), true)
      return true
    }
    return false
  }
  return { start, requests }
}
