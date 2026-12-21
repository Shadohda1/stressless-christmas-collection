import { validDirectory } from './birthdays.mjs'
import { validExtras, spending } from './extras.mjs'
import { auditBasket } from './audit.mjs'
import { allocate } from './budget.mjs'
import { products } from './catalog.mjs'

export const productById = new Map(products.map(p=>[p.id,p]))
export const kits = products.filter(p=>!['phone','watch'].includes(p.kind))
export const devices = products.filter(p=>!kits.includes(p))
export const interests = [...new Set(kits.flatMap(p=>p.tags))].sort()
export const giftNeeds = ['rebuildable','display','together','moving parts','large pieces','confirmed delivery']
export const deviceNeeds = ['phone','watch','calls','cellular','controls','gps','911','no browser','screen reader']
export const labels = {
  phone:'Phone, not a watch', watch:'Watch, not a phone', calls:'Real voice calls', cellular:'Own cellular service',
  controls:'Parent controls', gps:'GPS', 911:'911 calling', 'no browser':'No web browser',
  'screen reader':'Screen reader support', 'large pieces':'Large pieces only',
  'confirmed delivery':'Guaranteed by deadline', rebuildable:'Alternate builds',
  display:'Display piece', together:'Build together', 'moving parts':'Moving parts'
}
export const money = cents=> (cents/100).toLocaleString('en-US',{style:'currency',currency:'USD',minimumFractionDigits:cents%100 ? 2 : 0})
// The slider moves in whole dollars. Exact cents stay editable in the number field.
export const sliderMax = cents=>Math.min(99999, Math.max(200, Math.ceil(cents/100)))
export function parseAmount(value) {
  if (!/^\d{1,5}(?:\.\d{1,2})?$/.test(String(value))) return null
  const [dollars, fraction=''] = String(value).split('.')
  return Number(dollars)*100 + Number(fraction.padEnd(2,'0'))
}
// Preview a complete edit against the last committed amount, never a typed prefix.
export function budgetEdit(savedCents, rawText) {
  const cents=parseAmount(rawText)
  return {preview:cents ?? savedCents, valid:cents!==null}
}
export function person(name='',age=8,cap=3000,likes=[]) {
  return {name,age,cap,likes,gender:'',must:[],prefer:[],maxPieces:null,lock:null}
}
function sample(name,age,cap,id) {
  const likes={'31377':['turtle','animals','water'], '60486':['cars','racing','speed'],
    '31394':['panda','forest','birds'], '10344':['plants','gardening','bamboo']}
  return person(name,age,cap,likes[id])
}
export function initial(example=true) {
  return {v:1,extras:[],directory:[],notify:false,title:'Christmas',date:'2026-12-25',budget:9000,example,
    people:example?[
      sample('Mia',8,3000,'31377'),sample('Theo',10,3000,'60486'),
      sample('Avery',12,3000,'31394'),sample('Sam',32,3500,'10344')
    ]:[],
    phone:{age:8, cap:45000, prepay:false, must:['phone','calls','cellular','controls'],prefer:['gps']},
    gifts:null,device:null}
}
export function isDate(value) {
  return typeof value==='string' && /^[1-9]\d{3}-\d\d-\d\d$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value
}
function text(value,max) { return typeof value==='string' && value.length<=max }
function int(value,max=9999999) { return Number.isInteger(value) && value>=0 && value<=max }
function choices(list,allowed) {
  return Array.isArray(list) && new Set(list).size===list.length && list.every(t=>allowed.includes(t))
}
function validNeeds(profile,allowed) {
  return profile && int(profile.age,120) && int(profile.cap) && choices(profile.must,allowed) &&
    choices(profile.prefer,allowed) && !profile.prefer.some(f=>profile.must.includes(f))
}
function validPerson(p) {
  return validNeeds(p,giftNeeds) && text(p.name,32) && p.name.trim() && text(p.gender,32) &&
    (p.maxPieces===null || int(p.maxPieces,9999)) && choices(p.likes,interests) &&
    (p.lock===null || p.lock==='skip' || kits.some(i=>i.id===p.lock))
}
function validRecord(r,items) {
  return r && items.some(i=>i.id===r.id) && int(r.price)
}
export function validate(data) {
  return !!(data && data.v===1 && (!Object.hasOwn(data,"notify") || typeof data.notify==="boolean") && (!Object.hasOwn(data,"directory") || validDirectory(data.directory)) && (!Object.hasOwn(data,"extras") || validExtras(data.extras)) && typeof data.example==='boolean' && text(data.title,40) &&
    data.title.trim() && isDate(data.date) && int(data.budget) &&
    Array.isArray(data.people) && data.people.length<=8 && data.people.every(validPerson) &&
    validNeeds(data.phone,deviceNeeds) && data.phone.likes===undefined && data.phone.maxPieces===undefined &&
    (data.phone.prepay===undefined || typeof data.phone.prepay==='boolean') &&
    (data.gifts===null || (Array.isArray(data.gifts) && data.gifts.length<=data.people.length &&
      data.gifts.some(Boolean) &&
      data.gifts.every(r=>r===null || validRecord(r,kits)))) &&
    (data.device===null || validRecord(data.device,devices)))
}
export function evaluate(item,profile,date) {
  const device = devices.includes(item)
  const prepaid = item.id==='pinwheel' && profile.prepay===true
  const cost = prepaid ? item.cents + item.annual : device ? item.year : item.cents
  const reasons = []
  if(item.age==null) reasons.push('Age guidance unverified')
  else if(item.age>profile.age) reasons.push('Recommended for ages '+item.age+'+')
  if(item.maxAge!=null && profile.age>item.maxAge) reasons.push('Recommended through age '+item.maxAge)
  if(!Number.isSafeInteger(cost) || cost<0) reasons.push('Cost unverified')
  else if(cost>profile.cap) reasons.push(money(cost-profile.cap)+' over '+(device?'year-one':'personal')+' limit')
  if(item.shipsBy && item.shipsBy>=date) reasons.push('Listed ship date '+item.shipsBy+' leaves no delivery window')
  if(profile.maxPieces!=null && (item.pieces==null || item.pieces>profile.maxPieces)) {
    reasons.push(item.pieces==null?'Piece count unverified':item.pieces+' pieces exceeds limit')
  }
  const has=f=>f==='phone'||f==='watch'?item.kind===f:item.features.includes(f)
  for(const f of profile.must) {
    if(has(f)) continue
    if(f==='phone') reasons.push('A watch, not a phone')
    else if(f==='watch') reasons.push('A phone, not a watch')
    else if(f==='911' && item.id==='gabb-watch') reasons.push('Cannot call 911')
    else reasons.push(labels[f]+' unverified')
  }
  const preferred = profile.prefer.filter(has).map(f=>labels[f])
  const matched = device ? [] : item.tags.filter(t=>profile.likes?.includes(t))
  return {id:item.id, cents:cost, prepaid, score:matched.length+preferred.length, matched, preferred, reasons}
}
export function rank(items,profile,date) {
  return items.map(i=>evaluate(i,profile,date)).sort((a,b)=>
    Number(!!a.reasons.length)-Number(!!b.reasons.length) || b.score-a.score || a.cents-b.cents)
}
// The saved array covers the people present at acceptance. New people are appended
// to the draft only. Deleting a profile explicitly removes its saved entry as well.
export function withoutPerson(state,index) {
  if(!Number.isInteger(index) || !state.people[index]) throw new RangeError('Unknown person')
  const others=(_,i)=>i!==index
  const gifts=state.gifts?.filter(others)
  return {...state,example:false,people:state.people.filter(others),gifts:gifts?.some(Boolean)?gifts:null}
}

