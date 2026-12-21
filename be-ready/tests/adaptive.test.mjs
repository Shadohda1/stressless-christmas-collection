import test from 'node:test'
import assert from 'node:assert/strict'
import {localParts} from '../public/clock.mjs'
import {schedule, profiles, durations, extract, example, minute, exportCalendar} from '../public/planner.mjs'
import {applyRoutine, compareTravel, confirmTravel, reviewEstimate, unavailable, travelInfo, prepOutlook, missingDetails, questionDraft} from '../public/adaptive.mjs'

const now=Date.parse('2026-12-20T21:00:00Z')
function interview() {
  const source=example(now)
  const plan={...extract(source),source,id:'sample',revision:0,duration:{...profiles[0]},optionalPacked:[],done:['bring0']}
  return {...plan,travelInfo:reviewEstimate(plan,null,now)}
}
function milestones(p) {
  const t=schedule(p)
  return ['wake','preparation','ready','depart','arrival','deadline'].map(k=>localParts(t[k],p.zone).time)
}
test('controlled simulation compares peak travel and updates only on confirmation',()=>{
  const original=interview()
  const first=compareTravel(original,'morning',undefined,now)
  assert.equal(first.travel,40)
  assert.deepEqual(milestones(original),['07:25','08:00','08:15','08:25','08:55','09:15'])
  assert.equal(first.before.arrival,first.after.arrival)
  assert.equal(first.after.depart,first.simulation.depart)
  assert.equal(first.before.wake-first.after.wake,10*minute)
  const revised=confirmTravel(original,first,now)
  assert.deepEqual(milestones(revised),['07:15','07:50','08:05','08:15','08:55','09:15'])
  const second=compareTravel(revised,'updated',undefined,now+minute)
  assert.equal(second.travel,55)
  const final=confirmTravel(revised,second,now+minute)
  assert.deepEqual(milestones(final),['07:00','07:35','07:50','08:00','08:55','09:15'])
  assert.equal(final.revision,2)
  assert.equal(final.travelInfo.baseline,30)
  assert.equal(final.travelInfo.source,'updated')
  assert.equal(final.travelInfo.at,now+minute)
  assert.deepEqual(final.done,original.done)
  assert.match(exportCalendar(final,now),/SEQUENCE:2/)
  assert.match(exportCalendar(final,now),/TRIGGER;VALUE=DATE-TIME:20261227T150000Z/)
  assert.equal(original.duration.travel,30)
})

test('shorter estimates cannot delay wake-up without explicit confirmation',()=>{
  const p=interview()
  p.acknowledgedRevision=0
  const comparison=compareTravel(p,'route',12,now)
  assert.equal(comparison.difference,-18)
  assert.equal(milestones(p)[0],'07:25')
  const accepted=confirmTravel(p,comparison,now)
  assert.equal(milestones(accepted)[0],'07:43')
  assert.equal(accepted.acknowledgedRevision,undefined)
  assert.equal(accepted.travelInfo.source,'route')
  const unchanged=confirmTravel(p,compareTravel(p,'manual',30,now),now)
  assert.equal(unchanged.revision,p.revision)
  assert.equal(unchanged.acknowledgedRevision,0)
})

test('unavailable and expired estimates preserve the last confirmed schedule',()=>{
  const p=interview()
  const preview=compareTravel(p,'transit',75,now)
  assert.equal(travelInfo(p,now+14*minute).stale,false)
  assert.equal(travelInfo(p,now+15*minute).stale,true)
  assert.throws(()=>confirmTravel(p,preview,now+15*minute),/expired/)
  const reported=unavailable(p,now+minute)
  assert.equal(travelInfo(reported,now+minute).failed,now+minute)
  assert.equal(reported.travelInfo.at,now)
  assert.deepEqual(schedule(reported),schedule(p))
  assert.equal(reported.revision,0)
  assert.throws(()=>confirmTravel(reported,preview,now+2*minute),/changed/)
  const recovered=confirmTravel(reported,compareTravel(reported,'manual',40,now+3*minute),now+3*minute)
  assert.equal(travelInfo(recovered,now+3*minute).failed,null)
  assert.equal(recovered.duration.travel,40)
})

