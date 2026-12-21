import { kinds, options, draft, money, summary, requiresOutcome, canClose, failureChoices } from './cases.mjs'
import { watch } from './watch.mjs'

export const esc = value => String(value ?? '').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]))
const paths = {
  plus:'M12 5v14M5 12h14',
  play:'M8 4.5 19 12 8 19.5Z',
  arrow:'M5 12h14m-6-6 6 6-6 6',
  back:'M19 12H5m6-6-6 6 6 6',
  refund:'M3 10a9 9 0 1 1 2 8M3 4v6h6m5-2h-2a2 2 0 0 0 0 4 2 2 0 0 1 0 4h-2m2-10v2m0 8v2',
  duplicate:'M3 4h14v11H3zM3 8h14M7 18v2h14V9h-1',
  cancel:'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16m-10 3 4 5m-4 0 4-5',
  delivery:'M12 2 2 7v10l10 5 10-5V7ZM2 7l10 5 10-5m-10 5v10M7 4.5l10 5',
  record:'M5 21V3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2-3 2ZM9 9h6m-6 5h4',
  passport:'M6 3h12a2 2 0 0 1 2 2v16H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm-2 15h16M8 10h8m-4-4a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0 0q-3 4 0 8 3-4 0-8Z',
  restart:'M4 10a8.4 8.4 0 1 1 1 7M4 4v6h6',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0Zm-9-5v5l3 2',
  folder:'M3 6a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM3 11h18',
  more:'M5 12h.1M12 12h.1M19 12h.1',
  tick:'M4 12l5 5L20 6', close:'M5 5l14 14M5 19 19 5',
  shield:'M12 2 3 6v6q0 6 9 10 9-4 9-10V6ZM8 11l3 3 5-5'
}
export const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]}"/></svg>`
export const button = (route,text,cls='secondary',symbol='') => `<button type="button" class="${cls}" data-go="${route}">${symbol?icon(symbol):''}${text}</button>`
export const submit = text => `<button type="submit" class="primary">${text}${icon('arrow')}</button>`
export const errors = '<p class="error" role="alert"></p>'
const alert = '<p class="hint">Keep it anonymous. Leave out contact details, passwords, codes and account information. Use $ for prices.</p>'
const names = {draft:'Ready to review',approved:'Approved locally',waiting:'Waiting for reply',offer:'Offer to review',denied:'Request denied',promised:'Refund promised',partial:'Credit to verify',final:'Partially refunded',verify:'Ready to verify',closed:'Verified & closed',stopped:'Stopped unresolved'}
export function stage(c) {
  if (c.closed) return c.legacyClosure ? 'Previously closed' : names[c.phase]
  if (c.failed) return c.reopened?'Case reopened':'Resolution failed'
  if (canClose(c)) return 'Ready to verify'
  if (c.phase==='approved' && !c.approved) return 'Review updated draft'
  if (c.demo || ['offer','denied'].includes(c.phase)) return names[c.phase]
  if (summary(c).received) return summary(c).remaining ? 'Partially refunded' : 'Verify outcome'
  if (c.provisional) return 'Temporary credit'
  if (c.kind==='cancel' && c.confirmed && !c.verifiedCycle) return 'Check next bill'
  if (c.promised) return 'Refund promised'
  if (c.promiseLabel) return 'Outcome promised'
  if (c.filed) return 'Dispute filed'
  return names[c.phase]
}
const dateLabel = time => new Date(time).toLocaleDateString('en-US',{month:'short', day:'numeric',year:'numeric'})
export const today = () => {
  const d = new Date()
  return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10)
}
function due(c) {
  if (c.closed) return ''
  const pendingOutcome = requiresOutcome(c) && !c.confirmed
  const when = [(pendingOutcome || summary(c).unkept) && c.due,
    c.kind==='cancel' && c.confirmed && !c.verifiedCycle && c.cycleDue].filter(Boolean).sort()[0]
  const check = when && !canClose(c) ? `<span class="due">${watch(c,today()).late?'Check overdue':'Check'} · ${dateLabel(when+'T12:00:00')}</span>` : ''
  return check + (c.reminder ? `<span class="due">Follow up ${c.reminder < today() ? 'overdue · ' : ''}${dateLabel(c.reminder+'T12:00:00')}</span>` : '')
}
const back = button('home','All cases','plain','back')
const caseIcon = c => icon(paths[c.kind]?c.kind:'record')
function status(c) {
  const verified = c.closed && c.phase==='closed' && !c.legacyClosure
  return `<span class="pill${verified?' verified':c.failed?' failed':''}">${verified?icon('tick'):''}${stage(c)}</span>${due(c)}`
}
function postedTotal(c) {
  if (!c.requested) return ''
  const {received} = summary(c)
  return `${money(received)} / ${money(c.requested)}<small>Posted / Requested</small>`
}
export function home(items,demo) {
  const showHero = !items.length
  return `${showHero ? `<section class="hero">
    <div>
      <div class="eyebrow"><i></i> Personal customer advocacy</div>
      <h1>They have agents.<br><em>Now you do too.</em></h1>
      <p>Get a clear request in writing, follow up on promises and track every dollar until it lands.</p>
      <div class="actions">${button('new','Start a case','primary','plus')}${button('demo','Try the demo','outline','play')}</div>
    </div>
    <img src="./receipt.svg" alt="">
  </section>` : `<section class="case-head"><div><p class="eyebrow">Reclaim</p><h1>My cases</h1></div>
     <div class="actions">${button('new','Start a case','primary','plus')}${button('demo',demo?'Resume demo':'Try the demo','secondary','play')}${button('import','Import passport','plain','passport')}</div></section>
    <section aria-label="Saved cases" class="sheet list">${items.map(([id,c]) => `<button class="row" data-go="case:${id}">
      <span class="symbol">${caseIcon(c)}</span>
      <span><strong>${esc(c.merchant)}</strong><small>${c.demo?'Controlled demo · ':''}${kinds[c.kind][0]}</small></span>
      <span class="row-status">${status(c)}</span>
      <span class="row-total">${postedTotal(c)}</span>${icon('arrow')}</button>`).join('')}</section>`}
    <section class="starts">
      <div class="heading"><h2>${showHero?'What needs fixing?':'New case'}</h2>${button('new','All case types '+icon('arrow'),'plain')}</div>
      <div class="choices">${[['refund','Refund'],['duplicate','Duplicate charge'],['cancel','Cancellation'],['delivery','Missing order']].map(([k,l])=>`<button data-go="new:${k}"><span class="symbol">${icon(k)}</span>${l}</button>`).join('')}</div>
    </section>
    ${showHero?`<div class="passport-entry">Have a saved Advocacy Passport? ${button('import','Import passport','plain','passport')}</div>`:''}
    <div class="safety-strip">${icon('shield')}<span>Lost card or a payment you don’t recognize?</span>${button('urgent','Get help now '+icon('arrow'),'plain')}</div>`
}

