import {setupReader} from './screenshot.mjs'
import { pocketText } from './pocket.mjs'
import {reconcile,retainRecovery,keepEditing,formCopy} from './reconcile.mjs'
import {schedule, extract, example, profiles, preferredRoutine, durations, fields, minute, maxSource, conflicts as overlappingPlans, mapsURL, bringItems, packingList, recovery, exportCalendar, hasRestrictions} from './planner.mjs'
import {suggestions, due as departureDue} from './departure.mjs'
import {applyRoutine, reviewEstimate, missingDetails} from './adaptive.mjs'
import {adaptiveUI} from './adaptive-ui.mjs'

const $ = selector => document.querySelector(selector)
const main = $('#main')
const popup = $('#popup')
const packSurface = $('#packPopup')
const storageKey = 'be-ready.plans.v1'
const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
const zoneList = [...new Set([localZone,'UTC',...Intl.supportedValuesOf?.('timeZone') || [],'America/New_York','America/Denver','America/Los_Angeles','Europe/London'])]
const esc = value => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const uid = () => crypto.randomUUID()
const scene = $('#landscape').innerHTML
const paths = {
  add:'M12 5v14M5 12h14',
  calendar:'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16m-12 4h2m4 0h2m-8 3h2',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l3 2',
  arrow:'M4 12h16m-6-6 6 6-6 6',
  close:'M6 6l12 12M18 6 6 18',
  back:'M20 12H4m6 6-6-6 6-6',
  photo:'M3 5h18v14H3zM3 16l5-5 5 5 3-3 5 5M17 9a1.5 1.5 0 1 0-3 0 1.5 1.5 0 1 0 3 0Z',
  paperclip:'m21 11-9 9a6 6 0 0 1-8-8l10-10a4 4 0 0 1 6 6L9 19a2.5 2.5 0 0 1-3.5-3.5L16 5',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3m-4 4v3',
  pin:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Zm-5 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  check:'M4 12l5 5L20 6',
  sun:'M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2',
  bell:'M4 18h16l-2-4V9a6 6 0 1 0-12 0v5Zm6 3h4M12 1v2',
  download:'M12 3v13m-5-5 5 5 5-5M4 16v5h16v-5',
  edit:'M3 21h5L21 8l-5-5L3 16Zm10-15 5 5',
  sliders:'M3 6h9m4 0h5M3 12h4m4 0h10M3 18h12m4 0h2M12 4v4m-5 2v4m8 2v4'
}
const icon = id => `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" aria-hidden="true"><path d="${paths[id]}"/></svg>`
const sectionTitle = (id,title) => `<h2 class="section-title">${icon(id)}${title}</h2>`
const button = (action, content, cls='link', extra='') => `<button type="button" class="${cls}" data-action="${action}" ${extra}>${content}</button>`
const note = value => `<p class="warning">${esc(value)}</p>`
const allProfiles = () => [...profiles,...state.profiles]
let state = {plans:[],profiles:[]}
let rawSaved = null
let pending=false
let conflicts=[]
let frozen=false
// A conflicted tab can read the saved plan and recover unsaved text. Neither
// travel nor an old form can mutate the active schedule until a fresh load.
const readable=new Set(['open','plans','arrival','pack-close','close','dismiss','privacy','clear','erase'])
function enforceReadOnly() {
  if (!frozen) return
  for (const el of document.querySelectorAll('button,input,select,textarea')) {
    if (el.id==='theme') continue
    if (el.tagName==='BUTTON' && readable.has(el.dataset.action) &&
        !(page==='review' && ['open','plans'].includes(el.dataset.action))) continue
    if (el.tagName==='TEXTAREA' || el.tagName==='INPUT' && el.type!=='checkbox') el.readOnly=true
    else el.disabled=true
  }
}

let page = 'new'
let draft = null
let active = null
let locked = false
let modalProfile = null
let listener = false
let lastTick = Date.now()
let packDialog = null
let importing = false
let reader = null

function validateState(data) {
  if (!Array.isArray(data.plans) || !Array.isArray(data.profiles)) throw Error()
  const ids = new Set()
  for (const p of data.plans) {
    if (p.duration && p.noTravel && ['travel','coffee','walk','park'].some(k=>p.duration[k]!==undefined && (!Number.isInteger(p.duration[k]) || p.duration[k]<0 || p.duration[k]>1440))) throw Error()
    if (p.duration && p.duration.coffee===undefined) p.duration.coffee=0
    p.instructions ??= ''
    if (p.noTravel===undefined) p.noTravel=false
    p.notes ??= ''
    p.optionalPacked ??= []
    if (!Array.isArray(p.optionalPacked) || typeof p.id!=='string' || ids.has(p.id) ||
        typeof p.source!=='string' || typeof p.duration?.name!=='string') throw Error()
    ids.add(p.id)
    if (!p || !p.id || !p.title || (!p.noTravel && !p.place) || !Array.isArray(p.done) || !Number.isInteger(p.revision) ||
      Object.keys(fields).some(key=>typeof p[key]!=='string')) throw Error()
    schedule(p)
  }
  for (const p of data.profiles) {
    if (p.coffee===undefined) p.coffee=0
    if (typeof p.name!=='string' || Object.keys(durations).some(k=>!Number.isInteger(p[k]) || p[k]<0 || p[k]>1440)) throw Error()
  }
}

try {
  rawSaved = localStorage.getItem(storageKey)
  if (rawSaved!==null) {
    const parsed = JSON.parse(rawSaved)
    validateState(parsed)
    state = parsed
  }
} catch {
  locked = true
  $('#notice').innerHTML = note('Local storage could not be read. New plans work in this tab only. Existing data will not be overwritten. Check Privacy & storage for options.')
}

function readState(raw) {
  if (raw===null) return {plans:[],profiles:[]}
  const value=JSON.parse(raw)
  validateState(value)
  return value
}

function retryNotice() {
  $('#notice').innerHTML=note('Changes are in this tab only. Check the plan, free up storage and retry before closing.')
    + button('retry','Retry saving','secondary')
}

function showConflict() {
  frozen=locked=true
  $('#notice').innerHTML=note('Another tab changed the saved data. The saved version is active. Copy any temporary changes below and in your form before reloading. This page is read-only.')
    + '<details class="original"><summary>Unsaved changes for recovery</summary><pre tabindex="0">'
    + esc(JSON.stringify(conflicts.map(c=>c.record??{removed:c.id}),null,2))+'</pre></details>'
}

// Record only edited, visible work that will be replaced by a refresh. The
// copies live in this page, never in storage. Associate each with its parent
// record so another tab's deletion also clears the corresponding draft.
function temporaryForms(base) {
  const copies=[]
  const routine=$('#profileForm')
  if (popup.open && routine?.dataset.edited) {
    const fields=Object.fromEntries(new FormData(routine))
    copies.push(formCopy(base,'profiles',modalProfile?.name.toLowerCase()??null,fields))
  }
  if (page==='plan' && active) {
    const fields={}
    for (const id of ['delay','message','essential','optional','travelMinutes','travelSource','questions']) {
      const input=$('#'+id)
      if (input?.dataset.edited && (popup.open || !popup.contains(input))) fields[id]=input.value
    }
    if (Object.keys(fields).length)
      copies.push(formCopy(base,'plans',active.id,{appointment:active.title,...fields}))
  }
  return copies
}

