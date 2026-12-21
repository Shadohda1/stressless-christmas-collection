import { rating } from './ratings.mjs'
import { isRide } from './rides.mjs'
import { reservedForItems } from './logic.mjs'
import { spending } from './extras.mjs'
import { findProducts } from './finder.mjs'
import { illustration } from './art.mjs'
import { icon } from './icons.mjs'
import { winterScene } from './winter.mjs'
import { checked } from './catalog.mjs'
import { productById, kits, devices, labels, interests, giftNeeds, deviceNeeds, money, rank, giftStale, deviceStale, record, sliderMax, stressTest } from './logic.mjs'

export const esc = text=>String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
const dateText = date=>new Date(date+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})
const heading = p=>p.name.startsWith(p.brand)?p.name:p.brand+' '+p.name
const picture = item=>`<div class="picture">${illustration(item)}<small>${item.pieces?'AI concept':'Icon'}</small></div>`
const official = item=>`<a class="official" href="${esc(item.url)}" rel="noopener noreferrer" aria-label="See ${esc(heading(item))} photos on ${esc(item.brand)}">${icon('camera')} ${esc(item.brand)} photos ${icon('out')}</a>`
const findButton = ()=>btn('find',icon('search')+' Find a product','finderLink')
const source = (url,text,cls='link')=>`<a class="${cls}" rel="noopener noreferrer" href="${esc(url)}">${esc(text)} ${icon('out')}</a>`
const sources = item=>`<div class="sources">${item.sources.map(s=>source(s.url,s.label)).join('')}</div>`
const caution = item=>`<div class="caution"><strong>The catch</strong> ${esc(item.catch)}</div>`
export const btn = (action,text,cls='line',extra='')=>`<button type="button" class="${cls}" data-action="${action}" ${extra}>${text}</button>`
const edit = (action,label)=>btn(action,icon('edit'),'edit',`aria-label="Edit ${esc(label)}" title="Edit ${esc(label)}"`)
const amountField=(label,name,value)=>`<label>${label} ($)<input type="number" required min="0" max="99999.99" step="0.01" inputmode="decimal" name="${name}" value="${value/100}"></label>`
const ageField=p=>`<label>Age (years)<input type="number" required min="0" max="120" inputmode="numeric" name="age" value="${p.age}"></label>`
const finePrint = `<p class="note">US prices checked ${dateText(checked)}. Estimates exclude tax and shipping. Stock, delivery and recall status are unverified. Review samples cannot establish long-term reliability. Confirm details with sellers. AI illustrations use product references and may differ in details. Compare &amp; choose includes the manufacturer’s photos link.</p>`
function fit(pick) {
  const hits=[...pick.matched,...pick.preferred]
  return hits.length ? `Matches ${esc(hits.join(' · '))}` : 'Meets limits. No matching preferences.'
}
function card(state,result,i) {
  const person=state.people[i],pick=result.picks[i],item=pick&&productById.get(pick.id)
  return `<article class="card">
    <div class="person">
      <span class="avatar" aria-hidden="true">${esc(Array.from(person.name.trim())[0].toUpperCase())}</span>
      <div><h3>${esc(person.name)}</h3><div class="muted">Age ${person.age} · ${money(person.cap)} limit</div></div>
      ${edit('person:'+i,person.name)}
    </div>
    ${item ? `<div class="stage">${picture(item)}${person.lock?'<span class="badge">Held</span>':''}</div>
      <div class="description">
        <div class="row"><span class="eyebrow">${item.brand} #${item.id}</span><strong>${money(pick.cents)}</strong></div>
        <h3>${esc(item.name)}</h3>
        <p class="specs">Ages ${item.age}+ <span>·</span> ${item.pieces} pieces</p>
        <p class="fit">${fit(pick)}</p>
        ${rating(item.id,true)}
        ${caution(item)}
      </div>`:
      `<div class="absent">${icon('gift')}<h3>${person.lock==='skip'?'Skipping this gift':'No pick'}</h3><p>${esc(result.blocked[i])}</p></div>`}
    ${btn('compare:'+i, (item?'Compare &amp; choose':'Review options')+' '+icon('arrow'),'cardlink',`aria-label="${item?'Compare gifts':'Review options'} for ${esc(person.name)}"`)}
  </article>`
}
export function cards(state,result) {
  return state.people.length ? state.people.map((_,i)=>card(state,result,i)).join('') :
    `<div class="empty"><h3>Who are you shopping for?</h3><p>Add up to eight people, each with their own interests and limits.</p>${btn('add',icon('plus')+' Add the first person','solid')}</div>`
}
const balance = amount => money(Math.abs(amount))+(amount<0?' over':' left')
export const summary=(state,r)=>`<div class="over">Gift total</div><strong>${money(r.total)}</strong><span>${r.count} of ${state.people.length} covered · ${balance(state.budget-r.total-reservedForItems(state))}</span>`
export function saveLabel(state,result) {
  return (state.gifts?(giftStale(state,result)?'Update list':'View list'):'Save to list')+' '+icon('arrow')
}
export function giftPage(state,result) {
  return `<div class="headline"><div>
    <div class="title"><h1>${esc(state.title)} gifts</h1>${edit('occasion','occasion and deadline')}</div>
    <div class="meta">${icon('date')} Needed by ${dateText(state.date)} ${state.example?'<span class="sample">Sample plan</span>':''}</div>
  </div>${/christmas|holiday/i.test(state.title)?winterScene:''}</div>
  <section class="budget" aria-label="Gift budget">
    <div class="amount">
      <label class="over" for="budget">Shared budget</label>
      <div><span>$</span><input id="budget" type="number" min="0" max="99999.99" required step="0.01" inputmode="decimal" value="${state.budget/100}"></div>
    </div>
    <div class="range"><input type="range" id="slider" min="0" max="${sliderMax(state.budget)}" step="1" value="${Math.min(sliderMax(state.budget),state.budget/100)}" aria-label="Adjust shared budget in dollars">
      <div class="row"><span>$0</span><span id="upper">${money(sliderMax(state.budget)*100)}</span></div>
    </div>
    <div id="summary" aria-live="polite">${summary(state,result)}</div>
    ${btn('save',saveLabel(state,result),'gold',result.count?'':'disabled')}
  </section>
  <div id="feedback" role="status"></div>
  <div class="sectionhead"><h2>Your gift picks</h2>
    <div>${btn('stress',icon('list')+' Cart stress test','subtle')}${btn('method',icon('info')+' How picks work','subtle')}${btn('add',icon('plus')+' Add person','line',state.people.length>=8?'disabled':'')}</div>
  </div>
  <div class="provenance"><span>${icon('check')} US listings · ${dateText(checked)}<span class="divider">/</span> AI illustrations · Sources in Compare</span>${findButton()}</div>
  <section id="cards" aria-label="Gift picks">${cards(state,result)}</section>
  ${finePrint}`
}
function requirements(profile,features) {
  return `<fieldset class="requirements"><legend>Requirements</legend>
    <p class="muted">A must needs supporting evidence. Preferences help rank the remaining options.</p>
    ${features.map(f=>`<label><span>${labels[f]}</span><select name="${f}">
      <option value="">Any</option><option value="prefer"${profile.prefer.includes(f)?' selected':''}>Prefer</option>
      <option value="must"${profile.must.includes(f)?' selected':''}>Must</option></select></label>`).join('')}
  </fieldset>`
}
export function personForm(p,i) {
  const primary=['animals','cars','birds','plants','building','turtle','panda','flowers','bikes','racing','gardening','camping']
  const tags=[...new Set([...p.likes,...primary,...interests])]
  const chips=arr=>arr.map(t=>`<label class="chip"><input name="likes" type="checkbox" value="${esc(t)}" ${p.likes.includes(t)?'checked':''}><span>${esc(t)}</span></label>`).join('')
  return `<form data-form="person" data-index="${i}">
    <label>Nickname<input name="name" required pattern=".*\\S.*" maxlength="32" autocomplete="off" value="${esc(p.name)}"></label>
    <div class="pair">${ageField(p)}${amountField('Gift limit','cap',p.cap)}</div>
    <label>Gender (optional)<input name="gender" maxlength="32" autocomplete="off" value="${esc(p.gender)}"></label>
    <p class="muted">For your reference only. Gender never affects the match.</p>
    <fieldset><legend>Interests</legend><div class="chips">${chips(tags.slice(0,Math.max(12,p.likes.length)))}</div>
    <details><summary>More interests</summary><div class="chips">${chips(tags.slice(Math.max(12,p.likes.length)))}</div></details></fieldset>
    <label>Maximum piece count (optional)<input type="number" name="maxPieces" min="0" max="9999" inputmode="numeric" value="${p.maxPieces??''}"></label>
    <p class="muted">Piece count alone cannot establish accessibility or dexterity needs. Large-piece suitability is unverified for these sets.</p>
    ${requirements(p,giftNeeds)}
    <div class="actions">${i>=0?btn('remove:'+i,'Remove person','danger'):''}<button class="solid">Save person</button></div>
  </form>`
}
export function occasionForm(state) {
  return `<form data-form="occasion"><label>Occasion<input name="title" maxlength="40" required pattern=".*\\S.*" value="${esc(state.title)}"></label>
    <label>Need gifts by<input type="date" name="date" required min="1000-01-01" max="9999-12-31" value="${state.date}"></label>
    <p>We exclude orders listed to ship on or after your deadline. Earlier ship dates still need delivery confirmation.</p>
    <button class="solid">Save occasion</button></form>`
}
export function compare(state,result,i,firstId) {
  const p=state.people[i]
  const options=[...result.rows[i]].sort((a,b)=>Number(b.id===firstId)-Number(a.id===firstId)).map(g=>{
    const item=productById.get(g.id)
    const held=state.people.some((q,j)=>i!==j && q.lock===item.id && result.picks[j]?.id===item.id)
    const committed=state.people.reduce((sum,q,j)=>sum+(j!==i && q.lock && result.picks[j]?result.picks[j].cents:0),0)
    const obstacles=[...g.reasons]
    if(held) obstacles.push('Held for another person')
    if(g.cents+committed+reservedForItems(state)>state.budget) obstacles.push('Exceeds shared budget after holds and personal items')
    const current=result.picks[i]?.id===g.id
    const other=result.picks.findIndex((gift,j)=>i!==j && gift?.id===g.id)
    return {blocked:obstacles.length>0,html:`<article class="option">
      <div class="mini">${picture(item)}
        <div><h3>${esc(item.name)}</h3><p>LEGO ${item.id} · ${item.age}+ · ${item.pieces} pieces</p><strong>${money(g.cents)}</strong>${current?' · Current pick':''}</div>
      </div>
      ${obstacles.length?`<p class="warning">${esc(obstacles.join(' · '))}</p>`:`<p class="fit">${fit(g)}</p>`}
      <p>${esc(item.summary)}</p>
    ${official(item)}${rating(item.id)}${caution(item)}
      <details><summary>Before you buy</summary>${buyReport(item,g,state.date)}</details>
      <details><summary>Evidence &amp; checks</summary>${sources(item)}</details>
      ${other>=0?'<p>Currently assigned to '+esc(state.people[other].name)+'.</p>':''}
      ${!obstacles.length && p.lock!==item.id?btn('hold:'+i+':'+item.id,'Hold this gift for '+esc(p.name),current?'solid':'line'):''}
    </article>`}
  })
  return `<div class="pair">${btn('person:'+i,'Edit profile')}${p.lock?btn('release:'+i,'Return to auto') : btn('skip:'+i,'Skip gift')}</div>
    <p>Age ${p.age} · Limit ${money(p.cap)} · ${p.likes.length?esc(p.likes.join(', ')):'No interests selected'}</p>
    <p class="muted">Review quality, recalls and delivery are unverified. Check the source links before buying.</p>
    <p>Holding one gift can change other picks. Holds take priority in plan order. Release a hold to restore automatic matching.</p>
    ${options.filter(o=>!o.blocked).map(o=>o.html).join('')}
    <details class="excluded" ${options.every(o=>o.blocked)?'open':''}><summary>Excluded sets (${options.filter(o=>o.blocked).length})</summary>${options.filter(o=>o.blocked).map(o=>o.html).join('')}</details>
    ${finePrint}`
}
function deviceCard(g,state,top) {
  const item=productById.get(g.id)
  const reasons=g.reasons
  const missing=state.phone.prefer.filter(f=>!(f==='phone'||f==='watch'?item.kind===f:item.features.includes(f)))
  const selected=state.device?.id===g.id && !deviceStale(state)
  return `<article class="option">
    <div class="mini">${picture(item)}
      <div><div class="eyebrow">${reasons.length?'Excluded':top?'Best fit':'Also fits'}</div>
      <h2>${esc(heading(item))}</h2>
      <p>${item.age==null?'Age guidance unverified':'Ages '+item.age+(item.maxAge?'–'+item.maxAge:'+')}</p></div></div>
    ${reasons.length?`<p class="warning">${esc(reasons.join(' · '))}</p>`:`<p class="fit">Meets all required checks${g.preferred.length?' · Also matches '+esc(g.preferred.join(', ')):''}</p>`}
    ${missing.length?'<p>Preferences unconfirmed or missing · '+esc(missing.map(f=>labels[f]).join(', '))+'</p>':''}
    <p>${esc(item.summary)}</p>
    ${official(item)}
    ${rating(item.id)}<div class="prices"><span>Device<strong>${money(item.cents)}</strong></span><span>Up front<strong>${money(g.prepaid?g.cents:item.initial)}</strong></span><span>First year<strong>${money(g.cents)}</strong></span></div>
    ${item.id==='pinwheel'?'<strong>'+(g.prepaid?'Annual prepayment':'Quarterly billing')+' selected</strong>':''}
    <p>${esc(item.plan)}</p>
    ${caution(item)}<p><strong>Listed features</strong> · ${esc(item.features.map(f=>labels[f]||f).join(' · '))}</p>
    ${item.review?'<p><strong>Review evidence</strong> · '+esc(item.review)+'</p>':'<p>Customer review patterns unverified.</p>'}
    <details><summary>Before you buy</summary>${buyReport(item,g)}</details>
    ${sources(item)}
    ${reasons.length?'':btn(selected?'removeDevice':'device:'+item.id,selected?'Remove from list':state.device?'Replace device on list':'Add to shopping list',selected?'line':'solid')}
  </article>`
}
export function deviceResults(state) {
  const options=rank(devices,state.phone)
  const fits=options.filter(g=>!g.reasons.length)
  return `${deviceStale(state)?'<p class="warning">The saved device or its price no longer fits. Replace it explicitly to update the list.</p>':''}
    ${!fits.length?'<div class="empty"><h2>No verified match</h2><p>Hold off on buying. These devices miss a requirement or lack evidence. Review the exclusions below.</p></div>':''}
    ${fits.map((g,i)=>deviceCard(g,state,i===0)).join('')}
    <details class="excluded" ${fits.length<=1?'open':''}><summary>Why others fell short (${options.length-fits.length})</summary>
    ${options.filter(g=>g.reasons.length).map(g=>deviceCard(g,state,false)).join('')}</details>`
}
export function phonePage(state,result,draft) {
  if(draft?.profile) state={...state,phone:draft.profile}
  const pinwheel=productById.get('pinwheel')
  const annualTotal=pinwheel.cents+pinwheel.annual
  return `<div class="findMore">${btn('find',icon('search')+' New search','finderLink')}</div>
    <div class="headline"><div><div class="eyebrow">Product search</div>
    <h1>${draft?.name?'Devices for '+esc(draft.name):'Phones &amp; watches'}</h1>
    <p>Compare children’s devices and service. Your year-one limit is separate from your gift budget.</p></div></div>
    <div class="split">
      <form id="phoneForm" class="sheet" data-form="phone">
        ${draft?.profile?'<p class="searchNote">'+(draft.name?'Age from the selected gift profile. ':'')+'Review the editable filters. Search words only select the category. Checking updates your device filters without changing any gift.</p>':''}
        <div class="pair">${ageField(state.phone)}${amountField('Year-one limit','cap',state.phone.cap)}</div>
        <label class="prepay"><input type="checkbox" name="prepay" ${state.phone.prepay?'checked':''}>
          <span>Prepay a year of Pinwheel service <small>${money(annualTotal)} due up front instead of ${money(pinwheel.initial)}. Saves ${money(pinwheel.year-annualTotal)} over 12 months.</small></span></label>
        ${requirements(state.phone,deviceNeeds)}
        <button class="solid">Check devices ${icon('arrow')}</button>
        <p class="muted">Prices use the billing schedule shown for each device. Verify discounts, taxes, additional fees, cancellation terms and coverage.</p>
      </form>
      <section id="devices" aria-label="Device matches">${draft?.profile?'<div class="empty">'+icon('search')+'<h2>What matters to you?</h2><p>Set your must-haves, then select Check devices to see matching options and the cost of a full year of service.</p></div>':deviceResults(state)}</section>
    </div>${finePrint}`
}
function deviceLabel(r) {
  let label='First year · separate budget'
  if(r.id==='pinwheel') label+=r.price===productById.get('pinwheel').year?' · Quarterly':' · Prepaid'
  return label
}
export function itemForm(item,i) {
  return `<form data-form="extra" data-index="${i}" autocomplete="off">
    <p>Add anything from any store. Include taxes and shipping in your estimate. This reserves money from the shared budget and recalculates picks. Your saved gifts stay put.</p>
    <label>Item name<input name="item" required maxlength="100" placeholder="e.g. Gift wrap" value="${esc(item?.name??'')}"></label>
    ${amountField('Total cost','cap',item?.cents??0)}
    <label class="purchased"><input type="checkbox" name="bought" ${item?.bought?'checked':''}> Already bought</label>
    <p role="alert" class="itemError"></p>
    <button type="submit" class="solid">Save item</button>
  </form>`
}
function itemList(state,total) {
  const items=state.extras??[]
  if(!items.length) return ''
  const sums=spending(items,total,state.budget)
  return `<section class="sheet ownList">
    <div class="row"><h2>Shared budget · ${money(sums.total)} of ${money(state.budget)}</h2>
    <strong class="${sums.remaining<0?'warning':''}">${balance(sums.remaining)}</strong></div>
    <p>Saved gifts ${money(total)} · Personal items ${money(sums.planned)} planned and ${money(sums.bought)} bought. Device estimates are separate.</p>
    ${items.map((item,i)=>`<article class="entry">
      <div><h3>${esc(item.name)}</h3><strong>${money(item.cents)}</strong> · ${item.bought?'Bought':'To buy'}</div>
      <div class="actions">${btn('bought:'+i,item.bought?'Mark to buy':'Mark bought')}${btn('extra:'+i,'Edit','subtle')}${btn('drop:'+i,'Remove','danger')}</div>
    </article>`).join('')}
    ${btn('page:gifts','Review gift plan '+icon('arrow'),'subtle')}
  </section>`
}
export function listPage(state,result) {
  const stale=giftStale(state,result)
  const outdated=deviceStale(state)
  const total=(state.gifts||[]).reduce((sum,r)=>sum+(r?.price||0),0)
  function row(r,label,disabled) {
    const item=productById.get(r.id)
    return `<article class="entry"><div class="mini">${picture(item)}<div>
      <div class="eyebrow">${esc(label)}</div><h3>${esc(heading(item))}</h3><strong>${money(r.price)}</strong></div></div>
      ${disabled?'Review required':'<div class="store">'+btn('report:'+item.id,'Before you buy','subtle')+source(item.url,'Visit '+item.brand,'line')+'</div>'}</article>`
  }
  return `<div class="headline"><div><h1>Shopping list</h1>
    <p>Saved in this browser. Visit each seller to check delivery and buy. CartWise never places orders.</p></div></div>
    <div class="actions personalTools">${btn('extra:-1',icon('plus')+' Add my own item','solid',(state.extras?.length??0)>=60?'disabled':'')}${findButton()}</div>
    ${state.extras?.length===60?'<p>60 items saved. Remove an item to add another.</p>':''}
    ${itemList(state,total)}
    ${!state.gifts&&!state.device&&!state.extras?.length?`<div class="empty">${icon('gift')}<h2>No saved items</h2><p>Save a pick or search for a product to get started.</p>${btn('page:gifts','Plan gifts','solid')}</div>`:''}
    ${state.gifts?`<section class="sheet">
      <div class="row"><h2>${esc(state.title)} gifts · ${money(total)}</h2>${btn('clearGifts','Remove gifts','danger')}</div>
      <p>${state.gifts.filter(Boolean).length} of ${state.people.length} covered · ${money(state.budget)} budget · Needed by ${dateText(state.date)}</p>
      ${stale?'<p class="warning">Your saved gifts differ from current picks. Review the plan and update the list before shopping.</p>':''}
      ${state.gifts.map((r,i)=>r?row(r,state.people[i].name,stale):'<p>No saved gift for '+esc(state.people[i].name)+'</p>').join('')}
      ${state.people.slice(state.gifts.length).map(p=>'<p>Added since you saved · '+esc(p.name)+'</p>').join('')}
      <div class="row">${btn('page:gifts','Return to plan '+icon('arrow'),'subtle')}${btn('stress',icon('list')+' Cart stress test')}</div>
    </section>`:''}
    ${state.device?`<section class="sheet">
      <div class="row"><h2>Device &amp; service</h2>${btn('removeDevice','Remove device','danger')}</div>
      ${outdated?'<p class="warning">The saved device no longer matches. Review device costs before shopping.</p>':''}
      ${row(state.device,deviceLabel(state.device),outdated)}
      ${btn('page:phone','Review device costs '+icon('arrow'),'subtle')}
    </section>`:''}${finePrint}`
}

