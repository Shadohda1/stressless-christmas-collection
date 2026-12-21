import { birthdayPlan, currentAge, todayLocal, upcoming, validDirectory, calendar } from './birthdays.mjs'
import { rides, isRide, rideQuery, compareRides } from './rides.mjs'
import { money, parseAmount, person, interests, kits, rank, productById } from './logic.mjs'
import { btn, esc, itemForm, personForm, buyReport } from './views.mjs'
import { icon } from './icons.mjs'
import { rating } from './ratings.mjs'

const dateLabel=iso=>new Date(iso+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'})
const months='January February March April May June July August September October November December'.split(' ')
const ageInput=age=>`<label>Age now<input name="age" type="number" required min="0" max="120" inputmode="numeric" value="${age}"></label>`
const budgetInput=amount=>`<label>Under ($)<input name="cap" type="number" min="0.01" max="99999.99" step="0.01" required inputmode="decimal" value="${amount}"></label>`
const colorInput=color=>`<label>Favorite color (optional)<input name="color" maxlength="24" placeholder="Any color" value="${esc(color)}"></label>`
const checkbox=(name,checked,text)=>`<label class="choice"><input name="${name}" type="checkbox" ${checked?'checked':''}>${text}</label>`
const errorBox='<p class="warning formError" role="alert"></p>'
const announceError=(form,message)=>{form.querySelector('.formError').textContent=message}
const profileAt=(p,today)=>({...p,age:currentAge(p,today)})
const likes=p=>interests.filter(t=>p.wish.toLowerCase().split(/[^a-z0-9]+/).includes(t))
const asPlannerPerson=p=>person(p.name,p.age,p.cap-1,likes(p))
const link=(url,name)=>`<a class="link" href="${esc(url)}" rel="noopener noreferrer">${esc(name)} ↗</a>`

function editor(p,i) {
  const [month,day]=(p?.birthday||'').split('-')
  return `<form data-form="profile" data-index="${i}" autocomplete="off">
    <p class="muted">Saved in this browser. Use a nickname on shared devices.</p>
    <label>Name or nickname<input name="name" required maxlength="32" value="${esc(p?.name||'')}"></label>
    <div class="pair">${ageInput(p?.age??'')}${budgetInput(p?p.cap/100:'')}</div>
    <label>Interests or gift ideas<input name="wish" maxlength="100" placeholder="Riding toys, animals, books…" value="${esc(p?.wish||'')}"></label>
    ${colorInput(p?.color||'')}
    <fieldset><legend>Birthday (optional)</legend>
      <div class="pair"><label>Month<select name="month"><option value="">None</option>${months.map((m,j)=>`<option value="${j+1}" ${j+1===Number(month)?'selected':''}>${m}</option>`).join('')}</select></label>
      <label>Day<input name="day" type="number" min="1" max="31" inputmode="numeric" value="${Number(day)||''}"></label></div>
    </fieldset>
    <p class="muted">Add a month and day to update age each birthday. Feb 29 falls on Feb 28 in shorter years. Leave both blank to remove a date.</p>
    ${checkbox('remind',!p?.birthday||p.remind,'Remind me in CartWise 14 and 7 days before a saved birthday')}
    ${errorBox}<button type="submit" class="solid">Save person</button>
  </form>`
}
function profileCard(p,i,today) {
  const b=birthdayPlan(p.birthday,today)
  return `<article class="sheet savedPerson">
    <div class="person"><span class="avatar" aria-hidden="true">${esc(Array.from(p.name)[0].toUpperCase())}</span>
      <div><h2>${esc(p.name)}</h2><span>Age ${currentAge(p,today)} · Under ${money(p.cap)}</span></div>
      ${btn('profile:'+i,icon('edit'),'edit','aria-label="Edit '+esc(p.name)+'"')}</div>
    <p>${esc([p.wish,p.color].filter(Boolean).join(' · ')||'Open to gift ideas')}</p>
    <div class="birthdayInfo">${icon('date')} <div>${b?`<strong>${months[+p.birthday.slice(0,2)-1]} ${+p.birthday.slice(3)}</strong> · ${p.remind?'Reminders on':'Reminders off'}
    ${p.remind?`<p class="muted">For ${dateLabel(b.date)} · reminders ${dateLabel(b.fortnight)} &amp; ${dateLabel(b.week)}</p>`:''}`:
      btn('profile:'+i,'Add birthday for reminders','link')}</div></div>
    <div class="peopleActions">${btn('giftFor:'+i,icon('search')+' Find a gift','solid')}
    ${b?btn('calendar:'+i,'Phone calendar'):''}
    ${btn('forget:'+i,'Remove','subtle')}</div></article>`
}
export function peoplePage(state) {
  const today=todayLocal(),full=state.directory.length>=100
  return `<section class="directory">
    <div class="eyebrow">Your gift book · On this device</div>
    <h1>People</h1><p>Keep their favorites for the next birthday, holiday or just because.</p>
    <div class="peopleActions">${btn('profile:-1',icon('plus')+' Save a person','solid',full?'disabled':'')}
    ${state.people.length?btn('copyPeople','Copy from gift planner','line',full?'disabled':''):''}</div>
    ${full?'<p>All 100 spaces are used.</p>':''}
    <div class="savedGrid">${state.directory.map((p,i)=>profileCard(p,i,today)).join('')}</div>
    <section class="sheet birthdayHelp"><h2>Birthday reminders</h2>
    <p>CartWise asks about a gift 14 days and 7 days ahead. If you miss a reminder, it appears on your next visit through the birthday.</p>
    <p>For alerts with the app closed, add a birthday and import the phone calendar file. Check alerts in your calendar. Saved people stay in this browser and do not sync across devices.</p>
    <p id="permissionStatus" role="status">${notificationStatus(state)}</p>
    ${btn('notify',state.notify?'Turn off device alerts':'Enable alerts while open')}</section></section>`
}
export function alertCards(state,today) {
  return upcoming(state.directory,today).map(({p,i,days})=>`<div class="sheet prompt">
    <div>${icon('gift')} <strong>${esc(p.name)}’s birthday is ${days===0?'today':days===1?'tomorrow':'in '+days+' days'}.</strong>
    Would you like me to find a gift?</div>
    <div class="peopleActions">${btn('giftFor:'+i,'Find a gift','solid') }${btn('later:'+i,'Not now','subtle')}</div>
  </div>`).join('')
}

function rideForm(q,i) {
  return `<form data-form="rides" data-index="${i}" autocomplete="off">
    <div class="pair">${ageInput(q.age)}${budgetInput(q.budget)}</div>
    <label>Ride type<select name="kind">${[['any','All riding toys'],['bike','Bikes only'],['scooter','Scooters only']].map(([v,label])=>
      `<option value="${v}" ${q.kind===v?'selected':''}>${label}</option>`).join('')}</select></label>
    ${colorInput(q.color)}
    <div class="pair"><label>Rider weight (lb, optional)<input name="weight" type="number" min="1" max="1500" step="any" inputmode="decimal"></label>
    <label>Gear &amp; extras ($)<input name="gear" type="number" required min="0" max="99999.99" step="0.01" inputmode="decimal" value="0"></label></div>
    ${checkbox('powered',q.powered,'Must have a motor')}
    <p class="muted">Check these filters before comparing. Only the fields shown are checked. Color is a preference. For two wheels, confirm balance and safe braking first.</p>
    ${errorBox}<button class="solid">Compare rides</button></form>`
}
function rideResults(filters) {
  const {matches,excluded}=compareRides(filters)
  const type={any:'All riding toys',scooter:'Scooters',bike:'Bikes'}[filters.kind]
  return `<p class="searchNote">${type}${filters.powered?' · Motor required':''} · Age ${filters.age} · Under ${money(filters.cap)} · ${esc(filters.color||'Any color')}${filters.color?' preferred':''} · ${money(filters.gear)} set aside for extras. ${filters.weight?filters.weight+' lb rider.':'Rider weight unchecked.'}</p>
   ${!matches.length?'<h3>Hold off on buying</h3><p>No verified match for those filters.</p>':''}
   ${matches.map(({item,match,room},i)=>`<article class="ride">
     <div class="rideHead"><div><div class="eyebrow">${i?'Alternative':'Lowest eligible price'} · ${match?'Color match':item.color}</div>
       <h3>${item.name}</h3><strong>${money(item.cents)}</strong> at ${item.store} · ${item.color}
       <p class="muted">Ages ${item.age}+ · Up to ${item.weight} lb</p></div>
       <figure><img alt="" width="130" height="100" src="./scooter.svg"><figcaption>Illustration</figcaption></figure></div>
     ${rating(item.id)}
     <p>${item.reason}</p>
     <p class="caution"><strong>Before you buy</strong> ${item.catch}</p>
     <p>${money(room)} below your limit after entered extras. Check fit and allow for a CPSC-standard bicycle helmet plus knee and elbow pads.</p>
     <details><summary>Costs, safety &amp; returns</summary><p>No battery or subscription required. ${item.terms} No delivery, stock or recall confirmation. Long-term reliability unverified.</p>
     <div class="sources">${item.maker?link(item.maker,'Razor specs'):''}${link('https://www.cpsc.gov/s3fs-public/5026.pdf','CPSC scooter gear') }${link('https://www.cpsc.gov/Recalls','Check recalls')}</div></details>
     <div class="peopleActions">${btn('rideItem:'+item.id+':'+filters.gear,'Add to list…','line')}${link(item.url,'View at '+item.store)}</div>
     </article>`).join('')}
   <h3>What didn’t make the cut</h3>
   ${excluded.map(({item,why})=>`<div class="exclusion">${item.kind==='bike'?'<img src="./bike.svg" alt="Bike illustration" width="78" height="66">':''}<div>${link(item.url,item.name)}<p>${why.join(' · ')}</p>${rating(item.id,true)}</div></div>`).join('')||'<p>All checked options fit.</p>'}
   <p class="note">US listing snapshots · Dec 20, 2026. Confirm tax, shipping and gear at checkout. Illustrations are examples. Searching here leaves your shared plan unchanged.</p>`
}
function savedSuggestions(p,i) {
  const model=asPlannerPerson(p)
  const ideas=rank(kits,model).filter(r=>!r.reasons.length&&(!p.wish || r.matched.length)).slice(0,3)
  return `<p>Age ${p.age} · Under ${money(p.cap)} · ${esc(p.wish||'Any interest')}</p>
   <p class="muted">Building sets matched by age, price and interests. Color and delivery unconfirmed. Review requirements in the planner.</p>
   ${ideas.map(r=>`<details><summary>${esc(productById.get(r.id).name)} · ${money(r.cents)}</summary>${buyReport(productById.get(r.id),r)}</details>`).join('')||'<p>No matching set in this catalog.</p>'}
   <div class="peopleActions">${btn('ridesFor:'+i,'Riding toys') }${btn('find','Search catalog') }${btn('profile:'+i,'Edit person')}</div>`
}

function notificationStatus(state) {
  if(!globalThis.Notification || !globalThis.navigator?.serviceWorker) return 'Device alerts unavailable. Use the in-app reminders or calendar file.'
  if(Notification.permission==='denied') return 'Alerts blocked in browser settings. Calendar reminders are still available.'
  return state.notify && Notification.permission==='granted'?
    'Device alerts enabled while CartWise is visible. Names stay out of notifications.':
    'Optional device alerts omit names and require this app to stay visible.'
}
export function peopleTools({state,show,refresh,save,go,dialog,storage}) {
  const alerts=document.querySelector('#birthdayAlerts')
  let alertHTML='',busy=false,day=todayLocal(),generation=0
  const fresh=()=>!storage.textContent
  const status=msg=>{
    const el=document.querySelector('#permissionStatus')||document.querySelector('#announce')
    el.textContent=msg
  }
  async function toggleNotifications() {
    const version=++generation
    if(!fresh()) return status('Reload your saved plan before changing device alerts.')
    if(state.notify) state.notify=false
    else {
      if(!window.Notification || !navigator.serviceWorker || Notification.permission==='denied') return status(notificationStatus(state))
      try {
        const permission=await Notification.requestPermission()
        if(version!==generation || !fresh()) return
        if(permission!=='granted') return status('Permission not granted. In-app reminders and calendar export still work.')
        state.notify=true
      } catch {return status('Alerts unavailable. Try adding reminders to your phone calendar.')}
    }
    refresh('Device alert preference updated.')
  }
  async function check() {
    const today=todayLocal()
    const html=fresh()?alertCards(state,today):''
    if(html!==alertHTML) {alerts.innerHTML=html; alertHTML=html}
    if(busy || !fresh() || !state.notify || !window.Notification || Notification.permission!=='granted' ||
       !navigator.serviceWorker || document.visibilityState!=='visible') return
    const due=upcoming(state.directory,today).filter(a=>a.p.sent!==a.key)
    if(!due.length) return
    busy=true
    try {
      const reg=await navigator.serviceWorker.getRegistration()
      if(!reg?.active || !reg.showNotification) return status('Device alerts unavailable. Check the app or import the calendar file.')
      if(!state.notify || !fresh() || today!==todayLocal()) return
      const current=upcoming(state.directory,today).filter(a=>a.p.sent!==a.key)
      if(!current.length) return
      await reg.showNotification('Birthday reminder',{body:'Would you like to find a gift? Open CartWise to see who’s coming up.',tag:'cartwise-birthday'})
      if(!fresh() || !state.notify) return
      for(const {p,key} of current) if(state.directory.includes(p)) p.sent=key
      save()
    } catch {status('Alert delivery unavailable. Check the app or import the calendar file.')}
    finally {busy=false}
  }
  function tick() {
    if(todayLocal()!==day && !dialog.open && document.querySelector('.directory') && !document.querySelector('.directory :focus')) {
      day=todayLocal()
      go('people')
    } else check()
  }
  window.addEventListener('focus',tick)
  document.addEventListener('visibilitychange',tick)
  setInterval(tick,60000)
  navigator.serviceWorker?.addEventListener('message',event=>{
    if(event.source===navigator.serviceWorker.controller && event.data==='open-birthdays' && !dialog.open) go('people')
  })
  function select(verb,arg,i,extra) {
    const today=todayLocal(),list=state.directory,original=list[i]
    const p=original?profileAt(original,today):null
    switch(verb) {
      case 'notify': return toggleNotifications()
      case 'profile': return show(p?'Edit saved person':'Save a person',editor(p,i))
      case 'copyPeople': return show('Copy from gift planner','<p>Copy name, age, interests and budget. The copy is independent. Review the new strict price limit and add a birthday.</p><div class="peopleActions">'+state.people.map((q,j)=>btn('copyProfile:'+j,esc(q.name))).join('')+'</div>')
      case 'copyProfile': {
        const q=state.people[i]
        return show('Save a person',editor({...q,wish:q.likes.join(', ').slice(0,100)},-1))
      }
      case 'useSaved': return show('Use a saved person',list.map((q,j)=>btn('plannerPerson:'+j,esc(q.name)+' · Age '+currentAge(q,today))).join(' '))
      case 'plannerPerson':
        if(p.age>120 || p.cap<1) return show('Check age and limit',editor(p,i))
        return show('Add to building-set plan','<p>Only matching building interests transfer. Check the limits and requirements before adding. For riding toys, search from People.</p>'+personForm(asPlannerPerson(p),-1))
      case 'forget': return show('Remove '+p.name+'?',`<p>Delete this saved person and their in-app reminders? Planner copies, shopping items and imported calendar events stay separate.</p>
        <div class="actions">${btn('close','Cancel') }${btn('forgetYes:'+i,'Remove person','danger')}</div>`)
      case 'forgetYes':
        list.splice(i,1)
        return refresh('Saved people updated.')
      case 'later': {
        const a=upcoming(list,today).find(row=>row.i===i)
        if(a) original.dismissed=a.key
        return refresh('Reminder dismissed.')
      }
      case 'calendar': return show('Phone calendar',`<form data-form="calendar" data-index="${i}">
        <p>Import these reminders into your calendar to get alerts when CartWise is closed. Check that the calendar allows notifications.</p>
        <p>At 9 AM local time, 14 and 7 days before each of the next five birthdays. Past reminders are skipped. The dates can reveal the birthday to anyone with calendar access.</p>
        ${checkbox('include',false,'Include the saved name in the event titles')}
        <p>Import once. Editing or deleting a person won’t change events already imported. Remove old events in your calendar before importing again.</p>
        ${errorBox}<button class="solid">Download reminders (.ics)</button></form>`)
      case 'giftFor':
      case 'ridesFor': {
        if(p.age>120 || p.cap<1) return show('Check age and limit',editor(p,i))
        if(verb==='giftFor'&&!isRide(p.wish)) return show('Gifts for '+p.name,savedSuggestions(p,i))
        const q=rideQuery(p.wish,p)
        if(verb==='ridesFor') return show('Compare riding toys',rideForm(q,i))
        const filters={...q,age:p.age,cap:p.cap,gear:0,weight:null}
        return show('Rides for '+p.name,btn('ridesFor:'+i,'Adjust filters')+rideResults(filters))
      }
      case 'rideSearch': {
        const form=document.querySelector('#finder')
        const value=form.elements.recipient.value
        const recipient=value===''?null:state.people[Number(value)]
        return show('Compare riding toys',rideForm(rideQuery(form.elements.query.value,recipient),-1))
      }
      case 'rideItem': {
        const item=rides.find(r=>r.id===arg)
        if(!item?.cents) return
        const gear=Number(extra)
        if(!Number.isInteger(gear)||gear<0||item.cents+gear>9999999) return
        const note=gear?'<p class="searchNote">'+money(item.cents)+' for the ride plus '+money(gear)+' reserved for gear and extras. Adjust this total if gear is already on your list.</p>':''
        return show('Add to shopping list',note+itemForm({name:item.name+' · '+item.color+' · '+item.store+(gear?' + extras':''),cents:item.cents+gear,bought:false},-1))
      }
      default:return false
    }
  }
  function submit(type,form,data) {
    const i=Number(form.dataset.index),prior=state.directory[i],today=todayLocal()
    if(type==='profile') {
      const birthday=[data.get('month'),data.get('day')].filter(Boolean).map(s=>s.padStart(2,'0')).join('-')
      try {birthdayPlan(birthday,today)}
      catch {return announceError(form,'Enter a valid month and day, or clear both fields.')}
      const p={id:prior?.id??crypto.randomUUID(),name:data.get('name').trim(),age:Number(data.get('age')),
        cap:parseAmount(data.get('cap')),wish:data.get('wish').trim(),color:data.get('color').trim(),birthday,
        asOf:today,remind:!!birthday && data.has('remind'),
        dismissed:birthday===prior?.birthday?prior.dismissed:'',sent:birthday===prior?.birthday?prior.sent:''}
      const next=state.directory.slice()
      if(i===-1) next.push(p)
      else next[i]=p
      if(next.some((other,j)=>j!==(i===-1?next.length-1:i) && other.name.normalize().toLowerCase()===p.name.normalize().toLowerCase()))
        return announceError(form,'This name is already saved. Add an initial to tell them apart, or edit the saved person.')
      if(!validDirectory(next)) return announceError(form,'Enter a name and plain text preferences. Up to 100 people can be saved.')
      state.directory=next
      return refresh('People updated.')
    }
    if(type==='calendar') {
      try {
        const ics=calendar(prior,new Date(),data.has('include'))
        const a=document.createElement('a')
        a.href=URL.createObjectURL(new Blob([ics],{type:'text/calendar;charset=utf-8'}))
        a.download='birthday-reminders.ics'
        a.click()
        setTimeout(()=>URL.revokeObjectURL(a.href),60000)
        announceError(form,'Import the downloaded file and check the alerts in your calendar.')
      } catch {announceError(form,'Could not prepare the file. Your saved person is unchanged.')}
      return
    }
    if(type==='rides') {
      const gear=parseAmount(data.get('gear'))
      if(gear===null) return announceError(form,'Check the cost of extras. Use at most two decimal places.')
      const filters={age:Number(data.get('age')),cap:parseAmount(data.get('cap')),gear,
        color:data.get('color').trim(),weight:data.get('weight')?Number(data.get('weight')):null,
        kind:data.get('kind'),powered:data.has('powered')}
      const header=prior?'Rides for '+prior.name:'Riding toys'
      const box=document.createElement('div')
      box.innerHTML=rideForm({...filters,budget:filters.cap/100},i)
      box.querySelector('[name="weight"]').defaultValue=filters.weight??''
      box.querySelector('[name="gear"]').defaultValue=gear/100
      show(header,'<details class="rideFilters"><summary>Adjust filters</summary>'+box.innerHTML+'</details><div id="rideResults">'+rideResults(filters)+'</div>')
      const details=document.querySelector('.rideFilters')
      details.addEventListener('input',()=>{
        const results=document.querySelector('#rideResults')
        results.innerHTML='<p class="note">Choose Compare rides to update these results.</p>'
      })
      return
    }
    return false
  }
  return {select,submit,check,reset(){generation++;check()}}
}