// Resolve unrelated writes against the last *successful* save. On a conflict
// only the remote version may send reminders. Never restore a deleted plan.
window.addEventListener('storage',event=>{
  if (event.key!==storageKey && event.key!==null) return
  let next,retainDraft=false
  try {
    const latest=localStorage.getItem(storageKey)
    if (latest===rawSaved) return
    next=readState(latest)
    if (latest===null) {
      if (frozen) for (const el of document.querySelectorAll('header button')) el.disabled=false
      pending=frozen=locked=false
      conflicts=[]
      $('#notice').innerHTML=note('Be Ready data was erased in another tab. This tab was cleared too.')
    } else {
      const base=readState(rawSaved)
      retainDraft=page==='review' && keepEditing(base,next,draft?.id)
      conflicts=retainRecovery([...conflicts,...temporaryForms(base)],next)
      if (pending) {
        const merged=reconcile(base,state,next,frozen || retainDraft || conflicts.length>0)
        next=merged.work
        pending=merged.pending
        conflicts.push(...merged.conflicts)
        if (pending) retryNotice()
        else $('#notice').textContent=''
        if (merged.removed) $('#notice').insertAdjacentHTML('afterbegin',note('A record deleted in another tab was removed here too.'))
      }
      if (conflicts.length) showConflict()
      else if (locked) $('#notice').innerHTML=note('Another tab changed the data. Saving is paused. Preserve any temporary changes and reload.')
    }
    rawSaved=latest
  } catch {
    frozen=locked=true
    enforceReadOnly()
    $('#notice').innerHTML=note('Cannot read a change in another tab. This page is read-only. Preserve your changes before reloading.')
    return
  }
  const editing=page==='review' && draft?.id
  const wasActive=active?.id
  state=next
  active=next.plans.find(p=>p.id===wasActive) || null
  packDialog=modalProfile=null
  if (packSurface.open) packSurface.close()
  packSurface.replaceChildren()
  if (popup.open) popup.close()
  popup.replaceChildren()
  clearDue()
  if (rawSaved===null) {
    home()
  } else if (retainDraft) {
    frozen=locked=true
    $('#notice').innerHTML=note('Another tab changed your plans. Save a copy of your edits separately and reload before continuing. This tab cannot overwrite the changes.')
  } else if (page==='plan' && active) planPage(active)
  else if (page==='routines') routines()
  else if (page==='plans' || page==='plan' || editing) {
    draft=null
    plans()
  } else if (page==='review') updatePreview()
  else if (page==='new') $('#morningSettings').innerHTML=routineSummary()
  if (conflicts.length) showConflict()
  enforceReadOnly()
  checkDeparture()
})

function save() {
  if (frozen) return
  pending=true
  if (locked) return
  try {
    if (localStorage.getItem(storageKey)!==rawSaved) {
      retryNotice()
      return
    }
    const next = JSON.stringify(state)
    localStorage.setItem(storageKey,next)
    rawSaved = next
    pending=false
    $('#notice').textContent = ''
  } catch {
    retryNotice()
  }
}

function stamp(epoch,zone,format) {
  return new Intl.DateTimeFormat('en-US',{timeZone:zone,...format}).format(epoch).replace(/[\u00a0\u202f]/g,' ')
}
const day = (epoch,z) => stamp(epoch,z,{weekday:'short',month:'short',day:'numeric'})
const time = (epoch,z,zoneLabel=false) => stamp(epoch,z,{hour:'numeric',minute:'2-digit',...(zoneLabel?{timeZoneName:'short'}:{})})
const zoneName = z => esc(z.replaceAll('_',' '))

const adaptive=adaptiveUI({
  $,esc,day,time,dialog,button,note,icon,warnings,
  commit(next,rerender) {
    if (frozen) return
    state.plans=state.plans.map(p=>p.id===next.id?next:p)
    active=next
    save()
    if (rerender) {
      // An approved travel change refreshes the plan, but an edited message
      // and the traveler's own remaining-task estimates still belong to it.
      const keep=['delay','message','essential','optional'].map(id=>$('#'+id))
        .filter(el=>el?.dataset.edited).map(el=>[el.id,el.value])
      const live=$('#impact').dataset.live==='true'
      const expanded=$('#impact details').open
      const checking=$('.prep-control').open
      clearDue(next.id)
      planPage(next)
      for (const [id,value] of keep) {
        const input=$('#'+id)
        input.value=value
        input.dataset.edited='true'
      }
      $('#impact details').open=expanded
      $('.prep-control').open=checking
      if (keep.length || live) {
        $('#estimate').replaceChildren()
        impact(live)
        adaptive.refresh(next)
      }
      checkDeparture()
    } else adaptive.refresh(next)
  }
})

function nav() {
  $('#nav').innerHTML = [['new','add','New plan'],['plans','calendar','My plans'],['routines','sliders','Routines']]
    .map(([id,img,text])=>button(id,icon(img)+text,'nav', (page===id || (id==='plans' && page==='plan'))?'aria-current="page"':'')).join('')
}
function render(next,title,html) {
  reader?.stop()
  reader=null
  if (popup.open) popup.close()
  page = next
  nav()
  document.title = title+' · Be Ready'
  main.innerHTML = html
  enforceReadOnly()
  main.focus({preventScroll:true})
  window.scrollTo(0,0)
}

function dialog(title,body) {
  popup.innerHTML = `<div class="row"><h2 id="modalTitle">${esc(title)}</h2>${button('close',icon('close'),'round','aria-label="Close"')}</div>${body}`
  enforceReadOnly()
  if (!popup.open) popup.showModal()
}

function routineSummary() {
  const r=preferredRoutine(state.profiles)
  const hint=r.preferred ? esc(r.name)+' · '+(r.routine+r.prep)+' min to get ready'+(r.coffee?' · '+r.coffee+' min coffee stop':'') : 'How long do you need to get ready?'
  return `<div><strong>${hint}</strong><p>${r.preferred?'Used for new plans. Adjust any trip before saving.':'Save your prep time, coffee stop and travel preferences.'}</p></div>
    ${button('morning-settings',icon('sliders')+(r.preferred?'Edit routine':'Set my routine'),'link')}`
}
function home(source='',scanned=false) {
  active = draft = null
  const examplePlan = {...extract(example()),duration:preferredRoutine(state.profiles)}
  const t = schedule(examplePlan)
  render('new','New plan',`<div class="intro">
    <section class="welcome">
      <h1>Don’t just be on time.<br><em>Be ready.</em></h1>
      <p class="lead">Add a screenshot, paste the details or plan something yourself. We’ll work backward from your start time.</p>
      <form id="intake">
        <button type="button" id="readPhoto" class="photo-reader">
          <span class="photo-icon">${icon('photo')}</span>
          <span><strong>Upload a screenshot</strong><small>PNG or JPEG · Up to 10 MB · English</small></span>
          ${icon('arrow')}
        </button>
        <input id="photo" type="file" accept="image/png,image/jpeg" hidden>
        <p id="scanStatus" role="status"></p>
        <button id="cancelScan" type="button" class="link" hidden>Cancel reading</button>
        <div class="row"><label for="source">Paste a commitment</label>
          ${button('import',icon('paperclip')+'Import .ics')}
          <input type="file" accept=".ics,text/calendar" id="file" hidden>
        </div>
        <textarea id="source" ${scanned?'data-scanned="true"':''} autocomplete="off" spellcheck="false" maxlength="${maxSource}" placeholder="Paste an email, a message or your own plans here…">${esc(source)}</textarea>
        <div id="intakeError" role="alert"></div>
        <div class="actions">
          <button class="primary" type="submit">Review details ${icon('arrow')}</button>
          ${button('manual','Plan it myself','secondary')}
        </div>
        <p class="quiet small">${icon('lock')} Images are read here and discarded. Saved text stays in this browser.</p>
      </form>
      <div id="morningSettings">${routineSummary()}</div>
    </section>
    <article class="sample">
      <div class="heroArt">${scene}<span class="flag">Fictional example</span></div>
      <div class="sample-body">
        <h2>Job interview</h2>
        <p class="quiet">Juniper Studio <span>·</span> ${day(t.start,examplePlan.zone)} at 9:30 AM</p>
        <ol class="mini">
        ${[[t.wake,'Wake up'],[t.ready,'Be ready'],[t.depart,'Leave home'],[t.deadline,'Check in by']].map(([epoch,label])=>`<li><time>${time(epoch,examplePlan.zone)}</time><i></i>${label}</li>`).join('')}
        </ol>
        ${button('example','Try this example '+icon('arrow'),'sample-button')}
      </div>
    </article>
  </div>`)
  reader=setupReader($('#intake'),maxSource,()=>frozen)
}

