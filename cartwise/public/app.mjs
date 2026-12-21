import { peoplePage, peopleTools } from './people.mjs'
import { reservedForItems } from './logic.mjs'
import { validExtras } from './extras.mjs'
import { itemForm } from './views.mjs'
import { deviceKind } from './finder.mjs'
import { discover } from './discovery.mjs'
import { plan, initial, person, validate, giftNeeds, deviceNeeds, budgetEdit, parseAmount, record, devices,
  productById, rank, money, giftStale, deviceStale, sliderMax, lowerCost, withoutPerson } from './logic.mjs'
import { finder, matches, giftPage, phonePage, listPage, cards, summary, saveLabel, compare,
  occasionForm, personForm, btn, esc, stressDialog, stressResults, proposal, buyReport } from './views.mjs'
import { icon } from './icons.mjs'

const $=selector=>document.querySelector(selector)
const storageKey='cartwise-plan-v1'
const pages={gifts:['Gift planner','gift',giftPage],phone:['Device comparison','phone',phonePage],list:['Shopping list','list',listPage],people:['People','user',peoplePage]}
const main=$('main'), dialog=$('dialog')
let saved=null
const state=load()
state.extras??=[]
state.directory??=[]
state.notify??=false
let page='gifts'
let result=plan(state)
let searchDraft=null
let lightsPaused=false
function updateTree() {
  const button=$('[data-action="treeLights"]')
  if(!button) return
  button.closest('.winterDecor').classList.toggle('paused',lightsPaused)
  button.title=lightsPaused?'Play tree lights':'Pause tree lights'
  button.setAttribute('aria-label',button.title)
}
const directory=peopleTools({state,show,refresh,save,go,dialog,storage:$('#storage')})