// A report keeps manufacturer details, review samples and unresolved checks distinct.
export function buyReport(item,pick,date) {
  const device=devices.includes(item)
  const before=device ? (pick.prepaid ? pick.cents : item.initial) : item.cents
  const age=item.age==null?'Age range unverified':'Ages '+item.age+(item.maxAge?'–'+item.maxAge:'+')
  const model=device ? age : 'Set '+item.id+' · '+age+' · '+item.pieces+' pieces'
  const costs=device
    ? `Device ${money(item.cents)} plus ${money(pick.cents-item.cents)} for service and listed fees in year one. Expect ${money(before)} up front and ${money(pick.cents)} total in year one. ${pick.prepaid?'Annual service prepayment selected. ':''}${esc(item.plan)}`
    : `Set price ${money(item.cents)}. ${esc(item.plan)} Check whether any accessories you need are included.`
  const safety=device
    ? 'Check coverage, privacy settings, contact approvals and emergency calling limits. Confirm accessibility and setup instructions with the provider.'
    : 'Inspect the age label and small-parts warnings. Check piece size, dexterity needs and recall notices by model.'
  const returns=device
    ? 'Verify device returns separately from service cancellation, activation charges and prepaid refund rules.'
    : 'Check return deadlines, opened-box restrictions, return shipping and gift receipts.'
  const arrival=item.shipsBy?'Listed ship date '+dateText(item.shipsBy)+'. ':''
  return `<section class="buy">
    <strong>${esc(heading(item))}</strong>
    <p class="muted">${esc(model)} · US snapshot ${dateText(checked)}</p>
    ${pick.reasons.length?'<p class="warning">'+esc(pick.reasons.join(' · '))+'</p>':''}
    <p>${esc(item.summary)}</p>
    ${official(item)}
    ${caution(item)}
    <dl>
      <dt>What you pay</dt><dd>${costs} Taxes, shipping, optional extras and unlisted fees are outside the estimate.</dd>
      <dt>Safety &amp; fit</dt><dd>${safety} Current recall status is unverified.</dd>
      <dt>Delivery &amp; returns</dt><dd>${arrival}Stock and arrival${date?' by '+dateText(date):''} are unconfirmed. ${returns}</dd>
      <dt>Review evidence</dt><dd>${item.review?esc(item.review):'No verified review pattern in this catalog. Check recent independent reviews for this exact model.'}</dd>
    </dl>
    ${rating(item.id)}<strong>Sources to verify</strong>${sources(item)}
  </section>`
}