function field(key,p,required=false) {
  const type = ['time','date'].includes(key) ? key : 'text'
  const label = esc(fields[key])
  const zone = key==='zone'
  return `<label>${label}${required?' <span aria-hidden="true">*</span>':''}
    <input name="${key}" type="${type}" ${required?'required':''} ${zone?'list="zones" placeholder="City or UTC"':''} ${type==='date'?'min="2020-01-01" max="2100-12-31"':''} value="${esc(p[key])}" />
    ${zone?`<datalist id="zones">${zoneList.map(z=>`<option value="${esc(z)}"></option>`).join('')}</datalist>`:''}
  </label>`
}

function numbers(p, guided=false) {
  const prompts={
    routine:'Morning routine',
    prep:'Final prep before leaving',
    buffer:'Spare time at home',
    travel:'Travel without stops',
    coffee:'Coffee stop on the way',
    park:'Time to park', walk:'Walk to check-in', early:'How early to arrive'
  }
  return `<div class="numbers">${Object.entries(guided?prompts:durations).map(([key,label])=>`
    <label><span data-minute="${key}">${esc(label)}</span><span class="unit"><input type="number" min="0" max="1440" inputmode="numeric" name="${key}" required value="${esc(p[key])}"><span>min</span></span></label>`).join('')}</div>`
}
function numeric(form, keys) {
  return Object.fromEntries(keys.map(k=>[k,form.elements.namedItem(k).valueAsNumber]))
}
function textFields(form, keys) {
  return Object.fromEntries(keys.map(k=>[k,form.elements.namedItem(k).value.trim()]))
}
function readReview() {
  const f = $('#review')
  const values = textFields(f,Object.keys(fields))
  return {...draft,...values,noTravel:f.elements.noTravel.checked,suggestionsOff:!f.elements.includeExtras.checked,
    check:f.elements.check.value===''?'':f.elements.check.valueAsNumber,
    duration:{...numeric(f,Object.keys(durations)),name:f.elements.profile.value}}
}

function review(p) {
  const restricted = p.restricted || hasRestrictions(p.source)
  draft = restricted ? {...p,restricted:true} : p
  const edit = !!p.id
  const match = allProfiles().find(item=>Object.keys(durations).every(k=>item[k]===p.duration[k]) && item.name===p.duration.name)
  render('review','Review details',`
    ${button('back',icon('back')+(edit?'Back to plan':'Back to input'))}
    <h1 class="pageHeading">${edit?'Edit your plan':'Review the details'}</h1>
    <p class="sub">Check the time and details of your commitment. Fill in anything missing. * Required</p>
    ${p.scanned && !edit?`<p class="warning">Compare every field with the screenshot, especially AM or PM, time zone, check-in and any restrictions. The image will be discarded.</p>`:''}
    <div class="columns">
      <form id="review" autocomplete="off">
        ${restricted?`<div class="warning review-warning">
          <strong>Check restrictions in the original details</strong>
          ${p.checkWarning?`<p><strong>Confirm the check-in deadline.</strong> ${esc(p.checkWarning)}</p>`:''}
          <p>Enter the confirmed destination, check-in minutes and allowed items below. Optional packing suggestions are off.</p>
        </div>`:''}
        ${p.source?`<details class="original" ${restricted?'open':''}><summary>${p.scanned?'Text from screenshot':'Original details'}</summary><pre tabindex="0">${esc(p.source)}</pre></details>`:''}
        <section class="sheet">
          ${sectionTitle('calendar','Commitment')}
          ${field('title',p,true)}
          <div class="pair">${field('date',p,true)}${field('time',p,true)}</div>
          ${field('zone',p,true)}
          ${button('use-zone','Use device time zone · '+zoneName(localZone))}
          <p class="small">Use the time zone where this commitment takes place. Verify any suggested abbreviations.</p>
          <label class="check"><input type="checkbox" name="noTravel" ${p.noTravel?'checked':''}>No travel needed · At home or online</label>
          <p id="localHelp" class="small" hidden>Your plan will skip the commute, coffee stop, parking and walking. Existing trip details stay in your plan if you switch back.</p>
          ${field('place',p,true)}
          <label><span id="leadLabel">Required check-in before start</span> ${restricted?'<span aria-hidden="true">*</span>':''}
            <span class="unit"><input name="check" aria-describedby="checkHelp" ${restricted?'required':''} inputmode="numeric" type="number" min="0" max="1440" placeholder="${restricted?'Required':'None'}" value="${esc(p.check)}"><span>min</span></span>
          </label>
          <p id="checkHelp" class="small">${restricted?'Confirm check-in from the original. Enter 0 for a deadline at the start time.':'Leave blank for a deadline at the start time.'}</p>
          ${!restricted && p.checkWarning?note(p.checkWarning):''}
        </section>
        <details class="sheet" ${restricted || p.room || p.documents || p.contact || p.entrance || p.parking || p.preparation || p.instructions || p.notes ? 'open':''}>
          <summary><span class="section-title">${icon('pin')}Details &amp; preparation</span></summary>
          ${['room','contact','entrance','parking','instructions','documents','preparation','notes'].map(k=>field(k,p)).join('')}
          <p class="small">Enter only items to take or prepare, separated by commas. Keep restrictions in Special prep notes.</p>
        </details>
        <section class="sheet">
          ${sectionTitle('clock','Plan your time')}
          <label>Routine
            <select name="profile">
            <option value="">Custom</option>
            ${allProfiles().map(item=>`<option ${item===match?'selected':''} value="${esc(item.name)}">${esc(item.name)}</option>`).join('')}
            </select>
          </label>
          <p id="travelHelp" class="small">Enter travel without stops. Allow time for coffee separately, including the detour, or use 0 to skip it. The buffer is spare time at home. No live traffic data.</p>
          ${numbers(p.duration)}
          ${button('save-profile','Save as a routine '+icon('add'))}
        </section>
        <div class="confirmation">
          <label class="check" ${restricted?'hidden':''}><input name="includeExtras" type="checkbox" ${restricted?'disabled':p.suggestionsOff?'':'checked'}>Include extra packing suggestions if allowed</label>
          <p id="packingPreview" class="small"></p>
          ${p.scanned && !edit && !restricted?`<label class="check"><input type="checkbox" name="keepScan">Keep the full scanned text with this plan</label>`:''}
          ${p.scanned && !edit && restricted?'<p class="small">The text will be kept with this plan so you can check restrictions. Remove unrelated private details before saving.</p>':''}
          ${p.scanned && !edit?`<label class="check"><input type="checkbox" required name="verifiedScan">I compared the text, times and restrictions with the screenshot.</label>`:''}
          <label class="check"><input name="confirmed" type="checkbox" required>I’ve checked my commitment, time zone, timing, requirements and any travel details.${restricted?' I also checked the restrictions.':''}</label>
        </div>
        <div role="alert" id="reviewError"></div>
        <button class="primary wide">${edit?'Update plan':'Confirm plan'} ${icon('check')}</button>
      </form>
      <aside id="preview" aria-label="Schedule preview"></aside>
    </div>`)
  updateMode()
  updatePreview()
}
function updateMode() {
  const f=$('#review').elements
  const local=f.noTravel.checked
  f.place.required=!local
  for (const key of ['place','travel','coffee','park','walk','room','entrance','parking','includeExtras']) {
    const el=f.namedItem(key)
    el.closest('label').hidden=local || (key==='includeExtras' && el.disabled)
    if (el.type==='number') el.disabled=local
  }
  for (const [key,title] of Object.entries({routine:'Time to prepare',buffer:'Spare time',early:'Ready in advance'}))
    $('#review [data-minute="'+key+'"]').textContent=local?title:durations[key]
  $('#travelHelp').hidden=local
  $('#localHelp').hidden=!local
  $('#leadLabel').textContent=local?'Required setup before start':'Required check-in before start'
  $('#review [data-action="save-profile"]').hidden=local
}
function timeline(p,t) {
  let prev = ''
  const zone = p.zone
  const zoneAt = epoch => stamp(epoch,zone,{timeZoneName:'shortOffset'}).split(' ').at(-1)
  const showZone = zoneAt(t.night)!==zoneAt(t.start)
  const departureIndex=t.steps.findIndex(([epoch,label])=>epoch===t.depart && label===(p.noTravel?'Be ready':'Leave'))
  return `<div class="sheet timeline">
    ${sectionTitle('sun','Your timeline')}
    <p class="small">${zoneName(zone)}${showZone?' · Clock changes during this plan.':''}</p>
    <ol>${t.steps.map(([epoch,label,info],index)=>{
      const date = day(epoch,zone)
      const heading = date===prev ? '' : `<li class="day">${date}</li>`
      prev = date
      return heading+`<li class="step ${index===departureIndex?'highlight':''}"><time>${time(epoch,zone,showZone)}</time><i></i>
        <span><strong>${esc(label)}</strong><small>${esc(info)}</small></span></li>`
    }).join('')}</ol>
  </div>`
}
function warnings(p,t) {
  const overlaps = overlappingPlans(p,state.plans)
  const warning = t.start<=Date.now() ? 'This appointment has already started.' :
    t.depart<Date.now() && p.noTravel ? 'Your target readiness time has passed. Check the remaining tasks.' :
    t.depart<Date.now() ? 'The planned departure has passed. Recheck travel and contact your host if needed.' :
    t.wake<Date.now() ? 'Your morning routine would already be underway.' : ''
  return (warning?note(warning):'') + (overlaps.length?note('Schedule overlaps '+overlaps.map(q=>q.title).join(', ')+'. Check your commitments from wake-up to start. End times are not included.'):'')
}
function updatePreview() {
  const p = readReview()
  const optional=suggestions(p)
  $('#packingPreview').textContent=optional.length
    ? 'Optional departure reminders · '+optional.join(', ')+'. Check that these are allowed.'
    : p.noTravel?'Your checklist will use the tasks and materials you enter.':'No extra packing suggestions.'
  try {
    const t = schedule(p)
    $('#preview').innerHTML=warnings(p,t)+timeline(p,t)
  } catch(error) {
    $('#preview').innerHTML=`<div class="sheet">${sectionTitle('sun','Your timeline')}<p>${esc(error.message)}</p></div>`
  }
}