function storageIssue(message) {
  $('#storage').textContent=message+' Changes stay in this tab. Keep a copy of your edits before reloading. Local data has reset options.'
}
function load() {
  try {
    const raw=localStorage.getItem(storageKey)
    saved=raw
    if(raw===null) return initial()
    const data=JSON.parse(raw)
    if(validate(data)) return data
    storageIssue('The saved plan is incompatible. Opening a sample without overwriting your copy.')
  } catch {
    storageIssue('Could not access the saved plan. Opening a sample.')
  }
  return initial()
}
function save() {
  if($('#storage').textContent) return
  try {
    if(!validate(state)) throw new Error('Invalid plan')
    if(localStorage.getItem(storageKey)!==saved) return storageIssue('Another tab changed this plan. Reload to see it.')
    const next=JSON.stringify(state)
    localStorage.setItem(storageKey,next)
    saved=next
  } catch { storageIssue('Could not save the plan.') }
}
function clearView() {
  if(dialog.open) dialog.close()
  $('#modal').replaceChildren()
  $('#announce').replaceChildren()
  $('#storage').replaceChildren()
  Object.assign(state,initial(false))
  saved=null
  directory.reset()
  go('gifts')
}
window.addEventListener('storage',event=>{
  if(event.key!==storageKey && event.key!==null) return
  if(event.newValue===null) return clearView()
  storageIssue('Saved data changed in another tab. Reload for that version.')
  directory.reset()
})
function nav(model=state, proposal=result) {
  const count=(state.gifts?.filter(Boolean).length||0)+(state.device?1:0)+state.extras.length
  const stale=giftStale(model,proposal)||deviceStale(model)
  $('nav').innerHTML=Object.entries(pages).filter(([key])=>key!=='phone').map(([key,[name,glyph]])=>btn('page:'+key,
    icon(glyph)+name+(key==='list'&&count?' <span class="count">'+count+(stale?' *':'')+'</span>':''),
    'tab',key===page?'aria-current="page"':'')).join('')
  $('#privacy').innerHTML=icon('lock')+'<span>Local data</span>'
}
function render() {
  result=plan(state)
  document.title=pages[page][0]+' · CartWise'
  nav()
  main.innerHTML=pages[page][2](state,result,searchDraft)
  if(page==='gifts') {feedback(); updateTree()}
  directory.check()
}
function go(next,draft=null) {
  searchDraft=draft
  baseline=null
  page=next
  render()
  main.focus({preventScroll:true})
  window.scrollTo(0,0)
}
function feedback(old=null, model=state, proposed=result) {
  const state=model, result=proposed
  const notes=[]
  if(old) {
    const changes=[]
    if(old.picks.length<state.people.length) {
      notes.push('Added '+state.people.at(-1).name+'. We checked the whole plan against '+money(state.budget)+'.')
    }
    result.picks.forEach((pick,i)=>{
      const before=old.picks[i]
      if(pick?.id===before?.id) return
      const previous=before?productById.get(before.id).name:'no pick'
      const next=pick?productById.get(pick.id).name:'no pick'
      changes.push(state.people[i].name+' from '+previous+' to '+next)
    })
    if(changes.length) notes.push('Updated picks · '+changes.join(' · ')+'.')
    else if(result.count && result.count===state.people.length) notes.push('Same picks. Every gift still fits its limits.')
  }
  if(state.extras.length) notes.push(money(reservedForItems(state))+' reserved for personal items on your shopping list.')
  if(result.count!==state.people.length) notes.push('Some people have no pick. Review their options below.')
  if(giftStale(state,result)) {
    const kept=state.gifts.filter((r,i)=>r && r.id===result.picks[i]?.id).length
    notes.push('Your saved list is out of date. '+kept+' saved picks retained. Review changes before updating.')
  }
  if(state.date<new Date().toLocaleDateString('sv-SE')) notes.push('The deadline has passed. Edit the occasion to set a new date.')
  $('#feedback').textContent=notes.join(' ')
}
let baseline=null
function drawBudget(model,proposed,old,fromSlider=false) {
  if(!fromSlider) {
    const slider=$('#slider')
    slider.max=sliderMax(model.budget)
    $('#upper').textContent=money(Number(slider.max)*100)
    slider.value=model.budget/100
  }
  $('#summary').innerHTML=summary(model,proposed)
  $('#cards').innerHTML=cards(model,proposed)
  const saveButton=$('[data-action="save"]')
  saveButton.disabled=!proposed.count
  saveButton.innerHTML=saveLabel(model,proposed)
  feedback(old,model,proposed)
  nav(model,proposed)
}
function previewBudget(field) {
  const {preview,valid}=budgetEdit(state.budget,field.value)
  const model={...state,budget:preview}
  drawBudget(model,valid?plan(model):result,valid?result:null)
  if(!valid) $('#feedback').textContent='Budget unchanged. Enter $0 to $99,999.99 with at most two decimal places.'
}
function finishBudget(field) {
  const {preview,valid}=budgetEdit(state.budget,field.value)
  if(!valid) {
    previewBudget(field)
    field.value=state.budget/100
  } else if(state.budget!==preview) {
    state.budget=preview
    result=plan(state)
    save()
  }
}
function show(title,content) {
  $('#modal').innerHTML=`<div class="modalhead"><h2 id="modalTitle" tabindex="-1">${esc(title)}</h2>
    ${btn('close',icon('close'),'edit','aria-label="Close"')}</div>${content}`
  if(!dialog.open) dialog.showModal()
  dialog.scrollTop=0
  $('#modalTitle').focus({preventScroll:true})
}
function refresh(message,old,returnToPlan=false) {
  if(dialog.open) dialog.close()
  const trigger=document.activeElement?.dataset?.action
  save()
  // A nested gift search can start on the list or a device page. Never
  // leave a name, age or previous recommendation behind after a profile edit.
  if(returnToPlan && page!=='gifts') go('gifts')
  else render()
  if(old && page==='gifts') feedback(old)
  const restore=trigger && $('[data-action="'+trigger+'"]')
  if(restore) restore.focus({preventScroll:true})
  else main.focus({preventScroll:true})
  $('#announce').textContent=$('#storage').textContent?'Changes in this tab only. '+$('#storage').textContent:message
}
function readProfile(data,features) {
  return {age:Number(data.get('age')),cap:parseAmount(data.get('cap')),
    must:features.filter(f=>data.get(f)==='must'),prefer:features.filter(f=>data.get(f)==='prefer')}
}
document.addEventListener('submit',event=>{
  event.preventDefault()
  const form=event.target
  const data=new FormData(form)
  const type=form.dataset.form
  if(data.has('cap') && parseAmount(data.get('cap'))===null) {
    const field=form.elements.namedItem('cap')
    field.setCustomValidity('Enter a dollar amount with up to two decimal places.')
    field.reportValidity()
    return
  }
  if(directory.submit(type,form,data)!==false) return
  if(type==='extra') {
    const index=Number(form.dataset.index)
    const items=state.extras.slice()
    const item={name:data.get('item').trim(),cents:parseAmount(data.get('cap')),bought:data.has('bought')}
    if(index===-1) items.push(item)
    else if(items[index]) items[index]=item
    else return
    if(!validExtras(items)) {
      form.querySelector('.itemError').textContent='Use a unique, nonempty item name in plain text. Up to 60 items fit on the list.'
      return
    }
    state.extras=items
    return refresh('Item saved. The gift plan has been recalculated.')
  }
  if(type==='find') {
    $('#matches button')?.focus()
    return
  }
  if(type==='phone') {
    if(searchDraft) searchDraft=searchDraft.age===Number(data.get('age'))?{name:searchDraft.name,age:searchDraft.age}:null
    state.phone={...readProfile(data,deviceNeeds), prepay:data.has('prepay')}
    refresh('Device results updated.')
    $('#devices').setAttribute('tabindex','-1')
    $('#devices').focus()
    if(window.matchMedia('(max-width: 760px)').matches) $('#devices').scrollIntoView()
    return
  }
  const old=result
  if(type==='occasion') {
    state.title=data.get('title').trim()
    state.date=data.get('date')
  }
  if(type==='person') {
    const i=Number(form.dataset.index)
    const p={...readProfile(data,giftNeeds),name:data.get('name').trim(),gender:data.get('gender').trim(),
      likes:data.getAll('likes'),maxPieces:data.get('maxPieces')===''?null:Number(data.get('maxPieces')),
      lock:state.people[i]?.lock??null}
    if(i<0 && state.people.length<8) {
      state.people.push(p)
    } else if(i>=0) state.people[i]=p
  }
  state.example=false
  refresh('Gift plan updated.',old,true)
})
document.addEventListener('input',event=>{
  const target=event.target
  if(target.form?.id==='finder') {
    $('#matches').innerHTML=matches(state,$('#finder [name=query]').value,$('#finder [name=recipient]').value)
    return
  }
  if(target.name==='cap') target.setCustomValidity('')
  if(target.name==='extras') {
    const extras=parseAmount(target.value)
    $('#stressResults').innerHTML=extras===null
      ? '<p class="warning">Enter $0 to $99,999.99 with up to two decimal places.</p>'
      : stressResults(state,result,extras)
  }
  if(target.id==='slider') {
    baseline??=result
    state.budget=Number(target.value)*100
    $('#budget').value=state.budget/100
    result=plan(state)
    drawBudget(state,result,baseline,true)
    save()
  }
  if(target.id==='budget') previewBudget(target)
  if(target.form?.id==='phoneForm') {
    if(target.name==='age' && searchDraft?.name && Number(target.value)!==searchDraft.age) {
      searchDraft=null
      $('main h1').textContent='Phones & watches'
      const note=$('.searchNote')
      if(note) note.textContent='This is a separate device search. Changing the age here leaves the gift profile unchanged.'
    }
    $('#devices').innerHTML='<p class="empty">Select Check devices to apply your changes.</p>'
  }
})
document.addEventListener('change',({target})=>{
  if(target.id==='slider') baseline=null
  if(target.id==='budget') finishBudget(target)
})
document.addEventListener('focusout',({target})=>{
  if(target.id==='budget' && target.isConnected) finishBudget(target)
})
document.addEventListener('keydown',event=>{
  const field=event.target
  if(field.id!=='budget'||event.isComposing) return
  if(event.key==='Escape') {
    field.value=state.budget/100
    drawBudget(state,result,null)
  } else if(event.key==='Enter') field.blur()
})
function savePicks(next) {
  if(!next.count) return
  state.gifts=next.picks.map(record)
  if(dialog.open) dialog.close()
  save()
  go('list')
}

