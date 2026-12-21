import { reconcile, postOnce } from './ledger.mjs'

export const kinds = {
  refund: ['Refund or return', 'Please explain any return steps and when the refund will post.'],
  cancel: ['Cancellation', 'Please stop future renewals and confirm the effective date in writing.'],
  duplicate: ['Duplicate charge', 'Please compare the two charges and reverse the duplicate only.'],
  billing: ['Billing error', 'Please send an itemized correction and explain how the balance was calculated.'],
  delivery: ['Missing order', 'Please check the delivery record and explain what happened to the shipment.'],
  damage: ['Damaged item', 'Please confirm how to document the damage and arrange a return if needed.'],
  warranty: ['Warranty', 'Please assess the issue under the warranty and explain any coverage limits in writing.'],
  price: ['Price adjustment', 'Please review the difference between the price shown and the price paid.'],
  service: ['Service problem', 'Please compare what was delivered with what was agreed and explain how to fix it.'],
  bank: ['Bank or card dispute', 'Please review this transaction and confirm the status and next steps in writing.'],
  other: ['Something else', 'Please review the details below and confirm the next steps in writing.']
}
export const options = {
  original: 'Original payment method only',
  credit: 'I would consider store credit',
  exchange: 'I would consider a repair or replacement',
  none: 'No alternatives'
}
export const money = cents => (cents / 100).toLocaleString('en-US', {style:'currency',currency:'USD', minimumFractionDigits: cents % 100 ? 2 : 0})
function check(ok, message = 'That step is unavailable. Return to your case and try again.') {
  if (!ok) throw new Error(message)
}
export function cents(value, allowZero = false) {
  const input = String(value ?? '').trim() || (allowZero ? '0' : '')
  check(/^\d{1,6}(?:\.\d{1,2})?$/.test(input), 'Enter a dollar amount up to 999999.99 with at most two decimal places.')
  const [whole, part=''] = input.split('.')
  const n = Number(whole) * 100 + Number(part.padEnd(2,'0'))
  check(allowZero || n > 0, 'Enter an amount greater than zero.')
  return n
}