function submitReview() {
  if (frozen) return
  const p = readReview()
  try {
    if (!p.title || (!p.noTravel && !p.place)) throw Error('Enter a commitment name and a destination for any trip.')
    if (hasRestrictions(p.documents) || hasRestrictions(p.preparation))
      throw Error('List only confirmed items or tasks. Move any restrictions to Special prep notes.')
    if ((p.restricted || hasRestrictions(p.source)) && p.check==='')
      throw Error('Confirm the number of minutes required for check-in.')
    if (!p.noTravel && hasRestrictions(p.place))
      throw Error('Enter only the confirmed address. Keep restrictions in Special prep notes.')
    const t = schedule(p)
    if (t.start<=Date.now()) throw Error('Choose an upcoming date and time.')
    if (!p.id && p.scanned && !p.restricted && !$('#review').elements.keepScan?.checked) p.source=''
    if (!p.id) { p.id=uid(); p.revision=0; p.done=[] }
    else {
      p.revision++
      const rescheduled = ['date','time','zone','check','noTravel'].some(k=>p[k]!==draft[k]) || schedule(draft).depart!==t.depart
      if (rescheduled || ['title','place','room','entrance','parking','instructions','preparation','documents','notes'].some(k=>p[k]!==draft[k])) p.done=[]
    }
    // The conversion describes the imported clock, not a revised schedule.
    // The original remains available to compare with confirmed minutes.
    if (!p.restricted) delete p.checkWarning
    if (p.noTravel) {
      for (const field of ['coffee','park','walk','travel']) {
        if (!Number.isInteger(p.duration[field]) || p.duration[field]<0 || p.duration[field]>1440)
          p.duration[field]=draft.duration[field]
      }
      delete p.travelInfo
    } else p.travelInfo=reviewEstimate(p,draft.noTravel?null:draft,Date.now())
    p.optionalPacked=[]
    delete p.acknowledgedRevision
    state.plans = [p,...state.plans.filter(q=>q.id!==p.id)]
    clearDue(p.id)
    save()
    planPage(p)
    checkDeparture()
  } catch(error) { $('#reviewError').innerHTML = note(error.message) }
}

function profileForm(current=null, values=profiles[0], setup=false) {
  modalProfile = current
  dialog(current?'Edit routine':setup?'Plan my morning':'New routine',`
    <form id="profileForm">
      <label>Name<input type="text" name="routineName" maxlength="40" required value="${esc(current?.name ?? (setup?'My mornings':''))}"></label>
      <h3>How long do you need to get ready?</h3>
      <p class="small">Include breakfast, a shower and dressing in your morning routine. Count last-minute packing as final prep.</p>
      <p class="small"><strong>Do you stop for coffee?</strong> Include the detour and the wait. Leave it at 0 if you go straight there.</p>
      ${numbers(values,true)}
      <p class="routine-total" role="status" id="routineTotal"></p>
      <label class="check"><input type="checkbox" name="preferred" ${(current?current.preferred:setup||!preferredRoutine(state.profiles).preferred)?'checked':''}>Use this routine for new plans</label>
      <p class="small">Existing appointments keep their times. You can adjust travel for each trip.</p>
      <div id="routineError" role="alert"></div>
      <button class="primary wide">Save routine</button>
    </form>`)
  totalRoutine($('#profileForm'))
}
function totalRoutine(form) {
  const values=numeric(form,Object.keys(durations))
  const valid=Object.values(values).every(n=>Number.isInteger(n)&&n>=0&&n<=1440)
  const total=Object.values(values).reduce((a,b)=>a+b,0)
  $('#routineTotal').textContent=valid ? (values.routine+values.prep)+' min to get ready · '+total+' min from wake-up to required check-in' : 'Enter whole minutes from 0 to 1440.'
}
function saveProfile(form) {
  if (frozen) return
  const name = form.elements.routineName.value.trim()
  if (!name || allProfiles().some(q=>q!==modalProfile && q.name.toLowerCase()===name.toLowerCase())) {
    $('#routineError').innerHTML=note('Choose a unique name for this routine.')
    return
  }
  const p = {name,...numeric(form,Object.keys(durations)),preferred:form.elements.preferred.checked}
  const others=state.profiles.filter(a=>a!==modalProfile).map(a=>p.preferred && a.preferred ? {...a,preferred:false} : a)
  state.profiles=[...others,p]
  save()
  popup.close()
  if (page==='review') {
    const option = new Option(name,name,true,true)
    $('#review').elements.profile.add(option)
    if ($('#review').elements.verifiedScan) $('#review').elements.verifiedScan.checked=false
    applyRoutine($('#review').elements,p)
    updatePreview()
  } else if (page==='new') {
    const input=$('#source')
    home(input.value,Boolean(input.dataset.scanned))
    $('#source').focus()
  } else routines()
}
function routines() {
  render('routines','Routines',`
    <div class="list">
      <div class="row"><h1 class="pageHeading">Routines</h1>${button('add-profile',icon('add')+'New routine','primary')}</div>
      <p>New plans use <strong>${esc(preferredRoutine(state.profiles).name)}</strong>. You can switch routines when reviewing any appointment.</p>
      ${allProfiles().map((p,i)=>`<article class="sheet">
        <div class="row"><h2>${esc(p.name)}</h2>
        ${i<profiles.length?'<span class="eyebrow">Preset</span>':`<div class="actions">
          ${button('edit-profile','Edit','link','data-index="'+i+'"')}${button('delete-profile','Delete','danger link','data-index="'+i+'"')}
        </div>`}
        </div><dl class="stats">${Object.entries(durations).map(([k,label])=>`<div><dt>${esc(label)}</dt><dd>${p[k]} min</dd></div>`).join('')}</dl>
      </article>`).join('')}
    </div>`)
}