const itemText=r=>r ? esc(productById.get(r.id).name)+' · '+money(r.price) : 'No gift'
const totalOf=records=>records.reduce((total,r)=>total+(r?.price||0),0)
const signed=cents=>cents===0?'No cost change':money(Math.abs(cents))+(cents>0?' more':' less')

function comparisonRows(state,base,next) {
  return state.people.map((person,i)=>{
    const old=base[i],pick=next.picks[i],proposed=record(pick)
    const added=i>=base.length
    const unchanged=!added && old?.id===proposed?.id && old?.price===proposed?.price
    let reason=''
    if(!pick) reason=esc(next.blocked[i])
    else if(added) reason='New person. '+fit(pick)
    else if(person.lock) reason='Held by you.'
    else if(!unchanged) {
      const excluded=next.rows[i].find(g=>g.id===old?.id)?.reasons || []
      reason=(excluded.length ? esc(excluded.join(' · '))+'. ' : '')+fit(pick)
    }
    return `<div class="change ${unchanged?'kept':'altered'}">
      <strong>${esc(person.name)}</strong>
      <span class="muted">${added?'Added':unchanged?'Kept':signed((proposed?.price||0)-(old?.price||0))}</span>
      <div>${added?'New to this list':itemText(old)}</div>
      <div>${unchanged?icon('check')+' Same gift':itemText(proposed)}</div>
      ${reason?'<small>'+reason+'</small>':''}
    </div>`
  }).join('')
}
export function proposal(state,current,next=current,extras=0) {
  const economy=next!==current
  const base=state.gifts || current.picks.map(record)
  const original=totalOf(base)
  const newPeople=state.people.slice(base.length)
  const missing=state.people.filter((person,i)=>person.lock!=='skip' && !next.picks[i])
  const action=economy?'acceptCheaper:'+extras:'acceptChanges'
  return `<p>${newPeople.length?'Adding '+newPeople.map(p=>esc(p.name)).join(', ')+' changes who needs a gift. ':''}
    ${economy?'This option lowers the cost of the current picks while keeping the same people covered.':'We keep active holds, cover as many people as possible and preserve saved choices where limits allow.'}</p>
    <div class="quote"><strong>${money(original)} → ${money(next.total)}</strong><span>${signed(next.total-original)}</span></div>
    <p>${next.count} of ${state.people.length} covered · ${balance(state.budget-next.total-reservedForItems(state))} after gifts and personal items.</p>
    ${extras?'<p>With '+money(extras)+' in estimated extras, allow '+money(next.total+extras+reservedForItems(state))+'. Extras are only a simulation.</p>':''}
    ${missing.length?'<p class="warning">Still without gifts · '+missing.map(p=>esc(p.name)).join(', ')+'</p>':''}
    <div class="change headings"><strong>${state.gifts?'Saved list':'Current picks'}</strong><strong>Proposed list</strong></div>
    ${comparisonRows(state,base,next)}
    <p class="muted">Accepting saves these gifts. Closing leaves the saved list and your profile edits as they are. No order will be placed.</p>
    <div class="actions">${btn('close',state.gifts?'Keep saved list':'Cancel')}${btn(action,'Accept changes','solid')}</div>`
}

