import test from 'node:test'
import assert from 'node:assert/strict'
import {normalizeScan,screenshotSize} from '../public/scan-size.mjs'
import {imageSize} from '../public/screenshot.mjs'
import {hasRestrictions,minute,profiles,preferredRoutine,extract,example,schedule,exportCalendar,packingList,recovery} from '../public/planner.mjs'
import {compareTravel,confirmTravel,prepOutlook} from '../public/adaptive.mjs'
import {suggestions} from '../public/departure.mjs'

const now=Date.parse('2026-12-20T20:00:00Z')
const source=example(now)
const plan={...extract(source),id:'demo',revision:0,source,duration:{...profiles[0]}}
const withStop={...plan,duration:{...plan.duration,coffee:12}}
test('legacy and zero-minute stops produce identical timelines',()=>{
  const previous=structuredClone(plan)
  delete previous.duration.coffee
  assert.deepEqual(schedule(previous),schedule(plan))
})
test('a stop advances home tasks and alarm entries without changing drive or check-in',()=>{
  const a=schedule(plan),b=schedule(withStop)
  for(const k of ['wake','ready','preparation','depart'])assert.equal(a[k]-b[k],12*minute)
  for(const k of ['arrival','desk','deadline','start'])assert.equal(a[k],b[k])
  assert.match(b.steps.find(s=>s[1]==='Leave')[2],/30 min travel estimate \+ 12 min coffee/)
  assert.notEqual(exportCalendar(withStop,now),exportCalendar(plan,now))
  assert.equal(recovery(b,16).safe,-1)
})
test('time-dependent drive forecasts and stops are independent after recalculation',()=>{
  const first=compareTravel(withStop,'morning',0,now)
  const updated=confirmTravel(withStop,first,now)
  assert.equal(first.travel,40)
  const next=compareTravel(updated,'updated',0,now)
  assert.equal(next.after.depart,next.before.depart-15*minute)
  assert.equal(next.after.depart,next.after.arrival-67*minute)
  assert.equal(next.after.deadline,first.before.deadline)
  assert.equal(updated.duration.coffee,12)
})
test('bad stop durations do not create an earlier or later reminder',()=>{
  for(const coffee of [1.5,-1,1441,null,'12',NaN])
    assert.throws(()=>schedule({...plan,duration:{...plan.duration,coffee}}),/Coffee stop/)
})
test('only a single chosen routine applies automatically',()=>{
  const selected={...profiles[1],preferred:true,name:'Coffee',coffee:18}
  assert.equal(preferredRoutine([]),profiles[0])
  assert.equal(preferredRoutine([profiles[1],selected]),selected)
  assert.equal(preferredRoutine([selected,{...selected,name:'Weekend'}]),profiles[0])
})
test('one explicit start in a self-planned commitment works with or without labels',()=>{
  for(const s of ['Finish the commercial on December 27, 2027 at 9:30 PM MT.',
    'Finish the commercial\n2027-12-27 at 9:30 PM MT','Commitment: Finish the commercial\nWhen: 2027-12-27 at 9:30 PM MT']){
    const p=extract(s)
    assert.deepEqual([p.title,p.date,p.time,p.zone,p.place],['Finish the commercial','2027-12-27','21:30','America/Denver',''])
  }
})
test('a conflicting clock or correction never gets folded into a single start',()=>{
  for(const s of ['Finish the commercial on December 27, 2027 at 9:30 PM MT or 10:00 PM',
    'Interview on 2027-12-27 at 9:30 AM MT\nCheck in by 10:30 AM',
    'Commitment: Commercial at 9 PM\nWhen: 2027-12-27 at 9:30 PM MT'])
    assert.ok(extract(s).restricted || !extract(s).time)
})
test('at home the commute disappears but the saved preferences survive',()=>{
  const local={...withStop,noTravel:true}, t=schedule(local)
  assert.equal(t.depart,t.deadline-5*minute)
  assert.equal(t.wake,t.depart-60*minute)
  assert.equal(t.arrival,t.desk)
  assert.equal(prepOutlook(local,58,5,t.wake).marginAll,2)
  assert.equal(local.duration.coffee,12)
  assert.equal(suggestions(local).length,0)
  assert.match(packingList(local)[0][1],/workspace/)
  assert.throws(()=>compareTravel(local,'route',55,now),/no trip/)
  const calendar=exportCalendar(local,now)
  assert.doesNotMatch(calendar,/Leave|Arrive|Walk inside|LOCATION|Market Street/)
  assert.match(calendar,/Start getting ready/)
  assert.throws(()=>schedule({...local,noTravel:'true'}))
})
test('stops can shift a commitment across midnight without changing dates at the destination',()=>{
  const p={...withStop,date:'2027-01-01',time:'01:10'}
  const t=schedule(p)
  assert.equal(new Date(t.depart).toISOString(),'2027-01-01T06:53:00.000Z')
  assert.equal(new Date(t.start).toISOString(),'2027-01-01T08:10:00.000Z')
})
test('screenshot dimensions stay bounded after rounding',()=>{
  for (const [w,h] of [[390,844],[120,120],[1920,1080],[2940,4937],[1050,8192],[8192,120],[4000,4000]]) {
    const {width,height}=screenshotSize(w,h)
    assert.ok(width*height<=4000000 && width<=4096 && height<=4096)
    assert.ok(width<=w*2 && height<=h*2)
    assert.ok(Math.abs(width*h-height*w)<=(h+w)/2)
  }
  for(const w of [0,119,8193,Infinity,'200',1.1])assert.throws(()=>screenshotSize(w,250))
  assert.throws(()=>screenshotSize(4100,4000))
})
test('reject non-image, malformed or truncated data before decoding',()=>{
  for(const bytes of [[],[0xff,0xd8,0xff,0xc0,0,255,0,0,0,0,0,0],[60,115,118,103,62]])
    assert.throws(()=>imageSize(Uint8Array.from(bytes).buffer),/PNG or JPEG/)
})
test('scan cleanup never guesses digits, drops negation or changes timing',()=>{
  assert.equal(normalizeScan(' \r\n 10:O5\tPM\rDO   NOT bring devices.\n '),'10:O5 PM\nDO NOT bring devices.')
  assert.throws(()=>normalizeScan(' \n\t'))
  assert.ok(extract(normalizeScan(source+'\nDo not bring phones.')).restricted)
})