function plans() {
  const sorted = [...state.plans].sort((a,b)=>schedule(a).start-schedule(b).start)
  const records = sorted.map(p=>({...p,t:schedule(p)}))
  const now = Date.now()
  function rows(items) {
    return items.map(p=>`
    <article class="sheet saved">
      <p class="eyebrow">${day(p.t.start,p.zone)} · ${time(p.t.start,p.zone,true)}</p>
      <h2>${esc(p.title)}</h2>
      <p>${p.noTravel?'No travel needed':esc(p.place)}</p>
      <div class="actions">
        ${button('open','Open plan '+icon('arrow'),'primary','data-id="'+esc(p.id)+'"')}
        ${p.noTravel?'':button('arrival',icon('pin')+'Arrival Card','secondary','data-id="'+esc(p.id)+'"')}
      </div>
    </article>`).join('')
  }
  const past = records.filter(p=>p.t.start<=now).reverse()
  render('plans','My plans',`<div class="list">
    <div class="row"><h1 class="pageHeading">My plans</h1>${button('new',icon('add')+'New plan','primary')}</div>
    ${records.length?'':'<p>Confirm a plan to keep it here in this browser.</p>'}
    ${rows(records.filter(p=>p.t.start>now))}
    ${past.length?'<h2>Past starts</h2>'+rows(past):''}
  </div>`)
}

function checklist(p) {
  const items = packingList(p)
  return `<section class="sheet checklist">
    <div class="row">${sectionTitle('check',p.noTravel?'Before you start':'Before you go')}<span id="count" role="status" class="eyebrow">${p.done.length} of ${items.length}</span></div>
    ${items.map(([key,label])=>`<label class="check"><input type="checkbox" data-item="${key}" ${p.done.includes(key)?'checked':''}><span>${esc(label)}</span></label>`).join('')}
    <div class="pack-preview">
      ${button('departure',icon('bell')+(p.noTravel?'Preview readiness check':'Preview departure check'),'link')}
      <p class="small">This check appears at ${p.noTravel?'your readiness time':'departure'} while Be Ready is open and awake.</p>
    </div>
  </section>`
}
function planPage(p) {
  active = p
  draft = null
  const t = schedule(p)
  render('plan','Your plan',`
    <div class="row">${button('plans',icon('back')+'My plans')}${button('edit',icon('edit')+'Edit or reschedule')}</div>
    <h1 class="pageHeading">${esc(p.title)}</h1>
    <p class="sub">${day(t.start,p.zone)} · ${time(t.start,p.zone,true)} · ${zoneName(p.zone)}</p>
    ${warnings(p,t)}
    <div class="columns plan">
      <div>
        <section class="summary">
          <div class="heroArt">${p.noTravel?`<div class="window-scene">${scene}<span class="pane"></span><span class="cup"></span></div>`:scene}<div class="depart"><span class="eyebrow">${p.noTravel?'Be ready by':'Leave by'}</span><strong>${time(t.depart,p.zone)}</strong>
            <span>${day(t.depart,p.zone)}</span></div></div>
          ${p.noTravel?`<div class="row"><span>${icon('clock')} No travel needed</span><strong>Start · ${time(t.start,p.zone,true)}</strong></div>
            <dl class="local-details">${['instructions','contact'].filter(k=>p[k]).map(k=>`<dt>${esc(fields[k])}</dt><dd>${esc(p[k])}</dd>`).join('')}</dl>`:`
          <div class="row">
            <span>${esc(p.place)}</span>
            ${button('arrival',icon('pin')+'Arrival Card','primary')}
          </div>
          ${adaptive.travelStrip(p)}
          ${adaptive.rehearsalStrip(p)}`}
        </section>
        <section class="sheet delay">
          ${p.noTravel?sectionTitle('clock','Time to prepare'):`
          ${sectionTitle('clock','Running late?')}
          <p class="small">See how a delay changes your arrival. Your plan stays the same.</p>
          <div class="actions">
            <label>Late getting ready
              <span class="unit"><input id="delay" inputmode="numeric" type="number" min="0" max="1440" value="0"><span>min</span></span>
            </label>
            ${button('plus','+5 min','secondary')}${button('now','Leaving now','secondary')}
          </div>
          <div id="impact">
            <div id="estimate" aria-live="polite"></div>
            <details><summary>Delay message draft</summary>
              <p class="small">${p.contact?'Contact · '+esc(p.contact)+'<br>':''}Edit and copy this message. Nothing is sent.</p>
              <textarea aria-label="Delay message" id="message" rows="4"></textarea>
              <p class="small" id="draftNote" role="status"></p>
              ${button('copy','Copy message','link','id="copyDelay"')}
              <span id="copyStatus" role="status"></span>
            </details>
          </div>
          `}
          ${adaptive.remainingPrep(p)}
        </section>
        ${checklist(p)}
        <section class="sheet reminders">
          ${sectionTitle('bell','Reminders')}
          <p class="small">Keep this page open and awake for in-page reminders. Background tabs may pause. Notifications use generic text and last for this session.</p>
          <div class="actions">${button('alerts',icon('bell')+(listener?'Turn off notifications':'Enable notifications'),'secondary','id="alerts"')}</div>
          <p id="alertsStatus" role="status"></p>
          <h3>Calendar alerts</h3>
          <p class="small">Calendar export includes the title${p.noTravel?'':', destination'} and future alerts before the start. Replace old imports if you edit the plan.</p>
          <div class="actions">${button('export',icon('download')+'Download .ics','secondary')}</div>
          <p class="small">Check which alerts your calendar supports after import. Set a separate wake-up alarm.</p>
        </section>
        ${p.source?`<details class="original"><summary>Original details</summary><pre tabindex="0">${esc(p.source)}</pre></details>`:''}
        ${button('delete','Delete plan','link danger')}
      </div>
      <aside>${timeline(p,t)}</aside>
    </div>`)
  if (!p.noTravel) impact(false)
  adaptive.refresh(p)
}
function impact(leaving) {
  const input = $('#delay')
  const p = active
  const t = schedule(p)
  const area=$('#impact')
  area.dataset.live=leaving?'true':'false'
  if (!leaving && (!input.checkValidity() || input.value==='')) {
    $('#estimate').innerHTML=note('Use a whole number from 0 to 1440 minutes.')
    $('#draftNote').textContent='Previous estimate. Check your delay before copying.'
    $('#copyStatus').textContent=''
    $('#copyDelay').disabled=true
    return
  }
  const delay = leaving ? Math.ceil((Date.now()-t.depart)/minute) : input.valueAsNumber
  const r = recovery(t,delay,leaving)
  const late = r.safe<0
  const z = p.zone
  const format = epoch => (day(epoch,z)===day(t.start,z)?'':day(epoch,z)+' ')+time(epoch,z,true)
  const status = late ? Math.abs(r.safe)+' min past the deadline' : r.safe+' safe min left'
  const suggestion = late && p.duration.coffee && r.safe + p.duration.coffee >= 0 ?
    'Skipping the optional coffee stop could save '+p.duration.coffee+' min. Recheck your route. These times still include the stop.' :
    late ? 'Contact your host when safe. Keep your travel estimate and avoid rushing.' :
    r.safe===0?'No spare time remains. Let your host know if anything changes.':
    r.bufferUsed>0?'Keep essentials packed and follow the updated departure time.':'Your planned check-in is within reach.'
  const message = `Hello, I’m writing about ${p.title}. I expect to reach the check-in desk at ${format(r.desk)}.${late?' That’s '+Math.abs(r.safe)+' minutes past the check-in deadline. Will that still work?':''} Thank you.`
  const estimate=`<div class="impact ${late?'late':''}">
    <strong><span class="eyebrow">${leaving?'If leaving now':'Planned delay'}</span> ${status}</strong>
    <p class="impact-times"><span>Leave <time>${format(r.depart)}</time></span> <span>At desk <time>${format(r.desk)}</time></span></p>
    <p>Buffer used: ${r.bufferUsed} of ${p.duration.buffer} min. Early arrival used: ${r.earlyUsed} of ${p.duration.early} min.</p>
    <p>${esc(suggestion)}</p>
  </div>`
  const display=$('#estimate')
  if (display.innerHTML===estimate) return
  display.innerHTML=estimate
  const draftBox=$('#message')
  if (!draftBox.dataset.edited) draftBox.value=message
  $('#draftNote').textContent=draftBox.dataset.edited?'Estimate changed. Your edits were kept. Check the time before copying.':''
  $('#copyStatus').textContent=''
  $('#copyDelay').disabled=frozen
}
function updateChecklist(p,key,checked) {
  if (frozen) return
  p.done=p.done.filter(k=>k!==key)
  if (checked) p.done.push(key)
  if (page==='plan' && active===p) {
    $('#count').textContent=p.done.length+' of '+packingList(p).length
    for (const box of main.querySelectorAll('[data-item]')) {
      if (box.dataset.item===key) box.checked=checked
    }
  }
  save()
}

