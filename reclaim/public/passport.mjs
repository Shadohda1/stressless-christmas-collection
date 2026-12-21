import {options,money,summary,safeText} from './cases.mjs'
import {button,check,errors,esc} from './views.mjs'

const schema='reclaim.passport.v1'
const maxBytes=160000
const date=n=>new Date(n).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})
const labels={
  merchant:'Business',story:'Original complaint',goal:'Requested outcome',balance:'Amount still owed',
  promise:'Commitments and dates',documents:'Evidence labels',terms:'Private limits and permissions',history:'Dated activity summary',notes:'Notes and reply summaries'
}

// Use event names, not the internal log text. The latter can include a private
// reference, an old credit value, a free-form note or an escalation message.
const activity={
  send:'Simulated request',counter:'Counterproposal',check:'Statement check',partial:'Partial credit',final:'Final credit',
  approve:'Draft reviewed',sent:'Submission recorded',follow:'Follow-up prepared',escalate:'Supervisor draft',
  remind:'Reminder changed',evidence:'Evidence indexed',note:'Note added',filed:'Dispute filing recorded',
  confirm:'Outcome check',cycle:'Billing cycle check',failure:'Failure recorded',promised:'Promise updated',
  offer:'Proposal received',denied:'Denial received',posted:'Credit recorded',undoCredit:'Entry corrected',
  provisional:'Temporary credit updated',close:'Case closed',stop:'Case stopped'
}
export function sections(c) {
  const t=summary(c)
  return {
    merchant:c.merchant,story:c.story,goal:c.goal,
    balance:c.requested ? [
      'Requested '+money(c.requested),'Promised '+money(c.promised),'Temporary '+money(c.provisional),
      'Recorded permanent '+money(t.received),'Outstanding '+money(t.remaining)
    ].join(' · ') : '',
    promise:[
      c.promiseLabel && 'Commitment recorded',
      c.due && 'Check by '+c.due,c.cycleDue && 'Next billing check '+c.cycleDue,
      c.reminder && 'Follow up '+c.reminder,c.confirmed && 'Outcome recorded',
      c.verifiedCycle && 'Billing cycle checked',
      c.failed && 'Failed outcome recorded',c.reopened && 'Case reopened'
    ].filter(Boolean).join('\n'),
    documents:c.proofs.map(p=>date(p.date)+' · '+p.type+' · '+p.ref).join('\n'),
    terms:[options[c.alternative],c.minimum?'Minimum considered '+money(c.minimum):'',
      c.disclose?'Evidence labels allowed in letter':'Keep evidence labels out of letter',
      c.escalate?'Supervisor draft allowed':'No supervisor draft',
      'No authority to send, settle or act on this record.'].filter(Boolean).join('\n'),
    history:c.activity.map((item,i)=>date(item.date)+' · '+(i===0?'Case opened':activity[item.type] || 'Case updated')).join('\n'),
    notes:c.activity.filter(item=>['note','offer','denied'].includes(item.type)).map(item=>date(item.date)+' · '+item.text).join('\n')
  }
}

// A data-only, untrusted summary. Never replay an action, accept a credit,
// restore an approval or write a file's contents directly into a case.
export function parsePassport(raw) {
  const invalid=()=>{ throw Error('Use a valid Reclaim passport under 160 KB with at least one selected field.') }
  if (typeof raw!=='string' || new TextEncoder().encode(raw).length>maxBytes) invalid()
  let data
  try { data=JSON.parse(raw) } catch { invalid() }
  const plain=o=>o && Object.getPrototypeOf(o)===Object.prototype
  if (!plain(data) || data.format!==schema || typeof data.demo!=='boolean' ||
      Object.keys(data).length!==3 || !plain(data.fields) || !Object.keys(data.fields).length) invalid()
  for (const [key,value] of Object.entries(data.fields)) {
    if (!Object.hasOwn(labels,key) || typeof value!=='string' || !value.trim() ||
        /[\p{Cf}\p{Cc}]/u.test(value.replaceAll('\n',''))) invalid()
  }
  return data
}