for (const instruction of [
  'Leave your phone home.',
  'Leave all electronic devices home.',
  'Please leave your phone\nand camera home.',
  'Keep your mobile phone home.',
  'Leave phones, cameras, laptops, tablets, recording equipment, and all other electronic devices and accessories at home.',
  'Please leave your phone and all other electronic devices, including laptops, smart watches, tablets and cameras at home.',
  'Leave your phone in the vehicle.',
  'Stow phones in the lockers before entry.',
  'Phones must be left in your vehicle.',
  'Keep phones, '+('electronic devices, '.repeat(12))+'and accessories outside.',
  'Please leave your phone with reception.',
  'Leave your phone,\ncamera and bag in your locker.',
]) test('suppress optional reminders for '+instruction,()=>{
  const text='Subject: Interview\nWhen: 2027-12-27 at 9:30 AM MT\nBring: photo ID\n'+instruction
  for (const source of [text, normalizeScan(text)]) {
    assert.equal(hasRestrictions(source),true)
    const result=extract(source)
    assert.equal(result.restricted,true)
    assert.deepEqual(suggestions({...result,source}),[])
    assert.deepEqual(suggestions({title:'Interview',source}),[])
  }
})
test('the packing filter distinguishes leaving home from leaving something home',()=>{
  const source='Subject: Interview\nWhen: 2027-12-27 at 9:30 AM MT\nLeave home after breakfast.'
  assert.equal(hasRestrictions(source),false)
  assert.ok(suggestions({title:'Interview',source}).includes('Phone'))
})