function updatePackStatus() {
  const boxes = packSurface.querySelectorAll('[data-pack]:not([data-pack^="optional"])')
  const count = [...boxes].filter(el=>el.checked).length
  $('#packCount').textContent=boxes.length ? count+' of '+boxes.length+(packDialog?.p.noTravel?' ready':' packed') : ''
  $('#packStorage').textContent=frozen?'Read-only. This reminder uses the saved plan. Preserve your changes before reloading.':locked || $('#notice').textContent ? 'Checks may be temporary. Check browser storage after closing.' : ''
}

function showDeparture(p,live=false) {
  if (packDialog?.live || (!live && packDialog)) return
  const t = schedule(p)
  const requested = p.noTravel?packingList(p):bringItems(p)
  const optional = suggestions(p)
  packDialog={p,live,optional}
  const box = (key,label,checked)=>`<label class="check"><input type="checkbox" data-pack="${key}" ${checked?'checked':''}><span>${esc(label)}</span></label>`
  // A separate, topmost dialog leaves any pending edit or Arrival Card intact.
  packSurface.innerHTML=`<div class="row"><h2 id="packHeading">${p.noTravel?'Ready to start?':'Don’t forget your must-haves'}</h2>${button('pack-close',icon('close'),'round','aria-label="Close departure checklist"')}</div>
    <div id="departure" data-live="${live}">
      <div class="pack-time">
        ${icon('clock')}
        <div><p class="eyebrow">${live?(p.noTravel?'Readiness check':'Departure check'):'Preview'} · ${day(t.depart,p.zone)} · ${time(t.depart,p.zone,true)}</p>
          <strong>${esc(p.title)}</strong>
        </div>
      </div>
      <section aria-label="Your packing list">
        <div class="row"><h3>On your list</h3><span id="packCount" role="status"></span></div>
        ${requested.map(([key,label])=>box(key,label,p.done.includes(key))).join('') || '<p class="small">No items listed. Edit “What to bring” in your plan to add some.</p>'}
      </section>
      ${p.restricted||hasRestrictions(p.source)?'<p class="small">Check any restrictions before you start. Optional suggestions are off.</p>':''}
      ${optional.length?`<section class="optional-pack" aria-label="Optional suggestions">
        <h3>Optional suggestions</h3>
        <p class="small">Take what applies to you. Check your plan for requirements.</p>
        ${optional.map((item,i)=>box('optional'+i,item,p.optionalPacked.includes(item))).join('')}
      </section>`:''}
      <p class="small" id="packStorage" role="alert"></p>
      ${button('pack-close',live?'Dismiss reminder':'Close preview','primary wide')}
    </div>`
  enforceReadOnly()
  if (!packSurface.open) packSurface.showModal()
  packSurface.scrollTop=0
  updatePackStatus()
}

function checkDeparture() {
  if (document.hidden || packDialog?.live || importing) return
  const now=Date.now()
  const next=state.plans.find(p=>p.acknowledgedRevision!==p.revision && departureDue(schedule(p),now,false))
  if (next) showDeparture(next,true)
}

packSurface.addEventListener('close',()=>{
  if (packSurface.open) return
  packSurface.replaceChildren()
  if (packDialog?.live) {
    const {p}=packDialog
    p.acknowledgedRevision=p.revision
    save()
  }
  packDialog=null
  checkDeparture()
})