test('moving the appointment marks travel for rechecking and rejects stale proposals',()=>{
  const p=interview()
  const comparison=compareTravel(p,'manual',42,now)
  const moved={...p,date:'2027-01-08',revision:1}
  moved.travelInfo=reviewEstimate(moved,p,now)
  assert.equal(travelInfo(moved,now).rescheduled,true)
  assert.equal(travelInfo(moved,now).stale,true)
  assert.equal(travelInfo(moved,now).aged,false)
  assert.equal(travelInfo(moved,now+15*minute).aged,true)
  assert.equal(moved.duration.travel,30)
  assert.throws(()=>confirmTravel(moved,comparison,now),/changed/)
  assert.throws(()=>confirmTravel({...p,id:'other'},comparison,now),/changed/)
  const changed={...moved,duration:{...p.duration,travel:32}}
  assert.deepEqual(reviewEstimate(changed,moved,now),{source:'original',baseline:32,at:now})
})

test('travel changes handle midnight, malformed input and expired starts',()=>{
  const p={...interview(),time:'01:30'}
  const proposal=compareTravel(p,'manual',75,now)
  const after=confirmTravel(p,proposal,now)
  assert.deepEqual(localParts(schedule(after).depart,after.zone),{date:'2026-12-26',time:'23:40'})
  for (const n of [null,'42',NaN,-1,1.5,Infinity,1441]) assert.throws(()=>compareTravel(p,'route',n,now))
  assert.throws(()=>compareTravel(p,'automatic',42,now))
  assert.throws(()=>compareTravel({...p,source:''},'morning',40,now))
  assert.throws(()=>compareTravel(p,'manual',42,schedule(p).start))
})

test('rehearsal identifies unanswered questions without assuming requirements',()=>{
  const p=interview()
  assert.equal(questionDraft(p),'')
  const sparse={...p,room:'',contact:'',check:'',documents:'',parking:''}
  const gaps=missingDetails(sparse)
  assert.deepEqual(gaps.map(([key])=>key),['check','parking','room','contact','documents'])
  const draft=questionDraft(sparse)
  for (const [, ,question] of gaps) assert.ok(draft.includes(question))
  assert.ok(!draft.includes(p.contact))
  const noParking={...sparse,check:0,duration:{...sparse.duration,park:0}}
  assert.deepEqual(missingDetails(noParking).map(([key])=>key),['room','contact','documents'])
})

test('remaining prep is conservative about seconds and reports recoverable desk arrival',()=>{
  const p=interview()
  const t=schedule(p)
  const practice=prepOutlook(p,50,20,now)
  assert.equal(practice.rehearsal,true)
  assert.equal(practice.available,60)
  assert.equal(practice.defer,10)
  const current=prepOutlook(p,8,12,t.depart-10*minute+1)
  assert.equal(current.available,9)
  assert.equal(current.rehearsal,false)
  assert.equal(current.defer,11)
  assert.equal(current.marginAll,-6)
  assert.equal(current.marginCore,5)
  assert.equal(current.deskCore,t.desk)
  assert.equal(current.deskAll,t.desk+11*minute)
  const missed=prepOutlook(p,2,5,t.depart+4*minute)
  assert.equal(missed.marginCore,-1)
  assert.equal(missed.marginAll,-6)
  assert.throws(()=>prepOutlook(p,-1,0,now))
})

test('saved routines apply every numeric field and expire prior confirmation',()=>{
  const controls={profile:{value:'Everyday'},confirmed:{checked:true},namedItem(name){return this[name]}}
  for (const k of Object.keys(durations)) controls[k]={value:String(profiles[0][k])}
  const custom={...profiles[1],name:'Train',park:0,walk:42,travel:67}
  applyRoutine(controls,custom)
  for (const k of Object.keys(durations)) assert.equal(controls[k].value,String(custom[k]))
  assert.equal(controls.profile.value,'Train')
  assert.equal(controls.confirmed.checked,false)
})

test('state abbreviations in locations cannot silently set time zones',()=>{
  const invite='When: 2027-03-20 at 9:00 AM\nWhere: Hartford, CT'
  assert.equal(extract(invite).zone,'')
  assert.equal(extract('Interview\n2027-03-20 at 9:00 AM\nHartford CT').zone,'')
  assert.equal(extract(invite+'\nTime zone: ET').zone,'America/New_York')
  assert.equal(extract('Time: 9:00 AM CT').zone,'America/Chicago')
})

test('calendar-wide cancellations are rejected even without event status',()=>{
  const data=exportCalendar(interview(),now)
  for (const method of ['METHOD:CANCEL','method:cancel','METHOD:CAN\r\n CEL']) {
    assert.throws(()=>extract(data.replace('BEGIN:VEVENT',method+'\r\nBEGIN:VEVENT')),/cancels/)
  }
})