export function urgent(s) {
  // A duplicate or late charge alone is never a fraud signal.
  const text = s.normalize('NFKC').replace(/[\p{Cf}\p{Cc}]/gu,' ').replace(/\s+/g,' ')
    .replace(/\b(?:not|no|isn['’]t) (?:a )?fraud\b/gi,'')
    .replace(/\b(?:just|recently|suddenly|apparently|possibly|probably|actually|finally|also|only|now|already|yesterday|still|newly|never once) /gi,'')
    .replace(/\b(cards?|wallets?)['’]s been\b/gi,'$1 has been')
    .replace(/\b(cards?|wallets?)['’]s\b/gi,'$1 is')
    .replace(/\b(?:cannot|can['’]?t|couldn['’]?t|can not|unable to) (?:find|locate)\b/gi,'lost')
    .replace(/\b(?:visa|master ?card|american express|amex|discover|diners club|maestro)\b(?: (?:credit|debit|payment|bank))?(?: cards?)?/gi,'card')
    .replace(/\b(?:credit|debit|bank|atm|payment)[- ]cards?\b/gi,'card')
    .replace(/\s+/g,' ')
  return [
    /\b(?:card|wallet)s? (?:got |has |had |is |was |are |were )?(?:been )?(?:swiped|snatched|robbed|gone|disappeared|taken|used by someone|used without)\b/i,
    /\b(?:stolen|lost|took|misplaced|mislaid|snatched|stole|missing) (?:(?:my|all|a|the|new|our|both|of|credit|debit|bank|business|personal|physical|payment|atm|and|replacement) ){0,9}(?:cards?|wallets?)\b/i,
    /\b(?:unrecogni[sz]ed|unfamiliar|unknown|suspicious) (?:\w+ ){0,3}(?:charges?|transactions?|payments?|debits?|withdrawals?)\b/i,
    /\b(?:fraud(?:ulent)?|unauthori[sz]ed|identity theft|account takeover|compromised|hacked|scammed|card theft)\b/i,
    /\b(?:cards?|wallets?) (?:have been |has been |is |are |were |was |got |went |has gone |have gone )?(?:\w+ly )?(?:lost|missing|stolen|taken|cloned)\b/i,
    /\b(?:lost|stolen|missing|stole|misplaced|took) (?:(?:my|all|a|the|our|both|of|credit|debit|bank|payment|atm|and) ){0,8}(?:cards?|wallets?|bank details)\b/i,
    /\b(?:not (?:my|mine)|(?:didn['’]?t|did not|don['’]?t|do not|never) (?:make|made|recogni[sz]ed?|authori[sz]ed?|approved?)) (?:(?:that|this|the|a|an|these|any|those|my|credit|debit|card|bank|online|cash|direct|wire) ){0,5}(?:payments?|charges?|transactions?|purchases?|merchants?|withdrawals?|debits?|transfers?)\b/i,
    /\bsomeone (?:else )?(?:used|took) my (?:credit |debit |bank )?(?:cards?|wallets?|accounts?)\b/i,
    /\b(?:cards?|accounts?|payments?|charges?|debits?|withdrawals?|transactions?)\b.{0,50}\bwithout (?:my )?(?:permission|consent|authori[sz]ation)\b/i,
    /\b(?:charges?|purchases?|payments?|debits?|transactions?|withdrawals?) (?:that )?i (?:didn['’]?t|did not|don['’]?t|do not|never) (?:make|made|recogni[sz]ed?|authori[sz]ed?|approved?)\b/i
  ].some(pattern=>pattern.test(text))
}
export function suggest(text) {
  if (urgent(text)) return 'urgent'
  const match = [
    ['duplicate',/duplicate|twice|double.charg|two charges/i],
    ['cancel',/cancel|subscription|renewal|unsubscribe/i],
    ['bank',/dispute|chargeback|bank fee/i],
    ['warranty',/warrant/i],
    ['damage',/broken|damag|defect|crack/i],
    ['delivery',/missing|lost|not (?:arrive|deliver)|never (?:came|arrived|received|got)|package|shipment/i],
    ['price',/price|discount|sale/i],
    ['billing',/bill|overcharg|invoice|fee/i],
    ['service',/service|appointment/i],
    ['refund',/refund|return/i]
  ].find(([,re]) => re.test(text))
  return match?.[0] ?? 'other'
}

export function safeText(value, max = 100, required = true) {
  check(typeof value === 'string', 'Please enter plain text.')
  const s = value.normalize('NFKC').trim()
  check(!required || !!s, 'Complete all required fields.')
  check(s.length <= max, 'Shorten the text to ' + max + ' characters or fewer.')
  check(!urgent(s), 'Open the urgent card guide first. Do not enter sensitive details here.')
  // Pattern checks complement the user's redaction. Free text cannot guarantee anonymity.
  const forbidden = [
    /[\p{Cf}\p{Cc}]/u,
    /(?:\p{Nd}[\s.\-_/()#,:]*){6}/u,
    /(?<!\$)\b\d{3,5}\b(?!\.\d\d\b| dollars?\b)/i,
    /@|https?:|www\.|\b[a-z0-9_-]{24,}\b/i,
    /\b(?:cvv\d?|cvc\d?|pin|otp|pass\s*(?:words?|code|phrase)|credentials?|login|username|secret|recovery (?:key|phrase)|codes?|ssn|social security|security answer|api key|access token|swift|iban|cid)\b/i,
    /\b(?:routing|account (?:no\.?|number)|card (?:number|no\.?|ending)|confirmation number|verification number)\b/i
  ]
  check(!forbidden.some(pattern=>pattern.test(s.replace(/\n|\r/g,' '))),
    'Remove credentials, codes, contact details, links and private numbers. Write prices with a $ sign.')
  return s
}
function reference(value) {
  const s = safeText(value,45)
  check(/^[\p{L}][\p{L} .'-]*$/u.test(s), 'Use words only for evidence, like “Second statement.” Keep real identifiers outside Reclaim.')
  return s
}
const key = s => s.toLocaleLowerCase('en-US').replace(/[ .'-]/g, '')
function evidence(c, label, type, date) {
  const ref = reference(label)
  check(!c.proofs.some(p=>key(p.ref) === key(ref)), 'That evidence label is already in use. Choose a unique label for a different record.')
  c.proofs.push({ref, type, date})
  return ref
}
export function summary(c) {
  if (!c.requested) return { received:0, remaining:0, unkept:0, excess:0, closable:false }
  return reconcile({ requested:c.requested, promised:c.promised, provisional:c.provisional, posted:c.posted.map(p=>p.cents) })
}
const requiresOutcome = c => ['bank','cancel','warranty'].includes(c.kind) || !c.requested
function proofComplete(c) {
  return (!requiresOutcome(c) || !!c.confirmed) && (c.kind !== 'cancel' || !!c.verifiedCycle)
}
export function canClose(c) {
  const totals = summary(c)
  return !c.closed && (!c.requested || totals.closable) && !c.provisional &&
    !totals.excess && !totals.unkept && proofComplete(c) && !c.failed
}
export function draft(c) {
  const { received, remaining } = summary(c)
  const amount = remaining ? ' I am requesting ' + money(remaining) + (c.alternative === 'original' ? ' back to my original payment method.' : ' back.') : ''
  const opening = c.mode === 'escalate' ? 'Please have a supervisor review this unresolved request.' :
    c.mode === 'recovery' ? 'I’m following up because the expected resolution did not hold.' :
    c.mode === 'counter' ? 'Thank you for the proposal. Please reconsider my original request below.' :
    c.mode === 'follow' ? 'I’m following up on my earlier request.' : kinds[c.kind][1]
  const update = (received || c.mode !== 'initial') && c.requested
    ? '\n\nI have verified ' + money(received) + ' in permanent credits. The outstanding amount is ' + money(remaining) + '.' : ''
  let recovery = ''
  if (c.failed) {
    recovery = '\n\n' + issues[c.failureReason].letter
    if (c.promiseLabel) {
      const commitment = c.promised ? 'a total of ' + money(c.promised) : 'the agreed outcome'
      recovery += ' My records show a commitment to ' + commitment + (c.due ? ' by ' + c.due : '') + '.'
    }
    recovery += ' Please confirm the corrective action and a specific completion date.'
  }
  return 'Hello ' + c.merchant + ',\n\n' + opening + recovery + '\n\n' + c.story + '\n\n' + c.goal + amount + update +
    (c.disclose && c.proofs.length ? '\n\nI have the following records available on request: ' + c.proofs.map(p=>p.ref).join(', ') + '.' : '') +
    '\n\nPlease respond in writing. If you can’t fulfill this request, please explain why and outline the available review process.\n\nThank you.'
}

export const demoData = {
  merchant:'Northline Market', kind:'duplicate', story:'I made one purchase for a wool throw. My statement shows two identical charges, both posted.',
  goal:'Please refund the extra charge and confirm the correction.', amount:'128', alternative:'original',
  disclose:true, label:'Purchase receipt', minimum:'128', escalate:false
}
export function start(data, demo=false, now=Date.now()) {
  const d = demo ? demoData : data
  check(Object.hasOwn(kinds,d.kind) && Object.hasOwn(options,d.alternative))
  const requested = cents(d.amount,true)
  const minimum = cents(d.minimum,true)
  check(minimum <= requested, 'Your minimum cannot exceed the amount requested.')
  check(requested || !['duplicate','refund','price'].includes(d.kind), 'Enter the amount to recover for this type of case.')
  const c = {
    merchant:safeText(d.merchant,60), story:safeText(d.story,420), goal:safeText(d.goal,160),
    demo, kind:d.kind, requested, minimum, alternative:d.alternative, disclose:d.disclose === true, escalate:d.escalate === true,
    promised:0, provisional:0, posted:[], proofs:[], activity:[], reminder:'', phase:'draft', mode:'initial', closed:false,
    due:'', promiseLabel:'', promiseOutcome:'', cycleDue:'', verifiedCycle:'', failed:false, reopened:false
  }
  if (d.label) evidence(c,d.label,'Supporting record',now)
  if (demo) evidence(c,'Duplicate charges','Statement',now)
  c.activity.push({date:now, text:demo ? 'Fictional case opened.' : d.consent ? 'You allowed local storage and drafting. No contact authorized.' : 'Case created on this device.'})
  return c
}

const steps = {
  send: ['draft','offer','Simulated request approved. Northline offered $80 in store credit.'],
  counter: ['offer','promised','Simulated counter sent. Northline promised $128 to the original payment method.'],
  check: ['promised','partial','Simulated statement checked. Temporary $128 credit remains unverified.'],
  partial: ['partial','final','Temporary credit reversed. Verified $80 in permanent credits on the first statement.'],
  final: ['final','verify','Verified the remaining $48 on the final statement.']
}
function simulate(c, step, now) {
  check(Object.hasOwn(steps,step))
  const [from,to,text] = steps[step]
  check(c.phase === from)
  if (step === 'counter') {
    c.promised = c.requested
    c.promiseLabel = evidence(c,'Northline message','Simulated promise',now)
    c.promiseOutcome = 'Refund to the original payment method'
  }
  if (step === 'check') c.provisional = c.requested
  if (step === 'partial' || step === 'final') {
    c.provisional = 0
    const partial = step === 'partial'
    const ref = evidence(c,partial ? 'First statement' : 'Final statement','Permanent credit',now)
    c.posted = postOnce(c.posted,{reference:ref,cents:partial ? 8000 : 4800})
  }
  c.phase = to
  return text
}
function deadline(value) {
  if (value === '' || value === undefined) return ''
  check(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && value.slice(0,4)!=='0000' &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value, 'Choose a valid date.')
  return value
}
const issues = {
  missing: {name:'Refund did not arrive',letter:'I checked my latest statement. The promised refund has not posted in full.'},
  reversed: {name:'Posted refund reversed',letter:'A credit I had previously verified was reversed. Please trace the reversal and restore the missing funds.'},
  renewed: {name:'Renewal or charge after cancellation',letter:'The cancellation did not take effect as expected. Please stop further renewals and review the new charge.'},
  warranty: {name:'Warranty remedy failed or never arrived',letter:'The warranty remedy did not resolve the issue. Please arrange a working repair or replacement and provide delivery details.'},
  unmet: {name:'Outcome not delivered',letter:'I checked my records and the requested outcome has not taken effect.'}
}
export function failureChoices(c) {
  if (c.demo) return []
  const choices = []
  const {remaining, unkept} = summary(c)
  if (remaining && unkept) choices.push('missing')
  if (c.posted.length) choices.push('reversed')
  if (c.closed || c.confirmed || c.promiseLabel) {
    if (c.kind==='cancel') choices.push('renewed')
    else if (c.kind==='warranty') choices.push('warranty')
    else if (requiresOutcome(c) || (c.phase==='stopped' && remaining)) choices.push('unmet')
  }
  return choices.map(value=>[value,issues[value].name])
}
function recordFailure(c, action, now) {
  const {reason,label,reverse,amount} = action
  check(failureChoices(c).some(([value])=>value===reason), 'Choose a failure that matches the recorded resolution.')
  const ref = evidence(c,label,'Failure check',now)
  let detail = ''
  if (reason==='reversed') {
    const entry = c.posted.find(p=>p.reference===reverse)
    check(entry, 'Select the posted credit that was reversed.')
    const n = cents(amount)
    check(n <= entry.cents,'The reversal exceeds the selected credit.')
    entry.cents -= n
    c.proofs.find(p=>p.ref===entry.reference).type=entry.cents?'Credit partly reversed':'Credit reversed'
    c.posted = c.posted.filter(p=>p.cents>0)
    detail = ' · ' + money(n) + ' reversed from ' + reverse
  } else if (reason!=='missing') {
    delete c.confirmed
    c.verifiedCycle = ''
    c.cycleDue = ''
  }
  const title = c.closed ? 'Reopened' : 'Resolution failed'
  c.reopened ||= c.closed
  delete c.legacyClosure
  c.failed = true
  c.closed = false
  c.failureReason = reason
  c.failureLabel = ref
  c.mode = 'recovery'
  c.phase = 'draft'
  delete c.approved
  return title + ' · ' + issues[reason].name + detail + ' · ' + ref + '. New follow-up requires approval.'
}

function response(c, action, now, replay) {
  const { type, amount, label, note, date } = action
  if (['posted','filed','confirm','cycle','failure'].includes(type)) {
    check(action.checked === true, 'Verify this update against your own record first.')
  }
  if (type === 'approve') {
    check(c.phase === 'draft' || (c.phase === 'approved' && !c.approved))
    // A changed template after an update must not inherit authorization for older text.
    const generated = draft(c)
    c.phase = 'approved'
    if (action.snapshot !== generated) {
      delete c.approved
      return 'Draft wording changed since your last approval. Review it again before handoff.'
    }
    c.approved = generated
    return 'Draft approved locally. Nothing sent.'
  }
  if (type === 'sent') {
    check(c.phase === 'approved' && (replay || c.approved))
    c.phase = 'waiting'
    return 'You reported sending the approved request.'
  }
  if (type === 'follow' || type === 'escalate') {
    check((c.phase !== 'draft' || (c.failed && type==='escalate' && c.mode!=='escalate')) &&
      (type !== 'escalate' || c.escalate))
    c.mode = type === 'follow' && c.phase === 'offer' ? 'counter' : type
    c.phase = 'draft'
    delete c.approved
    if (c.mode === 'counter') return 'Counterproposal prepared for review.'
    return type === 'follow' ? 'New follow-up prepared for review.' : 'Supervisor request prepared for review.'
  }
  if (type === 'remind') {
    check(typeof date === 'string' && (!date || (/^\d{4}-\d{2}-\d{2}$/.test(date) && new Date(date).toISOString().slice(0,10) === date)), 'Choose a valid date.')
    c.reminder = date
    return date ? 'Follow-up set for ' + date + '.' : 'Reminder removed.'
  }
  if (type === 'evidence') {
    const ref = evidence(c,label,action.image ? 'Image reviewed · label only' : 'Supporting record',now)
    return 'Evidence indexed · ' + ref
  }
  if (type === 'note') return safeText(note,260)
  if (type === 'filed') {
    check(c.kind === 'bank' && !c.filed && !c.confirmed)
    c.filed = evidence(c,label,'Dispute filed',now)
    return 'You reported filing a dispute · ' + c.filed
  }
  if (type === 'confirm') {
    check(requiresOutcome(c) && !c.confirmed)
    if (c.kind==='cancel') c.cycleDue = deadline(action.cycleDue)
    const kind = c.kind==='warranty' ? 'Warranty delivery verified' : 'Outcome confirmed'
    c.confirmed = evidence(c,label,kind,now)
    const name = {cancel:'Cancellation',bank:'Dispute outcome',warranty:'Warranty delivery'}[c.kind] || 'Requested outcome'
    return name + ' verified by you · ' + c.confirmed + (c.cycleDue ? ' · Next bill ' + c.cycleDue : '')
  }
  if (type === 'cycle') {
    check(c.kind==='cancel' && c.confirmed && !c.verifiedCycle,'Confirm cancellation before checking the next billing cycle.')
    const day = new Date(now - new Date(now).getTimezoneOffset()*60000).toISOString().slice(0,10)
    const asOf = replay && action.checkedOn ? deadline(action.checkedOn) : day
    check(!c.cycleDue || asOf >= c.cycleDue, 'Wait for the next billing date before checking your statement.')
    c.verifiedCycle = evidence(c,label,'No repeat charge',now)
    return 'Next billing cycle checked by you · No repeat charge · ' + c.verifiedCycle
  }
  if (type === 'failure') return recordFailure(c,action,now)
  if (type === 'promised') {
    const n = c.requested ? cents(amount,true) : 0
    if (c.requested && !n && !action.outcome?.trim()) {
      check(c.promised, 'Enter a promised amount or a specific noncash outcome.')
      c.promised = 0
      c.due = c.promiseOutcome = c.promiseLabel = ''
      return 'Refund promise withdrawn · ' + evidence(c,label,'Promise withdrawn',now)
    }
    check(n<=c.requested, 'The total exceeds the request. Check your records.')
    c.due = deadline(action.due)
    c.promised = n
    c.promiseOutcome = safeText(action.outcome ?? '',120,false) || (n?'Refund':c.goal)
    c.promiseLabel = evidence(c,label,'Promise',now)
    return 'Promise recorded · ' + c.promiseOutcome + (c.requested ? ' · ' + money(n) : '') +
      (c.due?' by ' + c.due:'') + ' · ' + c.promiseLabel
  }
  if (type === 'offer' || type === 'denied') {
    c.phase = type
    delete c.approved
    c.reply = safeText(note,260)
    c.offer = type === 'offer' ? cents(amount,true) : 0
    c.offerBase = summary(c).received
    return (type === 'offer' ? 'Proposal' + (c.offer ? ' of an additional ' + money(c.offer) : '') + ' · ' : 'Denied · ') + c.reply
  }
  check(c.requested > 0)
  if (type === 'undoCredit') {
    const last = c.posted.pop()
    check(last, 'No permanent credit is available to correct.')
    check(c.proofs.find(p=>p.ref===last.reference)?.type==='Permanent credit', 'A credit with a recorded reversal cannot be removed as a typo.')
    c.proofs = c.proofs.filter(p=>p.ref !== last.reference)
    return 'You removed a mistaken entry of ' + money(last.cents) + ' · ' + last.reference
  }
  const n = cents(amount,type !== 'posted')
  if (type === 'posted') {
    const ref = reference(label)
    const previous = c.posted.find(p=>key(p.reference) === key(ref))
    if (previous) {
      check(previous.cents === n,'This credit label already has a different amount. Check your evidence.')
      return null
    }
    check(n <= summary(c).remaining, 'This would exceed your request. Check for a duplicate before recording a credit.')
    evidence(c,ref,'Permanent credit',now)
    c.posted = postOnce(c.posted,{reference:ref,cents:n})
    return 'You verified ' + money(n) + ' posted permanently · ' + ref
  }
  check(type === 'provisional')
  check(n <= c.requested, 'The total exceeds the request. Check your records.')
  check(n !== c[type],'That amount is already recorded.')
  const name = 'Current temporary credit'
  const ref = evidence(c,label,name,now)
  c[type] = n
  return name + ' updated to ' + money(n) + ' · ' + ref
}

export function apply(previous, action, now=Date.now()) {
  return transition(previous, action, now, false, false)
}

function transition(previous, action, now, replay, legacy) {
  const c = structuredClone(previous)
  check(!c.closed || (action.type==='failure' && !c.demo))
  let text
  if (action.type === 'close') {
    // Older journals allowed cancellation before a cycle check and monetary warranty closure
    // before delivery evidence. Preserve the historical action without claiming a new check.
    const oldRule = legacy && !c.failed && !c.provisional && (c.kind==='cancel' ? !!c.confirmed : c.kind==='warranty' && !!c.requested) &&
      (!c.requested || summary(c).closable)
    check(canClose(c) || oldRule, 'Verify the outcome and all permanent credits before closing.')
    if (!proofComplete(c)) c.legacyClosure=true
    c.closed = true
    c.phase = 'closed'
    c.reminder = ''
    text = c.legacyClosure ? 'Previously closed. Additional evidence not recorded.' : 'Verified and closed.'
  } else if (action.type === 'stop') {
    check(!c.demo)
    c.closed = true
    c.phase = 'stopped'
    c.reminder = ''
    text = 'Stopped by you without a resolution.'
  } else if (c.demo) {
    text = simulate(c, action.type, now)
  } else {
    text = response(c, action, now, replay)
  }
  if (text === null) return previous
  if (c.failed && !c.closed && proofComplete(c) && !c.provisional && (!c.requested || summary(c).closable)) {
    c.failed = false
    text += '. New evidence recorded. Verify before closing.'
  }
  const earlierApproval = replay && legacy && !c.failed &&
    ((action.type==='promised' && action.outcome === undefined) || (action.type==='confirm' && action.cycleDue === undefined))
  if (!earlierApproval && c.phase === 'approved' && ['posted','undoCredit','promised','confirm','cycle'].includes(action.type)) {
    c.phase = 'draft'
    delete c.approved
    text += '. Records changed. Review the revised draft before handoff.'
  }
  c.activity.push({text, date:now, type:action.type})
  return c
}

// The journal is replayed through the same validation and transition rules after every restart.
export function restore(journal) {
  check(Array.isArray(journal) && journal.length > 0)
  let c
  for (const [i, {data,time,demo}] of journal.entries()) {
    check(Number.isSafeInteger(time) && time >= 0 && time <= 8640000000000000)
    if (i===0) check(typeof demo === 'boolean')
    c = i === 0 ? start(data,demo,time) : transition(c,data,time,true,journal[0].data?.schema!==2)
  }
  return c
}
export { requiresOutcome }
