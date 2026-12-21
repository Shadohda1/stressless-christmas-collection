import { checkCalendar } from './calendar.mjs'
import { calendarForm, today } from './views.mjs'
import {exportPanel,importPanel,readFile,refreshExport,downloadPassport,reuse} from './passport.mjs'
let imported=null
import { start, apply, draft, safeText, kinds, suggest, urgent } from './cases.mjs'
import { unpack, save, storageKey } from './storage.mjs'
import { home, desk, intake, record, button, errors, confirms, privacy, emergency } from './views.mjs'
import { inspect } from './attachment.mjs'

const $ = s => document.querySelector(s)
const main = $('#main')
const dialog = $('#dialog')
const warning = $('#warning')
const status = $('#status')
let items = new Map(), raw = null, current = '', intakeData = {}, frozen = false, timer
const active = () => items.get(current)?.state
function notify(message) {
  clearTimeout(timer)
  status.textContent = message
  timer = setTimeout(()=>{status.textContent=''},5000)
}
function dismiss() {
  imported=null
  dialog.close()
  dialog.replaceChildren()
}
function page(html,title='My cases') {
  dismiss()
  main.innerHTML = html
  document.title = title+' · Reclaim'
  main.focus({preventScroll:true})
  window.scrollTo(0,0)
}
function modal(title,html) {
  dismiss()
  dialog.innerHTML = `<div class="heading"><h2 id="dialog-title">${title}</h2><button data-go="dismiss" class="exit" aria-label="Close dialog">×</button></div>${html}`
  dialog.showModal()
}
function freeze(message) {
  frozen = true
  $('#storage-label').textContent = 'Saving paused'
  warning.innerHTML = `<div class="warning" role="alert">${message} ${button('reload','Reload saved cases','plain')}</div>`
}
try {
  raw = localStorage.getItem(storageKey)
  items = unpack(raw)
} catch {
  freeze('Local records are unavailable or damaged. Saving is paused to protect them. Check browser storage or use Privacy & storage to erase all cases.')
}
window.addEventListener('storage',e=>{
  if (e.key === storageKey || e.key===null) {
    dismiss()
    items = new Map()
    raw = null
    current = ''
    if (main.querySelector('.desk, .list')) {
      showHome()
    }
    freeze('Storage changed in another tab. Reload before making updates.')
  }
})
function persist(next) {
  if (frozen) throw Error('Saving is paused. Reload your saved cases before making changes.')
  try {
    raw = save(localStorage,raw,next)
    items = next
  } catch (error) {
    if (error.message==='stale') freeze('Storage changed in another tab. Reload before making updates.')
    throw Error('Update not saved. Check available browser storage or reload your saved cases.')
  }
}
function showHome() {
  current = ''
  intakeData = {}
  const rows = Array.from(items,([id,entry])=>[id,entry.state])
  const priorityDate = c => [c.due, c.cycleDue, c.reminder].filter(Boolean).sort()[0] || 'z'
  rows.sort(([,a],[,b])=>Number(a.closed)-Number(b.closed) || Number(!!b.failed)-Number(!!a.failed) ||
    priorityDate(a).localeCompare(priorityDate(b)) || b.activity.at(-1).date-a.activity.at(-1).date)
  page(home(rows,rows.some(([,c])=>c.demo)))
}
function showCase(id) {
  current = id
  intakeData = {}
  page(desk(active()),active().demo?'Controlled demo':'Case details')
}
function create(data,demo=false,id=crypto.randomUUID()) {
  const time = Date.now()
  if (!demo) data = {...data, schema:2}
  const state = start(data,demo,time)
  persist(new Map(items).set(id,{state,journal:[{data,time,demo}]}))
  showCase(id)
}
function update(data) {
  const time = Date.now()
  const item = items.get(current)
  if (data.type==='approve') data.snapshot=draft(item.state)
  if (data.type==='cycle') data.checkedOn=new Date(time-new Date(time).getTimezoneOffset()*60000).toISOString().slice(0,10)
  const state = apply(item.state,data,time)
  if (state === item.state) {
    dismiss()
    notify('That credit is already recorded. Your balance is unchanged.')
    return
  }
  persist(new Map(items).set(current,{state,journal:[...item.journal,{data,time}]}))
  showCase(current)
  if (data.type==='remind' || data.type==='note' || data.type==='evidence') notify('Saved on this device.')
}
function showError(error) {
  const target = (dialog.open ? dialog : main).querySelector('.error')
  if (target) {
    target.textContent = error.message
    target.scrollIntoView({block:'nearest'})
  } else if (dialog.open) {
    modal('Couldn’t save',errors)
    dialog.querySelector('.error').textContent=error.message
  } else notify(error.message)
}
function confirmAction(arg) {
  const [title,info,action] = confirms[arg]
  modal(title,`<p>${info}</p>${errors}<div class="actions">${button('done:'+arg,action,'primary')}${button('dismiss','Cancel','plain')}</div>`)
}
function finish(arg) {
  if (arg==='delete') {
    const next = new Map(items)
    next.delete(current)
    persist(next)
    showHome()
  } else if (arg==='clear') {
    if (frozen) {
      if (localStorage.getItem(storageKey)!==raw) throw Error('Storage changed. Reload before erasing your cases.')
      localStorage.removeItem(storageKey)
      location.reload()
    } else {
      persist(new Map())
      showHome()
    }
  } else if (arg==='restart') create({},true,current)
  else update({type:arg})
}
async function copyLetter() {
  if (active().phase!=='approved' || !active().approved) return
  try {
    await navigator.clipboard.writeText(active().approved)
    notify('Approved letter copied. No message sent.')
  } catch {
    const range = document.createRange()
    range.selectNodeContents($('.letter'))
    window.getSelection().removeAllRanges()
    window.getSelection().addRange(range)
    notify('Clipboard unavailable. Use your device’s Copy command on the selected text.')
  }
}
function exportFollowUp(date) {
  const c=active()
  if (!c || c.closed || c.demo || frozen) throw Error('Open an active personal case first.')
  if (!date || date<today()) throw Error('Choose today or a future date.')
  const text=checkCalendar(date,crypto.randomUUID().replaceAll('-',''))
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([text],{type:'text/calendar;charset=utf-8'}))
  link.download='follow-up.ics'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),15000)
  dismiss()
  notify('Import the file into your calendar to finish. No alert was set here.')
}
function go(route) {
  const [name,arg] = route.split(':')
  switch (name) {
    case 'home': return showHome()
    case 'new': intakeData = {kind:arg}; return page(intake(intakeData),'New case')
    case 'intake': return page(intake(intakeData),'New case')
    case 'case': return showCase(arg)
    case 'calendar': {
      const c=active()
      if (c && !c.demo && !c.closed) modal('Calendar follow-up',calendarForm(c))
      return
    }
    case 'passport': {
      modal('Advocacy Passport',exportPanel(active()))
      return refreshExport($('#shareCase'),active())
    }
    case 'import': return modal('Import passport',importPanel())
    case 'reuse': {
      if (!imported) throw Error('Choose a file to review first.')
      intakeData=reuse(imported)
      return page(intake(intakeData),'New case')
    }
    case 'privacy': return modal('Privacy & storage',privacy)
    case 'urgent': intakeData={}; return page(emergency,'Card emergency')
    case 'demo': {
      const existing = [...items].find(([,item])=>item.state.demo)
      return existing ? showCase(existing[0]) : create({},true)
    }
    case 'act': return update({type:arg})
    case 'record': return modal(...record(arg,active()))
    case 'confirm': return confirmAction(arg)
    case 'done': return finish(arg)
    case 'dismiss': return dismiss()
    case 'copy': return copyLetter()
    case 'reload': return location.reload()
  }
}
document.addEventListener('click',e=>{
  const target = e.target.closest('[data-go]')
  if (target) try { go(target.dataset.go) } catch (error) { showError(error) }
})
dialog.addEventListener('cancel',e=>{e.preventDefault(); dismiss()})
function read(form) {
  const data = Object.fromEntries(new FormData(form))
  for (const el of form.querySelectorAll('[type=checkbox]')) data[el.name]=el.checked
  return data
}
document.addEventListener('change',e=>{
  if (e.target.form?.id==='intake' && e.target.name==='safety' && e.target.value==='urgent') go('urgent')
})
document.addEventListener('input',e=>{
  const form = e.target.form
  if (form?.id==='intake') {
    if (e.target.name==='story' || e.target.name==='merchant') form.elements.safety.value=''
    const {kind,story} = read(form)
    const suggested = suggest(story)
    const tip = $('#suggestion')
    tip.textContent = suggested==='urgent' ? 'For urgent card issues, contact your bank now.' :
      !kind && story.trim() ? 'Suggested · '+kinds[suggested][0] : ''
    if (suggested==='urgent') tip.insertAdjacentHTML('beforeend',' '+button('urgent','Official help','inline'))
  }
  if (form?.id==='terms') {
    const {consent,...fields} = read(form)
    Object.assign(intakeData,fields)
  }
})
document.addEventListener('submit',e=>{
  e.preventDefault()
  const form = e.target
  if (form.id==='calendar') {
    try {exportFollowUp(form.elements.date.value)} catch (error) {showError(error)}
    return
  }
  if (form.id==='shareCase') {
    try {downloadPassport(form,active(),e.submitter?.value)} catch (error) {showError(error)}
    return
  }
  const data = read(form)
  if (Object.values(data).some(t=>typeof t==='string' && urgent(t))) return go('urgent')
  try {
    if (form.id==='intake') {
      if (data.safety==='urgent') return go('urgent')
      safeText(data.story,420)
      if (data.safety!=='routine') throw Error('Choose the card and payment safety answer to continue.')
      intakeData = {...intakeData, story:safeText(data.story,420), merchant:safeText(data.merchant,60),kind:data.kind||suggest(data.story)}
      return page(intake(intakeData,true),'Set terms')
    }
    if (form.id==='terms' && data.consent) {
      return create({...intakeData,...data})
    }
    if (form.id==='record') {
      const type = form.dataset.type
      if (type==='evidence') {
        if ($('#image').files.length && !$('#preview img')) throw Error('Choose a valid image or clear the selection.')
        data.image = !!$('#preview img')
      }
      update({type,...data})
    }
  } catch (error) { showError(error) }
})
dialog.addEventListener('change',async e=>{
  if (e.target.id==='passportInput') {
    imported=null
    const input=e.target
    const file=input.files[0]
    try {
      const record=await readFile(input)
      if (input.isConnected && input.files[0]===file) imported=record
    } catch (error) {
      if (input.isConnected && input.files[0]===file) showError(error)
    }
    return
  }
  if (e.target.form?.id==='shareCase' && e.target.name!=='reviewed') {
    e.target.form.elements.reviewed.checked=false
    try {refreshExport(e.target.form,active())} catch (error) {showError(error)}
    return
  }
  if (e.target.id!=='image') return
  const input = e.target
  const file = input.files[0]
  const preview = $('#preview')
  preview.replaceChildren()
  if (!file) return
  preview.textContent = 'Checking image…'
  try {
    const image = await inspect(file)
    if (input.files[0]===file) preview.replaceChildren(image)
  } catch {
    if (input.files[0]===file) {
      input.value=''
      preview.textContent='Unable to preview. Choose a static PNG or JPEG under 3 MB and 16 megapixels. This image was removed.'
    }
  }
})
showHome()
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(()=>{notify('Offline setup unavailable. Keep this page open to continue.')})
}