const choices = (all,selected) => Object.entries(all).map(([k,v])=>`<option value="${k}" ${k===selected?'selected':''}>${Array.isArray(v)?v[0]:v}</option>`).join('')
export const field = (name,label,max=60,value='',placeholder='',required=true) =>
  `<label>${label}<input name="${name}" value="${esc(value)}" maxlength="${max}" placeholder="${esc(placeholder)}" ${required?'required':''}></label>`
export const dollars = (name,label,required=true,value='') =>
  `<label>${label}<span class="dollars"><span>$</span><input name="${name}" inputmode="decimal" maxlength="9" placeholder="0.00" value="${esc(value)}" ${required?'required':''}></span></label>`
export const evidenceLabel = (value='',required=true) => field('label','Evidence label'+(required?'':' (optional)'),45,value,'e.g. First statement',required) + '<small>Use a unique nickname in words only. Keep the actual record and identifiers with you.</small>'
export const check = (name,label,checked=false,required=false) => `<label class="check"><input type="checkbox" name="${name}" ${checked?'checked':''} ${required?'required':''}><span>${label}</span></label>`
const steps = (current,count) => `<span class="steps" aria-hidden="true">${Array.from({length:count},(_,i)=>i<current?'<i class="filled"></i>':'<i></i>').join('')}</span>`
export function intake(d,terms=false) {
  return `<div class="narrow">
    ${terms?button('intake','Back to situation','plain','back'):back}
    <div class="sheet form-sheet">
    <p class="eyebrow">New case &nbsp; / &nbsp; ${terms?'2 of 2':'1 of 2'}${steps(terms?2:1,2)}</p>
    <h1>${terms?'Set your terms':'What happened?'}</h1>
    <form id="${terms?'terms':'intake'}" autocomplete="off">
      ${terms?`
      <p class="hint context">${caseIcon(d)}<span>${esc(d.merchant)} · ${kinds[d.kind][0]}</span></p>
      ${field('goal','What would make this right?',160,d.goal,'e.g. Refund the extra charge')}
      <div class="double">${dollars('amount','Amount requested (USD)',false,d.amount)}${dollars('minimum','Lowest offer to consider',false,d.minimum)}</div>
      <small>${['refund','duplicate','price'].includes(d.kind)?'Enter the amount you’re seeking. The minimum is optional.':'Leave both blank for a noncash request.'} A lower offer will never close the case.</small>
      <label>Alternatives you would consider<select name="alternative">${choices(options,d.alternative)}</select></label>
      ${evidenceLabel(d.label,false)}
      ${check('disclose','Include my evidence labels in the letter. Files are never included.',d.disclose)}
      ${check('escalate','Allow drafting a supervisor request if needed. I decide whether to send it.',d.escalate)}
      ${check('consent','Use the business name, issue, requested outcome and amount to prepare a draft. Save this case in this browser. I will approve any handoff myself.',false,true)}
      ${errors}<div class="actions">${submit('Prepare my draft')}${button('home','Discard','plain')}</div>
      `:`
      <p class="hint context">${icon('shield')}<span>Card lost, stolen or used without your permission? ${button('urgent','Contact your bank first','inline')}</span></p>
      ${field('merchant','Business or bank',60,d.merchant,'e.g. Northline Market')}
      <label>Describe the issue<textarea name="story" rows="4" maxlength="420" placeholder="I was charged twice for one order…" required>${esc(d.story)}</textarea></label>
      ${alert}
      <label>Case type<select name="kind"><option value="">Suggest from my description</option>${choices(kinds,d.kind)}</select></label>
      <small id="suggestion" aria-live="polite"></small>
      <label>Does this involve a missing card, possible fraud or a payment you don’t recognize?
        <select name="safety">
          <option value="">Choose before continuing</option>
          <option value="urgent">Yes or unsure · Show bank help</option>
          <option value="routine">No · Continue with my case</option>
        </select>
      </label>
      ${errors}<div class="actions">${submit('Set my terms')}${button('home','Discard','plain')}</div>`}
    </form></div></div>`
}
const letter = text => `<div class="letter" tabindex="0">${esc(text)}</div>`
function demoStep(c){
  const next = {
    draft:['Review your request',letter(draft(c)), 'send', 'Approve & simulate'],
    offer:['An $80 store credit?',`<blockquote>“We can offer $80 toward a future purchase.”<cite>Northline Market · Simulated reply</cite></blockquote><p>That’s $48 short and outside your terms. Ask for the full refund to your original payment method.</p>`,'counter','Counter at $128'],
    promised:['Promised, still unpaid',`<blockquote>“We’ll refund the duplicate $128 to your original payment method.”<cite>Northline Market · Simulated reply</cite></blockquote><p>A promise doesn’t reduce your balance. Check the simulated statement for permanent credits.</p>`,'check','Check the statement'],
    partial:['Only $80 is permanent','<p>Your first statement reverses the temporary $128 credit and shows a permanent $80 refund. Recording the posted credit will clear the temporary one.</p><div class="statement"><span>First statement · Posted</span><b>+$80.00</b></div>','partial','Record $80 posted'],
    final:['$48 still outstanding','<p>The first payment left this case open. The next statement shows a second, permanent refund. Check the reference and amount before recording it.</p><div class="statement"><span>Final statement · Posted</span><b>+$48.00</b></div>','final','Record final $48'],
    verify:['Every dollar accounted for','<p>Both statement entries are permanent. $80 + $48 matches the full $128 request. Review the evidence below, then confirm the outcome.</p>','close','Verify & close']
  }[c.phase]
  const current = ['draft','offer','promised','partial','final','verify'].indexOf(c.phase)+1
  return `<div class="eyebrow">Controlled demo · ${current} of 6${steps(current,6)}</div>
    <h2>${next[0]}</h2>${next[1]}<div class="actions">${button('act:'+next[2],next[3]+' '+icon('arrow'),'primary')}</div>`
}
function liveStep(c) {
  if (canClose(c)) return `<h2>Verify the outcome</h2><p>Your records match your request. Make one last check of the evidence before closing.</p>${button('confirm:close','Verify & close','primary')}`
  if (c.phase==='draft' || (c.phase==='approved' && !c.approved)) return `<h2>Review your ${c.mode==='initial'?'request':c.mode==='follow' || c.mode==='recovery'?'follow-up':c.mode==='counter'?'counterproposal':'supervisor request'}</h2>
    ${c.phase==='approved'?'<p>This wording changed since your last approval. Review the new text before sharing.</p>':''}
    ${letter(draft(c))}<p class="hint">Approval unlocks copying or opening your email app. You decide who receives this text. Nothing is sent automatically.</p>
    <div class="actions">${button('act:approve','Approve this text','primary','tick')}${c.failed && c.escalate && c.mode!=='escalate'?button('act:escalate','Draft supervisor request'):''}</div>`
  if (c.phase==='approved') return `<h2>Approved by you</h2>${letter(c.approved)}
    <p class="hint">Copying puts this text on your clipboard, which may sync across devices. Email hands it to your mail app. Check the recipient yourself before sending.</p>
    <div class="actions">${button('copy','Copy letter','primary')}<a class="secondary" href="mailto:?subject=${encodeURIComponent('Request for review')}&amp;body=${encodeURIComponent(c.approved)}">Open email app</a></div>
    ${button('confirm:sent','I sent this request myself','plain','tick')}`
  const response = c.phase==='offer' || c.phase==='denied'
  return `<h2>${response?names[c.phase]:'Follow up on your request'}</h2>
    ${response?`<blockquote>${esc(c.reply)}</blockquote>${c.phase==='offer' ? `<p>${c.offer?money(c.offer)+' additional offer. '+money(c.offerBase)+' already posted when offered. Combined value ' + money(c.offerBase+c.offer)+'. ':''}${c.offerBase+c.offer<c.minimum?'Below your minimum. ':''}Reclaim hasn’t accepted anything. Only record what you can verify.</p>` : '<p>You can ask for a written review, add evidence or stop without a resolution.</p>'}`:'<p>Keep any reply and check your statement. Record promises separately from permanent refunds.</p>'}
    <div class="actions">${button('act:follow',c.phase==='offer'?'Draft a counter':'Draft follow-up','primary')}${c.escalate?button('act:escalate','Ask a supervisor'):''}</div>`
}
function tracker(c){
  if (!c.requested) return `<div class="tracker"><span class="eyebrow">Requested outcome</span><h2>${esc(c.goal)}</h2><p>${c.confirmed?(c.kind==='cancel' && !c.verifiedCycle?'Cancellation confirmed · Next bill unchecked':'Verified by you'):'Awaiting confirmation'}</p></div>`
  const t = summary(c)
  const amount = money(t.remaining||t.received)
  return `<div class="tracker">
    ${amount.length<=6?`<svg class="coin" viewBox="0 0 80 80" aria-hidden="true">
      <circle cx="40" cy="40" r="36" stroke-dasharray="1 6" opacity=".6"/>
      <circle cx="40" cy="40" r="28" fill="#ffdb9114"/><circle cx="40" cy="40" r="24" opacity=".5" stroke-width="1"/>
      <path stroke-width="3" d="${t.remaining?'M40 24v32m8-25c-10-6-21 2-14 7 4 3 14 1 14 8 0 6-12 7-16 3':'M28 40l8 8 16-17'}"/>
    </svg>`:''}
    <span class="eyebrow">${t.remaining?'Still outstanding':'Verified posted'}</span>
    <div class="balance">${amount}</div>
    <progress value="${t.received}" max="${c.requested}" aria-label="Permanent refund progress" aria-valuetext="${money(t.received)} of ${money(c.requested)} posted"></progress>
    <dl>${[['Requested',c.requested],['Promised',c.promised],['Temporary',c.provisional],['Posted',t.received]].map(([l,v])=>`<div><dt>${l}</dt><dd>${money(v)}</dd></div>`).join('')}</dl>
    <small>Only permanent credits count toward the refund. ${t.unkept?money(t.unkept)+' of the promise remains unpaid. ':''}${c.provisional?'Clear any temporary amount after checking your statement.':''}</small>
  </div>`
}
export function calendarForm(c) {
  const min=today()
  const date=[c.reminder,c.due,c.cycleDue].filter(d=>d && d>=min && d<='2100-12-31').sort()[0] || min
  return `<form id="calendar">
    <p>Create a private all-day event titled “Review a follow-up”. The file includes the date, a random event ID and generic text only. No case details are included.</p>
    <label>Check on<input required type="date" name="date" min="${min}" max="2100-12-31" value="${esc(date)}"></label>
    <p>Import the file yourself and set an alert in your calendar. Import once to avoid duplicates. Changes and deletion here won’t affect that copy or your case reminder.</p>
    ${errors}<div class="actions">${submit('Download calendar file')}${button('dismiss','Cancel','plain')}</div>
  </form>`
}
function resolution(c) {
  const w = watch(c,today())
  const choices = failureChoices(c)
  const mixed = choices.some(([reason])=>reason==='reversed') && choices.length>1
  const evidence = [
    c.promiseLabel && ['Promise',c.promiseOutcome+' · '+c.promiseLabel],
    c.due && ['Due',dateLabel(c.due+'T12:00:00')],
    c.confirmed && [{cancel:'Cancellation',warranty:'Delivery'}[c.kind] || 'Outcome',c.confirmed],
    c.kind==='cancel' && c.confirmed && ['Next bill',c.verifiedCycle?'No charge · '+c.verifiedCycle:c.cycleDue ? dateLabel(c.cycleDue+'T12:00:00'):'Check your statement'],
    c.failed && ['Failure evidence',c.failureLabel]
  ].filter(Boolean)
  return `<section class="resolution ${c.failed || w.late?'attention':''}" aria-label="Resolution Watch">
    <div class="eyebrow">${icon('shield')} Resolution Watch</div>
    <h3>${esc(w.state)}</h3>
    <p>${esc(w.reason)}</p>
    ${evidence.length?`<dl>${evidence.map(([name,value])=>`<div><dt>${name}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`:''}
    ${choices.length?`<div class="actions">${button('record:failure',c.closed?'Reopen case':'Report failed outcome','secondary')}${mixed?button('record:reversal','Record reversal','plain'):''}</div>`:''}
    <small>${c.demo?'Simulated updates only.':'Based on your entries when you open this page. No account monitoring.'}</small>
    ${!c.closed && !c.demo?`<div class="actions">${button('calendar','Calendar follow-up','secondary','clock')}</div>`:''}
  </section>`
}
export function desk(c) {
  const updates = [
    ...(c.requested?[['posted','Posted refund'],['promised','Promise'],['provisional','Temporary credit']]:[['promised','Promise']]),
    ...(c.kind==='bank' && !c.filed && !c.confirmed?[['filed','Dispute filed']]:[]),
    ...(requiresOutcome(c) && !c.confirmed?[['confirm',c.kind==='cancel'?'Cancellation confirmed':c.kind==='bank'?'Outcome verified':c.kind==='warranty'?'Warranty delivered':'Goal met']]:[]),
    ...(c.kind==='cancel' && c.confirmed && !c.verifiedCycle?[['cycle','Check next bill']]:[]),
    ['offer','Offer'],['denied','Denial'],['note','Note'],['remind','Reminder']
  ]
  const prominent = !c.demo && (c.closed || c.promiseLabel || c.failed || c.confirmed)
  const step = c.closed ? `<h2>${stage(c)}</h2>
      <p>${c.legacyClosure?'This earlier case closed before additional verification was recorded.':c.phase!=='closed'?'This case was stopped before resolution.':c.demo?'You recovered the full $128 in this simulation. The case stayed open until both permanent credits posted.':'You confirmed the outcome using your own records.'}</p>
      ${button('new','Start a case','primary','plus')}` : c.demo?demoStep(c):liveStep(c)
  return `<section class="desk">
    <div class="heading case-tools">${back}${button('passport','Advocacy Passport'+icon('passport'),'plain')}${c.demo?button('confirm:restart','Restart demo'+icon('restart'),'plain'):button('new','New case','plain','plus')}</div>
    ${c.demo?'<div class="demo-banner"><b>Controlled demo</b> · Fictional records. No real contact or money movement.</div>':''}
    <div class="case-head"><div><p class="eyebrow">${caseIcon(c)}${kinds[c.kind][0]}</p><h1>${esc(c.merchant)}</h1></div>
      <div class="case-status">${status(c)}</div></div>
    <div class="layout">
      <section class="sheet focus">${prominent?resolution(c):''}${step}</section>
      <aside>${tracker(c)}
        ${!c.closed && !c.demo?`<section class="sheet records"><h3>Record an update</h3><div class="actions">${updates.map(([type,title])=>button('record:'+type,title,'chip')).join('')}</div><p class="hint">You record changes yourself. Reclaim can’t check accounts or contact a business.</p></section>`:''}
      </aside>
      <div class="lower">
        ${prominent?'':`<div class="sheet">${resolution(c)}</div>`}
        <section class="sheet"><div class="heading"><h3>${icon('folder')}Evidence · ${c.proofs.length}</h3>${!c.demo && !c.closed?button('record:evidence','Add evidence','plain','plus'):''}</div>
          ${c.proofs.map(p=>`<div class="proof"><span>${esc(p.ref)}<small>${p.type}</small></span><span>${moneyFor(c,p.ref)}</span></div>`).join('')||'<p class="hint">Index receipts, statements or messages using short labels.</p>'}
          ${c.posted.length && !c.closed && !c.demo && c.proofs.find(p=>p.ref===c.posted.at(-1).reference)?.type==='Permanent credit'?button('confirm:undoCredit','Correct last credit · '+money(c.posted.at(-1).cents),'plain'):''}
        </section>
        <details class="sheet"><summary>Case details &amp; limits</summary>
          <p>${esc(c.story)}</p><p>${esc(c.goal)}</p><p>${options[c.alternative]} · ${c.minimum?'Minimum '+money(c.minimum):'No minimum set'}</p>
          <p>${c.disclose?'Evidence labels included':'Evidence labels private'} · ${c.escalate?'Supervisor drafts allowed':'No supervisor drafts'}</p>
          ${c.kind==='bank'?`<p>${c.filed?'Filing recorded':'Filing unverified'} · ${link('https://www.chase.com/personal/credit-cards/dispute','Chase card dispute guide')}</p>`:''}
          ${c.kind==='warranty'?link('https://consumer.ftc.gov/articles/warranties','FTC warranty guide'):''}
          ${requiresOutcome(c)?`<p>${c.confirmed?'Outcome verified by you':'Outcome unverified'}</p>`:''}
          ${c.approved && c.phase!=='approved' ? letter(c.approved):''}
        </details>
        <section class="sheet"><h3>${icon('clock')}Activity</h3><ol class="timeline">${c.activity.toReversed().map(e=>`<li>${esc(e.text)}<small>${dateLabel(e.date)}</small></li>`).join('')}</ol></section>
        <div class="actions">${!c.demo && !c.closed?button('confirm:stop','Stop unresolved','plain'):''}${button('confirm:delete','Delete case','plain danger')}</div>
      </div>
    </div></section>`
}
function moneyFor(c,ref) {
  const p = c.posted.find(item=>item.reference===ref)
  return p ? '+'+money(p.cents) : ''
}
const link = (url,label) => `<a target="_blank" rel="noopener noreferrer" href="${url}">${label} ↗</a>`
export const privacy = `<p>Cases and activity stay in this browser’s local storage until you delete them or clear site data. Anyone with access to this browser profile may read them. There’s no account, cloud backup or automatic sync.</p>
  <p>Use nicknames. Text checks can miss sensitive details. Never enter credentials, card or account details, codes or contact information. Images are reviewed in memory only. Keep your copies elsewhere.</p>
  <p>Reminders appear when you open Reclaim. External guides and sending email may require a connection. Your clipboard and email app have their own storage and sync settings.</p>
  ${button('confirm:clear','Delete all cases','plain danger')}`
export const emergency = `<div class="narrow">${back}<article class="sheet form-sheet">
   <p class="eyebrow">${icon('shield')}Card emergency · US</p><h1>Contact your bank now</h1>
   <p>If your card is missing or you suspect unauthorized use, use your bank’s official app or call the number on a trusted statement. Don’t wait for a merchant reply. Reclaim cannot lock cards or file reports.</p>
   <p>Never share your PIN, passwords or one-time codes here. Follow your bank’s instructions and keep their confirmation privately.</p>
   <h3>Official help</h3>
   <p>These links open external websites and require a connection.</p>
   <ul class="guides">
    <li>${link('https://www.chase.com/digital/resources/privacy-security/security/report-fraud','Chase')}</li>
    <li>${link('https://www.wellsfargo.com/privacy-security/fraud/report/','Wells Fargo')}</li>
    <li>${link('https://www.bankofamerica.com/customer-service/contact-us/privacy-security/','Bank of America')}</li>
    <li>${link('https://consumer.ftc.gov/articles/lost-or-stolen-credit-atm-and-debit-cards','FTC lost or stolen card guide')}</li>
   </ul><p>A billing mistake on a purchase you recognize can be handled separately as a billing case.</p>
   ${button('new:billing','Start a billing case','secondary')}</article></div>`

const recordTypes = {
  posted:['Record a permanent refund','Enter just this posted credit. Use a different evidence label for each statement entry.'],
  provisional:['Temporary credit','Enter the current total. Enter 0 once the temporary amount is gone. It never counts as a permanent refund.'],
  promised:['Record a promise','Enter the outcome and deadline the business agreed to. A promise does not count as delivery.'],
  cycle:['Check the next bill','Review the statement for the first billing cycle after cancellation. If you were charged again, use Report failed outcome instead.'],
  failure:['Report a failed outcome','Use a new record to explain what failed. This prepares a fresh follow-up for approval and keeps the previous history.'],
  filed:['Dispute filed','Only record a filing that you have already made directly with your bank.'],
  confirm:['Confirm the outcome','Use the written resolution to verify that your requested outcome took effect. A refund alone cannot confirm a cancellation.'],
  note:['Add a note','Describe what changed, using anonymous details.'],
  offer:['Record an offer','Enter only the additional amount proposed. Reclaim compares it plus any permanent credits already posted against your minimum. No offer is accepted.'],
  denied:['Record a denial','Keep the reason for the denial. No automatic escalation will occur.'],
  remind:['Follow-up date','You’ll see this date on your case when you open Reclaim. Clear the date to remove a reminder.'],
  evidence:['Add evidence','Use an anonymous label for your own record. You can review a redacted image before indexing it.']
}
function failureFields(c,onlyReversal) {
  const all = failureChoices(c)
  const entries = onlyReversal || all.length===1 ? all.filter(([reason])=>!onlyReversal || reason==='reversed') : all.filter(([reason])=>reason!=='reversed')
  const reversal = entries[0]?.[0]==='reversed'
  return `<label>What failed?<select name="reason">${choices(Object.fromEntries(entries))}</select></label>
    ${reversal?`<label>Original credit<select name="reverse">${c.posted.map(p=>`<option value="${esc(p.reference)}">${esc(p.reference)} · ${money(p.cents)}</option>`).join('')}</select></label>
    ${dollars('amount','Amount reversed (USD)')}`:''}`
}
export function record(type,c) {
  const onlyReversal = type==='reversal'
  if (onlyReversal) type='failure'
  let [title,info] = recordTypes[type]
  if (type==='failure' && c.closed) title='Reopen case'
  if (type==='promised' && c.requested) info+=' Enter the total promised including any permanent credits already posted.'
  if (type==='confirm' && c.kind==='warranty') {
    title='Verify warranty delivery'
    info='Check that the repair, replacement or other promised remedy has arrived and works. A shipping notice alone is insufficient.'
  }
  const notes = ['offer','denied','note'].includes(type)
  const consent = {
    posted:'I verified a permanent credit on my statement, separate from any temporary credit.',
    filed:'I verified the filing against my own record.',
    confirm:c.kind==='warranty'?'I received and verified the warranty remedy.':'I verified this outcome against my own record.',
    cycle:'I checked the next billing cycle and verified there was no repeat charge.',
    failure:'I checked this failure against new evidence. A missed date alone is insufficient.'
  }
  const hasAmount = ['posted','provisional','offer'].includes(type) || (type==='promised' && c.requested)
  return [title,`<form id="record" data-type="${type}" autocomplete="off"><p>${info}</p>
    ${hasAmount?dollars('amount',type==='offer'?'Additional amount (USD) · optional':'Amount (USD)',type!=='offer'):''}
    ${type==='failure'?failureFields(c,onlyReversal):''}
    ${type==='promised'?`${field('outcome','Promised outcome'+(c.requested?' (optional)':''),120,'',c.requested?'e.g. Refund to original payment method':'e.g. Deliver a replacement',!c.requested)}
      <label>Promise deadline (if known)<input type="date" name="due"></label>`:''}
    ${type==='confirm' && c.kind==='cancel'?'<label>Next billing date (if known)<input type="date" name="cycleDue"></label>':''}
    ${type==='remind' ? `<label>Reminder date<input type="date" name="date" value="${c.reminder}"></label>` : notes ? `<label>Your summary<textarea name="note" maxlength="260" rows="4" required></textarea></label>${alert}` : evidenceLabel()}
    ${type==='evidence'?`<label>Attach for review (optional)<input type="file" accept="image/jpeg,image/png" id="image"></label>
       <small>Redacted JPG or PNG, up to 3 MB. Only the label is saved. No file or filename is stored or shared.</small>
       <div id="preview" aria-live="polite"></div>`:''}
    ${consent[type]?check('checked',consent[type],false,true):''}
    ${errors}<div class="actions">${submit('Save update')}${button('dismiss','Cancel','plain')}</div></form>`]
}
export const confirms = {
  sent:['Record as sent?','Only continue if you sent this request yourself. Reclaim has not sent it.','Yes, I sent it'],
  close:['Close as verified?','Confirm that your own records show the requested outcome, including any permanent refunds. This ends reminders.','Confirm & close'],
  undoCredit:['Correct the last credit?','Remove the most recent permanent credit from your balance. The original entry and correction will remain in Activity. Record the correct credit after checking your statement.','Remove last credit'],
  stop:['Stop unresolved?','End reminders and keep this history. The case will remain unresolved.','Stop unresolved'],
  delete:['Delete this case?','Delete the local history and evidence labels permanently. Your original documents are unaffected.','Delete case'],
  clear:['Delete all local cases?','Erase all Reclaim cases and activity in this browser. This cannot be undone.','Delete all cases'],
  restart:['Restart this demo?','Reset the fictional case to its first step. Your other cases will stay intact.','Restart demo']
}