const issues={
  missing:'Uncovered',held:'Hold or skip not satisfied',duplicate:'Duplicate gift',personal:'Over personal limit',
  excluded:'No longer eligible',weak:'No preference match',over:'Over shared budget'
}
function auditSummary(state,picks,report,extras) {
  const {total,remaining}=report
  const duplicate=report.issues.some(i=>i.code==='duplicate')
  return `<div class="quote"><strong>${money(total)} of ${money(state.budget)}</strong>
    <span${remaining<0?' class="overage"':''}>${money(Math.abs(remaining))}${remaining<0?' over':' left'}</span></div>
    <p class="muted">${money(total-extras)} in gifts + ${money(extras)} in extras · ${duplicate?'Duplicates found':'No duplicate catalog gifts'}</p>
    ${state.people.map((person,i)=>{
      const pick=picks[i]
      const warnings=report.issues.filter(issue=>issue.index===i).map(issue=>issues[issue.code])
      const status=person.lock==='skip'?'Skipped by choice':person.lock?'Held request':'Automatic'
      return `<div class="auditrow"><div class="row"><strong>${esc(person.name)}</strong>
        <span>${money(pick?.cents||0)} / ${money(person.cap)}</span></div>
        <div class="muted">${pick?esc(productById.get(pick.id).name)+' · ':''}${status}</div>
        ${warnings.length?'<div class="overage">'+esc([...warnings,...(pick?.reasons||[])].join(' · '))+'</div>':''}
      </div>`
    }).join('')}`
}
export function stressResults(state,current,extras) {
  const {report,cheaper,previous,prior}=stressTest(state,current,extras)
  const allExtras=extras+reservedForItems(state)
  const alternative=cheaper && cheaper.total+allExtras<=state.budget
  return `<h3>Current picks</h3>${auditSummary(state,current.picks,report,allExtras)}
    ${prior?'<details><summary>Check the previous saved list</summary>'+auditSummary(state,previous,prior,allExtras)+'</details>':''}
    <p class="muted">Delivery, taxes, shipping, accessory costs and availability are unverified. Confirm arrival by ${dateText(state.date)} before buying.</p>
    <h3>Could you spend less?</h3>
    ${alternative?`<p>Save ${money(current.total-cheaper.total)}. Allow ${money(cheaper.total+allExtras)} including extras. Everyone currently covered keeps a gift. Some picks may match fewer interests.</p>
      ${btn('cheaper:'+extras,'Compare cheaper gifts '+icon('arrow'),'solid')}`:
      '<p>No cheaper combination fits those limits while keeping active holds, the same people covered and at least one match for everyone who had one.</p>'}
    ${report.remaining<0 && !alternative?'<p class="warning">Hold off. Reduce extras or revisit the gift plan before shopping.</p>':''}`
}
export function stressDialog(state,current) {
  return `<p>${state.extras?.length?'Extras already include '+money(reservedForItems(state))+' in personal items. These are checked for cost only. ':''}Test additional taxes, shipping, gift wrap or accessories. This estimate does not change your saved budget.</p>
    ${amountField('Estimated extras','extras',0)}
    <div id="stressResults" aria-live="polite">${stressResults(state,current,0)}</div>`
}