document.addEventListener('click',event=>{
  const action=event.target.closest('[data-action]')?.dataset.action
  if(!action) return
  const [verb,arg,id]=action.split(':')
  const i=Number(arg)
  if(directory.select(verb,arg,i,id)!==false) return
  switch(verb) {
    case 'extra': return show(i===-1?'Add an item':'Edit item',itemForm(state.extras[i],i))
    case 'bought':
      state.extras[i].bought=!state.extras[i].bought
      return refresh('Purchase status updated.')
    case 'drop': return show('Remove item?',`<p>Remove ${esc(state.extras[i].name)} and release its budget?</p><div class="actions">${btn('close','Cancel')}${btn('dropItem:'+i,'Remove item','danger')}</div>`)
    case 'dropItem':
      state.extras.splice(i,1)
      return refresh('Item removed. The gift plan has been recalculated.')
    case 'treeLights':
      lightsPaused=!lightsPaused
      return updateTree()
    case 'page': return go(arg)
    case 'close': return dialog.close()
    case 'occasion': return show('Edit occasion',occasionForm(state))
    case 'add': return show('Add person',(state.directory.length?btn('useSaved','Use a saved person'):'')+personForm(person(),-1))
    case 'person': return show('Edit profile',personForm(state.people[i],i))
    case 'compare': return show('Gifts for '+state.people[i].name,compare(state,result,i))
    case 'skip':
    case 'hold':
    case 'release':
      state.people[i].lock=verb==='skip'?'skip':verb==='release'?null:id
      return refresh('Gift choices updated.',result,true)
    case 'remove': {
      const removed=state.gifts?.[i]
      const next=plan(withoutPerson(state,i))
      return show('Remove '+state.people[i].name+'?',`<p>${removed?'This also removes '+esc(productById.get(removed.id).name)+' ('+money(removed.price)+') from the saved list. ':''}Other saved gifts stay in place until you approve any replacements.</p><p>The new draft covers ${next.count} of ${state.people.length-1} for ${money(next.total)}.</p>
        <div class="actions">${btn('close','Cancel')}${btn('confirmRemove:'+i,'Remove person','danger')}</div>`)
    }
    case 'confirmRemove':
      Object.assign(state,withoutPerson(state,i))
      return refresh('Person and saved gift removed.',null,true)
    case 'save':
      if(!result.count) return
      if(giftStale(state,result)) return show('Review changes',proposal(state,result))
      return savePicks(result)
    case 'acceptChanges':
      return savePicks(result)
    case 'find':
      show('Find a product',finder(state))
      return $('#finder [name=query]').focus()
    case 'suggest': {
      const field=$('#finder [name=query]')
      field.value=arg
      field.dispatchEvent(new Event('input',{bubbles:true}))
      return field.focus()
    }
    case 'inspect':
    case 'investigate': {
      const value=$('#finder [name=recipient]').value
      const selected=value===''?null:state.people[Number(value)]
      if(verb==='inspect') {
        if(selected) return show('Gifts for '+selected.name,compare(state,result,Number(value),arg))
        const item=productById.get(arg)
        return show('Before you buy',buyReport(item,{reasons:[]},state.date))
      }
      const query=$('#finder [name=query]').value
      const kind=deviceKind(query,devices)
      const profile={...state.phone,age:selected?.age??state.phone.age,
        prefer:state.phone.prefer.filter(x=>!['watch','phone'].includes(x)),
        must:[...(kind?[kind]:[]),...state.phone.must.filter(x=>!['watch','phone'].includes(x))]}
      dialog.close()
      $('#modal').replaceChildren()
      return go('phone',{profile,name:selected?.name,age:selected?.age})
    }
    case 'savedSearch': dialog.close();return go('phone')
    case 'books': return discover(show,Math.max(0,state.budget-result.total-reservedForItems(state)))
    case 'stress':
      return show('Cart stress test',stressDialog(state,result))
    case 'cheaper':
    case 'acceptCheaper': {
      const alternative=lowerCost(state,result)
      if(!alternative || !Number.isSafeInteger(i) || i<0 || alternative.total+i+reservedForItems(state)>state.budget) return
      if(verb==='acceptCheaper') return savePicks(alternative)
      return show('Review cheaper gifts',proposal(state,result,alternative,i))
    }
    case 'report': {
      const item=productById.get(arg)
      const phone=devices.includes(item)
      const picks=phone ? rank(devices,state.phone) : result.picks
      const pick=picks.find(g=>g?.id===arg)
      if(pick) return show('Before you buy',buyReport(item,pick,phone?null:state.date))
      return
    }
    case 'clearGifts':
      state.gifts=null
      return refresh('Saved gifts removed.')
    case 'device': {
      const selected=rank(devices,state.phone).find(g=>g.id===arg&&!g.reasons.length)
      if(!selected) return
      state.device=record(selected)
      save()
      return go('list')
    }
    case 'removeDevice':
      state.device=null
      return refresh('Device removed.')
    case 'privacy':
      return show('Local data',`<p>Your plan, optional profile details and shopping list are saved in this browser on this device. Anyone with access to this browser profile can see them. Use nicknames and avoid sensitive information.</p>
        <p>Search text stays in this window unless saved as interests. Birthday prompts run locally. Optional device alerts omit names and work while open. Calendar exports may sync outside CartWise and must be deleted separately. Checking devices saves the chosen filters. Planning works locally. An optional Apple Books search sends only a preset topic and your network address to Apple. Results stay in the open dialog. Store and reference links open external sites that apply their own privacy policies. No purchase or account connection is made here.</p>
        <p>Clear your data to remove the saved plan, profiles and list. The offline catalog stays available. A fresh visit with no saved data starts with the sample.</p>${btn('confirmDelete','Delete local data','danger')}`)
    case 'confirmDelete':
      return show('Delete your plan?',`<p>This deletes all CartWise profiles, limits and shopping list entries from this browser. This cannot be undone.</p><div class="actions">${btn('close','Cancel')}${btn('delete','Delete everything','danger')}</div>`)
    case 'delete':
      try {
        if(localStorage.getItem(storageKey)!==saved) return show('Plan changed','<p>Reload before deleting. Another tab has changed the saved plan.</p>')
        localStorage.removeItem(storageKey)
        clearView()
      } catch {
        clearView()
        storageIssue('Cleared this tab only. Browser storage was inaccessible. Clear site data in your browser settings.')
      }
      return
    case 'method':
      return show('How picks work',`<p>We check manufacturer age guidance, personal limits, piece count, musts and known ship dates first. Unverified musts rule an item out.</p>
        <p>Held gifts get first priority, in plan order. Other picks cover as many people as possible with distinct sets. We preserve as many eligible saved choices as possible at that coverage. Next we maximize matched interests and preferences across the group, one point per match. Lower spending breaks ties.</p>
        <p>When money is tight, someone may get a set without any matching interests. Compare options to hold another set or skip that gift. We never order anything.</p>`)
    case 'about':
      return show('Catalog & assumptions',`<p>A small US catalog of LEGO sets, riding toys, phones and watches, checked December 20, 2026. No live stock checks. Currency is USD. Verify current prices, taxes, shipping, fees, coverage, returns, recalls and age guidance with sellers.</p>
        <p>The shared gift planner covers building sets. Use People or Find a product to compare riding toys, then add one as a personal item. Combined review scores average linked site ratings equally, with one vote per source. Some reviews may overlap. A listed shipping date cannot guarantee delivery. Check small parts and accessibility needs directly. The AI-generated concepts can differ from actual kits. Select manufacturer photos to see the exact listing. Optional Apple Books results are separate, time-stamped store lookups.</p>
        <p>Phone estimates include the device and twelve months of the stated plan. Promotional conditions apply. Verify emergency calling, privacy settings, contact controls and setup before handing a device to a child.</p>
        <p>See manufacturer sources under Compare &amp; choose or in your product search. Saved gifts and devices remain separate estimates.</p>`)
  }
})
dialog.addEventListener('close',()=>{
  if(!dialog.open) $('#modal').replaceChildren()
})
render()
if('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(()=>{
  $('#announce').textContent='Offline installation unavailable.'
})