function portableCard(p,t) {
  if (frozen) return '<p>Reload the latest plan to save a copy.</p>'
  if (p.restricted || hasRestrictions(p.source))
    return '<p>Use this full card with the original restrictions. Short copies are disabled for restricted plans.</p>'
  const date = epoch => stamp(epoch,p.zone,{year:'numeric',month:'short',day:'numeric'})+' · '+time(epoch,p.zone,true)
  let text
  try {
    text = pocketText({
      title:(p.source?.startsWith('Fictional example ·')?'Fictional example · ':'')+p.title,
      appointment:date(t.start),checkIn:date(t.deadline),zone:p.zone,
      place:p.place,room:p.room??'',entrance:p.entrance??'',parking:p.parking??'',instructions:p.instructions??''
    })
  } catch { return '<p>Short copy unavailable. Check your address and details in Edit.</p>' }
  return `<details class="original portable"><summary>Keep a text copy</summary>
    <p>Review every line before saving. Anyone with the file can read it. It stays on your device or in your download folder after edits or deletion. It won’t update automatically.</p>
    <p>Separate contact, notes and packing fields are omitted. Check for personal details in directions.</p>
    <pre id="cardPreview" tabindex="0">${esc(text)}</pre>${button('pocket','Save text copy','secondary')}
  </details>`
}
function arrivalCard(p) {
  const t = schedule(p)
  dialog('Arrival Card',`
    <div class="arrival">
    <p class="eyebrow">${day(t.start,p.zone)} · ${time(t.start,p.zone,true)}</p>
    <h3>${esc(p.title)}</h3>
    <p class="deadline">${icon('clock')}<span>Check in by ${day(t.deadline,p.zone)} at <time>${time(t.deadline,p.zone,true)}</time></span></p>
    ${p.source?.startsWith('Fictional example ·')?'<p>Fictional example · For practice only</p>':''}
    <dl>
      ${['place','entrance','room','instructions','parking','contact','documents','preparation','notes'].filter(k=>p[k]).map(k=>`<dt>${fields[k]}</dt><dd>${esc(p[k])}</dd>`).join('')}
    </dl>
    ${adaptive.missing(p)}
    ${portableCard(p,t)}
    ${(p.restricted||hasRestrictions(p.source))&&p.source?`<details class="original"><summary>Restrictions · Original details</summary><pre tabindex="0">${esc(p.source)}</pre></details>`:''}</div>
    <p class="small">Opening directions shares this destination with the selected map service and may require a connection.</p>
    <div class="actions">${[['google','Google Maps'],['apple','Apple Maps']].map(([key,label])=>`
      <a class="secondary" target="_blank" rel="noopener noreferrer" href="${esc(mapsURL(key,p.place))}">${icon('pin')}${label}</a>`).join('')}
    </div>`)
}

async function toggleNotifications() {
  const status = $('#alertsStatus')
  const btn = $('#alerts')
  try {
    if (!listener) {
      if (!('Notification' in window) || !window.isSecureContext) throw Error()
      const permission = await Notification.requestPermission()
      if (permission!=='granted') {
        status.textContent='Notifications are off. In-page reminders still work while this page is awake.'
        return
      }
      new Notification('Be Ready',{body:'Notifications are on for this open page.'})
    }
    listener = !listener
    status.textContent = listener?'Notifications on for this session.':'Notifications off. In-page reminders remain on.'
    btn.innerHTML = icon('bell')+(listener?'Turn off notifications':'Enable notifications')
  } catch {
    listener = false
    status.textContent = 'This browser cannot show notifications here. Keep the page open or use calendar export.'
  }
}

let currentDue=[]
function clearDue(id) {
  currentDue=id?currentDue.filter(item=>item.id!==id):[]
  renderDue()
}
function renderDue() {
  if (!currentDue.length) { $('#reminder').replaceChildren(); return }
  $('#reminder').innerHTML = `<div class="row warning"><span>${currentDue.map(item=>item.text).join('<br>')}</span>${button('dismiss','Dismiss')}</div>`
}

function tick() {
  const now = Date.now()
  const due = []
  for (const p of state.plans) {
    for (const [epoch,label] of schedule(p).steps) {
      if (epoch>lastTick && epoch<=now && now-epoch<minute)
        due.push({id:p.id,text:esc(p.title)+' · '+esc(label)+' · '+time(epoch,p.zone,true)})
    }
  }
  lastTick = now
  if (!document.hidden && page==='plan') {
    adaptive.refresh(active)
    if ($('#impact')?.dataset.live==='true') impact(true)
  }
  checkDeparture()
  if (!due.length) return
  currentDue=due
  renderDue()
  if (listener) {
    try { new Notification('Be Ready',{body:'A step in your plan is due.'}) }
    catch { listener=false; $('#reminder').insertAdjacentHTML('beforeend',note('Notifications stopped. In-page reminders remain on.')) }
  }
}
function download(plan) {
  saveFile(exportCalendar(plan),'text/calendar','be-ready-'+plan.date+'.ics')
}
function saveFile(text,type,filename) {
  const href = URL.createObjectURL(new Blob([text],{type:type+';charset=utf-8'}))
  const a = document.createElement('a')
  a.download = filename
  a.href=href
  a.click()
  setTimeout(()=>URL.revokeObjectURL(href),15000)
}
function privacy() {
  dialog('Privacy & storage',`
    <p>Plans stay in this browser, including your source text and checklist. Anyone with access to your browser profile can read them. No account or remote backup is used.</p>
    <p>Screenshots are read in this browser. The app discards the image. Only text and fields you confirm go into a saved plan. Remove unrelated details before review.</p>
    <p>Deleting a plan removes its saved copy. Clearing browser data can erase all plans. Downloaded files, calendar imports and map history are separate.</p>
    <p>Directions share the destination only when you open a map. The app keeps its own files for offline use after setup.</p>
    <p id="offline" role="status"></p>
    ${button('clear','Erase all local plans and routines','danger secondary')}`)
  const status=$('#offline')
  status.textContent='Offline setup is not confirmed. Reopen while connected to finish setup.'
  if (navigator.serviceWorker?.controller && window.caches) {
    const cached=path=>caches.match(path).then(Boolean)
    Promise.all(['./index.html','./app.mjs','./reader-worker.js','./reader-core.js','./reader-core.wasm','./eng.traineddata'].map(cached))
      .then(([shell,app,...reader])=>{
        if (shell && app) status.textContent='Offline app active in this browser. '+(reader.every(Boolean)?
          'Screenshot reader cached.':'Screenshot reader is incomplete. Try reading a screenshot while connected, or paste text.')
      }).catch(()=>{})
  }
}

function start(source,{manual=false,sample=false}={}) {
  if (frozen) return
  if (!source.trim() && !manual) {
    $('#intakeError').innerHTML=note('Paste a commitment, try the example or enter details manually.')
    $('#source').focus()
    return
  }
  if ($('#intake')?.getAttribute('aria-busy')==='true') return
  const scanned=Boolean($('#source')?.dataset.scanned && source && source===$('#source').value)
  const routine=preferredRoutine(state.profiles)
  // Never infer permission to add items based on a free-text import.
  const suggestionsOff=Boolean(source && !sample)
  try { review({...extract(manual?'':source),...(manual && !source?{zone:localZone}:{}),source,scanned,suggestionsOff,duration:routine}) }
  catch(error) { $('#intakeError').innerHTML=note(error.message) }
}
document.addEventListener('submit',event=>{
  event.preventDefault()
  if (frozen) return
  if (event.target.id==='intake') start($('#source').value)
  if (event.target.id==='review') submitReview()
  if (event.target.id==='profileForm') saveProfile(event.target)
  if (event.target.id==='travelForm') adaptive.compare(active,$('#travelSource').value)
})

document.addEventListener('input',({target})=>{
  if (frozen) return
  if (target.form?.id==='profileForm') {
    target.form.dataset.edited='true'
    totalRoutine(target.form)
  }
  if (['delay','message','essential','optional','travelMinutes','travelSource','questions'].includes(target.id))
    target.dataset.edited='true'
  if (target.id==='source') {
    $('#intakeError').replaceChildren()
    // Deleting text does not clear the browser's Undo history. Keep this
    // editor marked as scanned until we replace the entire input.
    if (target.dataset.scanned) {
      $('#scanStatus').textContent=target.value
        ? 'Compare the text with your screenshot and remove unrelated details.'
        : 'Undo to restore your text, or choose New plan to start without a screenshot.'
    }
  }
  if (target.id==='message') $('#copyStatus').textContent=''
  if (target.id==='delay') impact(false)
  if (target.id==='essential' || target.id==='optional') adaptive.refresh(active)
  if (target.form?.id==='travelForm') adaptive.clearProposal()
  if (target.form?.id!=='review') return
  const f = target.form.elements
  if (target.name==='confirmed' || target.name==='verifiedScan') return
  if (f.verifiedScan) f.verifiedScan.checked=false
  f.confirmed.checked=false
  if (target.name==='noTravel') updateMode()
  if (target.name==='profile') {
    const profile = allProfiles().find(item=>item.name===target.value)
    if (profile) applyRoutine(f,profile)
  } else if (Object.hasOwn(durations,target.name)) f.profile.value=''
  $('#reviewError').replaceChildren()
  updatePreview()
})