export function finder(state) {
  return `<form id="finder" data-form="find" role="search" autocomplete="off">
    <label>Shopping for<select name="recipient"><option value="">A separate search</option>
      ${state.people.map((p,i)=>'<option value="'+i+'">'+esc(p.name)+' · Age '+p.age+'</option>').join('')}
    </select></label>
    <label>Product or interest<input type="search" maxlength="100" name="query" placeholder="Try a product name, set number or interest" spellcheck="false"></label>
    <p class="muted">Search the sample catalog on this device. Your words stay in this window.</p>
    <div id="matches" aria-live="polite">${matches(state,'','')}</div>
  </form>`
}

export function matches(state,query,recipient) {
  const person=recipient===''?null:state.people[Number(recipient)]
  if(!query.trim()) return `<div class="suggestions">${['Riding toys','Birds','Flowers','LEGO'].map(t=>btn('suggest:'+t,t,'line')).join('')}
    ${btn('books',icon('book')+' Look up books','line')}</div>
    ${state.device?btn('savedSearch','Review saved device '+icon('arrow'),'subtle'):''}`
  if(isRide(query)) return btn('rideSearch',icon('search')+' Compare riding toys'+(person?' for '+esc(person.name):'')+' '+icon('arrow'),'solid')
  const hits=findProducts(query,[...kits,...devices])
  const results=[]
  if(hits.devices)results.push(btn('investigate',icon('search')+' Compare phones &amp; watches'+(person?' for '+esc(person.name):'')+' '+icon('arrow'),'solid'))
  if(hits.books)results.push(btn('books',icon('book')+' Look up books','line'))
  for(const id of hits.ids){
    const item=productById.get(id)
    const check=person?rank([item],person,state.date)[0]:null
    const note=check?.reasons.length?esc(check.reasons.join(' · ')):person?'Compare for '+esc(person.name):'Before you buy'
    results.push(btn('inspect:'+id,`${picture(item)}<span><strong>${esc(item.name)} · ${money(item.cents)}</strong><span>${note}</span></span>${icon('arrow')}`,'hit'))
  }
  return results.length?results.join(''):'<p class="searchNote">No matches in this sample catalog. Try a shorter product name or a different interest.</p>'
}