export const reservedForItems = state => spending(state.extras ?? [], 0, state.budget).total
export function plan(state, economicalFor=null) {
  const available=Math.max(0, state.budget-reservedForItems(state))
  const rows=state.people.map(p=>rank(kits,p,state.date))
  const reserved=new Set()
  let spent=0
  const locked=rows.map((row,i)=>{
    const id=state.people[i].lock
    if(!id || id==='skip') return null
    const gift=row.find(g=>g.id===id && !g.reasons.length)
    if(!gift || reserved.has(id) || gift.cents+spent>available) return null
    reserved.add(id)
    spent+=gift.cents
    return gift
  })
  // Keep coverage first. A retained choice outweighs every possible preference
  // point. In the economy preview, each cent saved outweighs both combined.
  const retain=1+rows.reduce((sum,row)=>sum+Math.max(0,...row.map(g=>g.score)),0)
  const costWeight=economicalFor ? retain*(rows.length+1) : 0
  const groups=rows.map((row,i)=>{
    if(state.people[i].lock || (economicalFor && !economicalFor.picks[i])) return []
    return row.filter(g=>!g.reasons.length && !reserved.has(g.id) &&
      (!economicalFor || economicalFor.picks[i].score===0 || g.score>0)).map(g=>{
        const bonus=state.gifts?.[i]?.id===g.id ? retain : 0
        return {id:g.id,cents:g.cents,score:bonus+g.score-costWeight*g.cents,gift:g}
      })
  })
  const result=allocate(groups,available-spent)
  // Preserve raw match scores for explanations and weak-match checks.
  const picks=result.picks.map((p,i)=>locked[i]||p?.gift||null)
  const blocked=state.people.map((p,i)=>{
    if(picks[i]) return ''
    if(p.lock==='skip') return 'Skipped by choice.'
    if(p.lock) {
      const held=rows[i].find(g=>g.id===p.lock)
      const cause=held?.reasons[0] || (reserved.has(p.lock)?'Held for someone else':'Over the shared budget')
      return 'Hold paused. '+cause+'. Release it to find another gift.'
    }
    if(!rows[i].some(g=>!g.reasons.length)) return 'No set meets every requirement. Check the exclusions before changing any limits.'
    if(!groups[i].length) return 'The matching sets are held for other people.'
    return 'No unique pick fits the remaining budget. Try a higher budget or a different hold.'
  })
  return {picks,rows,blocked,count:picks.filter(Boolean).length,total:result.total+spent}
}
export function lowerCost(state,current) {
  if(!current.count) return null
  const other=plan(state,current)
  return other.total<current.total && other.count===current.count ? other : null
}
export function stressTest(state,current,extras=0) {
  extras+=reservedForItems(state)
  const audit=picks=>auditBasket({people:state.people,picks,budget:state.budget,extras})
  const report=audit(current.picks)
  const cheaper=lowerCost(state,current)
  // For a stale list evaluate the items under the latest rules, with the price
  // recorded at acceptance. Display a price change as a reason to check again.
  const previous=giftStale(state,current)?state.people.map((_,i)=>{
    const saved=state.gifts[i]
    if(!saved) return null
    const g=current.rows[i].find(g=>g.id===saved.id)
    return saved.price===g.cents?g:{...g,cents:saved.price,reasons:[...g.reasons,'Price changed']}
  }):null
  return {report,cheaper,previous,prior:previous?audit(previous):null}
}

export const record = pick=>pick ? {id:pick.id,price:pick.cents}:null
export const giftStale = (state,result)=>!!state.gifts && JSON.stringify(state.gifts)!==JSON.stringify(result.picks.map(record))
export const deviceStale = state=>!!state.device && !rank(devices,state.phone).some(g=>
  !g.reasons.length && g.id===state.device.id && g.cents===state.device.price)