export function serialize(c,chosen) {
  const all=sections(c)
  const fields=Object.fromEntries(Object.entries(all).filter(([key,v])=>v && chosen.includes(key)))
  // Explicit free text may also repeat the name or nickname from a hidden field.
  const hidden=[...(!chosen.includes('documents')?c.proofs.map(p=>p.ref):[]),
    ...(!chosen.includes('merchant')?[c.merchant]:[])].sort((a,b)=>b.length-a.length)
  for (const key of ['story','goal','notes']) if (fields[key]) {
    for (const value of hidden) {
      const escaped=value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
      fields[key]=fields[key].replace(new RegExp('(?<![\\p{L}\\p{N}])'+escaped+'(?![\\p{L}\\p{N}])','giu'),'[redacted]')
    }
  }
  const text=JSON.stringify({format:schema,demo:c.demo,fields},null,2)
  parsePassport(text)
  return text
}

export function transcript({demo,fields}) {
  const body=Object.entries(fields).map(([key,v])=>labels[key]+'\n'+v)
  return [demo?'CONTROLLED DEMO · Fictional case':'Consumer statement · Check against original records',
    ...body,'This summary grants no authority to act.'].join('\n\n')
}

export function reuse(record) {
  if (record.demo) throw Error('A simulated record cannot start a real case.')
  const data={}
  for (const [field,max] of [['merchant',60],['story',420],['goal',160]]) {
    if (record.fields[field]) data[field]=safeText(record.fields[field],max)
  }
  return data
}

export function exportPanel(c) {
  const all=sections(c)
  return `<form id="shareCase">
    <p>Select the fields you want to share. Review the full preview. A complaint, goal or note may repeat private details from other sections.</p>
    <div class="passport-fields" role="group" aria-label="Fields to include">
      ${Object.entries(all).filter(([,v])=>v).map(([key])=>check(key,labels[key],['story','goal','balance'].includes(key))).join('')}
    </div>
    <p class="hint">Keep limits, names and evidence private unless needed. Review all notes for identifying details. Use an evidence nickname in place of any reference number.</p>
    <label>Preview<textarea id="excerpt" readonly rows="8"></textarea></label>
    <p class="hint">A download is a separate, unencrypted copy. Your Downloads folder may sync. Files and pictures are excluded. Nothing is sent.</p>
    ${check('reviewed','I reviewed these fields and want a local copy.',false,true)}
    ${errors}<div class="actions"><button name="format" value="json" class="primary">Save passport</button>
    <button name="format" value="text" class="secondary">Save text for handoff</button>${button('dismiss','Cancel','plain')}</div>
  </form>`
}

export function refreshExport(form,c) {
  const checked=Object.keys(labels).filter(key=>form.elements.namedItem(key)?.checked)
  const preview=form.querySelector('#excerpt')
  form.querySelector('.error').textContent=''
  preview.value=''
  const raw=serialize(c,checked)
  preview.value=transcript(parsePassport(raw))
  return raw
}

export function downloadPassport(form,c,format) {
  if (!form.elements.reviewed.checked) throw Error('Review the fields first.')
  const raw=refreshExport(form,c)
  const json=format==='json'
  const href=URL.createObjectURL(new Blob([json?raw:form.querySelector('#excerpt').value],{type:json?'application/json':'text/plain;charset=utf-8'}))
  const a=document.createElement('a')
  a.download=(c.demo?'example-':'')+'reclaim-passport.'+(json?'json':'txt')
  a.href=href
  a.click()
  setTimeout(()=>URL.revokeObjectURL(href),30000)
}

export const importPanel=()=>`<p>Review a passport on this device. It can’t verify payments, restore approvals or change saved cases. Use only files you trust.</p>
  <label>Reclaim JSON file<input id="passportInput" type="file" accept=".json,application/json"></label>
  <div id="passportPreview"></div>${errors}${button('dismiss','Close','plain')}`
export async function readFile(input) {
  const file=input.files[0]
  const preview=input.form || input.closest('dialog')
  const area=preview.querySelector('#passportPreview')
  area.replaceChildren()
  preview.querySelector('.error').textContent=''
  if (!file) return
  if (file.size>maxBytes) throw Error('Choose a passport under 160 KB.')
  const raw=await file.text()
  if (!input.isConnected || input.files[0]!==file) return
  const doc=parsePassport(raw)
  area.innerHTML=`<p class="eyebrow">Imported · Unverified</p><div class="letter" tabindex="0">${esc(transcript(doc))}</div>
    ${doc.demo?'<p>Simulated records stay in preview.</p>':
    ['merchant','story','goal'].some(k=>doc.fields[k])?`<p>Only the business, complaint and desired outcome will be copied into a fresh form. Verify them and enter any balance yourself. No credit, deadline or permission is carried over.</p>${button('reuse','Start a draft from this record','primary')}` : ''}`
  return doc
}