document.addEventListener('change',async ({target})=>{
  if (frozen) return
  if (target.id==='file' && target.files[0] && $('#intake')?.getAttribute('aria-busy')!=='true') {
    const file = target.files[0]
    target.value=''
    const input = $('#source')
    importing=true
    try {
      if (file.size>maxSource) throw Error('Choose a calendar file smaller than 50 KB.')
      const data = await file.text()
      if (!input.isConnected || frozen || $('#intake')?.getAttribute('aria-busy')==='true') return
      if (!/^BEGIN:(?:VCALENDAR|VEVENT)/im.test(data)) throw Error('Choose an .ics file with one appointment.')
      if (input.value && !window.confirm('Replace the commitment text with this calendar event?')) return
      // A calendar replacement starts a fresh editor with no scan undo history.
      home(data)
      start(data)
    } catch(error) { if (input.isConnected) $('#intakeError').innerHTML=note(error.message) }
    finally { importing=false; checkDeparture() }
  }
  if (target.dataset.item && active) updateChecklist(active,target.dataset.item,target.checked)
  if (target.dataset.pack && packDialog) {
    const {p,optional}=packDialog
    const key=target.dataset.pack
    if (!key.startsWith('optional')) updateChecklist(p,key,target.checked)
    else {
      const item=optional[Number(key.slice('optional'.length))]
      p.optionalPacked=p.optionalPacked.filter(text=>text!==item)
      if (target.checked) p.optionalPacked.push(item)
      save()
    }
    updatePackStatus()
  }
})
document.addEventListener('click',async event=>{
  const buttonEl = event.target.closest('button[data-action]')
  if (!buttonEl) return
  const {action,id,index} = buttonEl.dataset
  if (frozen && (!readable.has(action) || buttonEl.disabled)) return
  const plan = id ? state.plans.find(item=>item.id===id) : active
  const profile = allProfiles()[Number(index)]
  switch (action) {
    case 'new':
      if (page!=='new' || ($('#source').dataset.scanned && !$('#source').value && $('#intake').getAttribute('aria-busy')!=='true')) home()
      else $('#source').focus()
      break
    case 'import': $('#file').click(); break
    case 'manual': start($('#source').value,{manual:true}); break
    case 'example':
      if (!$('#source').value.trim() || window.confirm('Use the example instead of the current text?')) start(example(),{sample:true})
      break
    case 'back': if (draft.id) planPage(active); else home(draft.source,draft.scanned); break
    case 'plans': plans(); break
    case 'open': planPage(plan); break
    case 'routines': routines(); break
    case 'morning-settings': {
      const selected=preferredRoutine(state.profiles)
      profileForm(selected.preferred?selected:null,selected,true)
      break
    }
    case 'add-profile': profileForm(); break
    case 'save-profile': {
      const numbers = [...$('#review .numbers').querySelectorAll('input')]
      if (numbers.every(n=>n.reportValidity())) profileForm(null,readReview().duration)
      break
    }
    case 'edit-profile': profileForm(profile,profile); break
    case 'delete-profile':
      modalProfile=profile
      dialog('Delete routine?',`<p>Remove ${esc(profile.name)}? Existing plans keep their times.</p>${button('remove-profile','Delete routine','secondary danger')}`)
      break
    case 'remove-profile': state.profiles=state.profiles.filter(p=>p!==modalProfile); save(); routines(); break
    case 'use-zone':
      $('#review').elements.zone.value=localZone
      $('#review').elements.zone.dispatchEvent(new Event('input',{bubbles:true}))
      break
    case 'edit': review(active); break
    case 'pocket': {
      const preview=popup.querySelector('#cardPreview')
      if (preview && popup.open && !frozen) saveFile(preview.textContent,'text/plain','arrival-card.txt')
      break
    }
    case 'arrival': arrivalCard(plan); break
    case 'departure': showDeparture(plan); break
    case 'travel': case 'morning': case 'updated': case 'apply-travel': case 'unavailable':
    case 'rehearse': case 'copy-questions': adaptive.handle(action,plan); break
    case 'fill-gaps': {
      const key=missingDetails(plan)[0]?.[0] || 'place'
      review(plan)
      const focus=$('#review').elements.namedItem(key)
      const section=focus.closest('details')
      if (section) section.open=true
      focus.focus()
      break
    }
    case 'pack-close': packSurface.close(); break
    case 'plus': $('#delay').dataset.edited='true'; $('#delay').value=Math.min(1440,Math.max(0,Number($('#delay').value))+5); impact(false); break
    case 'now': impact(true); break
    case 'copy': {
      const msg = $('#message')
      const status = $('#copyStatus')
      try { await navigator.clipboard.writeText(msg.value); status.textContent='Copied' }
      catch {msg.select(); status.textContent='Selected. Use Copy on your device.'}
      break
    }
    case 'alerts': await toggleNotifications(); break
    case 'export': download(plan); break
    case 'privacy': privacy(); break
    case 'keep-travel': case 'close': popup.close(); break
    case 'retry': save(); break
    case 'dismiss': clearDue(); break
    case 'delete':
      dialog('Delete this plan?',`<p>This removes the source text, schedule and checklist from this browser. Calendar imports and downloads are separate.</p>${button('remove','Delete permanently','danger secondary')}`)
      break
    case 'remove':
      conflicts=conflicts.filter(c=>c.key!=='plans'||c.id!==active.id)
      if (conflicts.length) showConflict()
      else if (locked) $('#notice').innerHTML=note('Temporary changes only. Reload to check saved records.')
      state.plans=state.plans.filter(p=>p!==active)
      clearDue(active.id)
      active=null
      save()
      plans()
      break
    case 'clear':
      dialog('Erase everything?',`<p>All Be Ready plans, source texts, checklists and custom routines in this browser will be deleted, including data that could not be read.</p>${button('erase','Erase permanently','danger secondary')}`)
      break
    case 'erase':
      try {
        if (localStorage.getItem(storageKey)!==rawSaved) {
          dialog('Plans changed','<p>Reload to check the updated plans before erasing them.</p>')
          break
        }
        localStorage.removeItem(storageKey)
        state={plans:[],profiles:[]}
        if (frozen) for (const el of document.querySelectorAll('header button')) el.disabled=false
        pending=frozen=locked=false
        conflicts=[]
        rawSaved=null
        $('#notice').replaceChildren()
        clearDue()
        home()
      } catch { dialog('Could not erase storage','<p>Check your browser storage settings. Local data may remain.</p>') }
      break
  }
})
if (state.plans.length) plans()
else home()
checkDeparture()
setInterval(tick,5000)
window.addEventListener('pageshow',checkDeparture)
document.addEventListener('visibilitychange',tick)
if ('serviceWorker' in navigator) {
  const offlineFailure=()=>{
    if (!navigator.serviceWorker.controller && !$('#reminder').textContent)
      $('#reminder').innerHTML=note('Offline setup failed. Keep this page open. Check storage space and reload while connected.')
  }
  navigator.serviceWorker.register('./sw.js').then(registration=>{
    const worker=registration.installing
    if (worker) worker.addEventListener('statechange',()=>{
      if (worker.state==='redundant') offlineFailure()
    })
    else if (!registration.active && !registration.waiting) offlineFailure()
  }).catch(offlineFailure)
}
