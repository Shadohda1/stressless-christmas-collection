import { test } from 'node:test'
import assert from 'node:assert/strict'
import { birthdayPlan, currentAge, validDirectory, upcoming, calendar } from '../public/birthdays.mjs'
import { compareRides, isRide, rideQuery } from '../public/rides.mjs'
import { combine, rating } from '../public/ratings.mjs'
import { validate, initial, plan, withoutPerson } from '../public/logic.mjs'
import { alertCards, peoplePage } from '../public/people.mjs'

const p={id:'03e54e1c-919b-490d-a844-70ed793fec03',name:'Robin',age:9,cap:8500,birthday:'01-04',
  wish:'scooters',color:'Blue',remind:true,dismissed:'',sent:'',asOf:'2026-11-22'}
const q={age:9,cap:8500,kind:'any',color:'Blue'}
test('legacy plans retain their budget and selected gifts after copying a person',()=>{
  const s=initial()
  delete s.directory
  delete s.notify
  assert.ok(validate(s))
  const a=plan(s)
  s.directory=[p]
  assert.ok(validate(s))
  assert.deepEqual(plan(s),a)
  assert.deepEqual(withoutPerson(s,0).directory,[p])
  assert.ok(!validate({...s,notify:1}))
  assert.deepEqual(initial(false).directory,[])
})
test('damaged birthday records are rejected, not repaired silently',()=>{
  assert.ok(validDirectory([p]))
  for(const bad of [{birthday:'02-30'},{birthday:'2-9'},{age:2.4},{cap:-2},{id:1},{asOf:'2026-02-29'},
    {name:'\n'},{wish:'X'.repeat(101)},{color:'\t'},{remind:1},{birthday:''},{dismissed:'bad'}])
    assert.ok(!validDirectory([{...p,...bad}]))
  assert.ok(!validDirectory([p,p]))
  assert.ok(!validDirectory(Array(1)))
})
test('birthday indicators and cards escape local input',()=>{
  const state={...initial(false),directory:[{...p,name:'<img onerror=alert(1)>',wish:'<script>'}]}
  for(const html of [peoplePage(state),alertCards(state,'2026-12-23')]){
    assert.doesNotMatch(html,/<img onerror|<script>/)
    assert.match(html,/&lt;img/)
  }
})
test('two independent reminder windows across New Year with catch-up',()=>{
  assert.deepEqual(birthdayPlan(p.birthday,'2026-12-21'),{date:'2027-01-04',days:14,fortnight:'2026-12-21',week:'2026-12-28'})
  assert.equal(upcoming([p],'2026-12-20').length,0)
  const first=upcoming([p],'2026-12-22')[0]
  const seen={...p,dismissed:first.key}
  assert.deepEqual(upcoming([seen],'2026-12-27'),[])
  assert.equal(upcoming([seen],'2026-12-28')[0].days,7)
  assert.equal(upcoming([seen],'2027-01-04')[0].days,0)
  assert.equal(upcoming([seen],'2027-01-05').length,0)
  assert.equal(upcoming([seen],'2027-12-21')[0].days,14)
  assert.equal(upcoming([{...p,remind:false}],'2026-12-21').length,0)
})
test('leap day ages use Feb 28 only in shorter years, including century',()=>{
  const leap={...p,birthday:'02-29'}
  assert.equal(currentAge(leap,'2027-02-27'),9)
  assert.equal(currentAge(leap,'2027-02-28'),10)
  assert.equal(currentAge(leap,'2028-02-28'),10)
  assert.equal(currentAge(leap,'2028-02-29'),11)
  assert.equal(birthdayPlan('02-29','2100-01-01').date,'2100-02-28')
  assert.equal(currentAge({...p,asOf:'2027-01-04'},'2027-01-04'),9)
  assert.equal(currentAge({...p,birthday:''},'2030-01-01'),9)
  assert.equal(birthdayPlan('','2027-01-01'),null)
})
test('spring and fall clock changes preserve 14 civil days',()=>{
  for(const [md,day] of [['03-20','2027-03-06'],['11-10','2027-10-27']])
    assert.equal(birthdayPlan(md,day).days,14)
  for(const md of ['13-01','00-01','04-31','02-30','03-00'])assert.throws(()=>birthdayPlan(md,'2026-01-01'))
})
test('private calendar is timed locally, omits past events, IDs stable, no personal text',()=>{
  const first=new Date(2026,11,21,8,59)
  const ics=calendar(p,first)
  assert.doesNotMatch(ics,/robin|blue|scooters/i)
  assert.equal(ics.match(/BEGIN:VALARM/g).length,10)
  assert.equal(new Set(ics.match(/UID:.+/g)).size,10)
  assert.match(ics,/DTSTART:20261221T090000\r\n/)
  assert.match(ics,/DTSTART:20261228T090000\r\n/)
  assert.match(ics,/TRIGGER:PT0S/)
  const later=calendar(p,new Date(2026,11,21,9))
  assert.equal(later.match(/BEGIN:VEVENT/g).length,9)
  assert.deepEqual(later.match(/UID:.+/g),ics.match(/UID:.+/g).slice(1))
})
test('calendar nickname opt-in escapes syntax, folds UTF-8 safely and rejects injection',()=>{
  const ics=calendar({...p,name:'🤍'.repeat(12)+';a,b\\'},new Date(),true)
  for(const line of ics.split('\r\n')) assert.ok(Buffer.byteLength(line)<=75)
  assert.ok(ics.replaceAll('\r\n ','').includes('🤍'.repeat(12)+'\\;a\\,b\\\\'))
  assert.throws(()=>calendar({...p,name:'X\r\nATTENDEE:evil'}))
})
test('real rides are distinct from miniature building sets and support typed constraints',()=>{
  for(const word of ['bicycles','riding toys','ride-on','kick scooter','bikes','bmx']) assert.ok(isRide(word))
  assert.ok(!isRide('LEGO bike'))
  assert.deepEqual(rideQuery('blue bikes or scooters for age 9 under $85'),{age:'9',budget:'85',kind:'any',color:'blue',powered:false})
  assert.ok(rideQuery('electric scooter').powered)
  assert.equal(rideQuery('bike').kind,'bike')
  assert.equal(rideQuery('scooter').kind,'scooter')
})
test('age, price, rider weight and requested motor override stars and color',()=>{
  for(const f of [{age:4},{weight:144},{cap:2799},{gear:5701},{powered:true},{kind:'bike'}])
    assert.equal(compareRides({...q,...f}).matches.length,0)
  const r=compareRides({...q,weight:143,cap:2800})
  assert.equal(r.matches.length,1)
  assert.equal(r.matches[0].room,1)
  assert.ok(!r.matches[0].match)
  assert.equal(r.excluded.length,3)
  assert.deepEqual(compareRides(q).matches.map(a=>a.item.cents),[2799,3998,5499])
  assert.throws(()=>compareRides({...q,weight:NaN}))
})
test('review scores average site means and never multiply republished feeds or color rows',()=>{
  const a={name:'A',score:4.6,count:40,pool:'one'},b={name:'B',score:4.7,count:3,pool:'two'}
  assert.equal(combine([a,b]).score,4.65)
  assert.equal(combine([a,{...a,name:'Alias'},a]).score,null)
  assert.equal(combine([a,{...b,count:0},{...b,score:6}]).score,null)
  assert.match(rating('razor-a'),/4.65\/5.*2 sites/)
  assert.match(rating('razor-a'),/1,877 ratings/)
  assert.match(rating('razor-a'),/2,904 ratings/)
  assert.match(rating('razor-a3'),/4.55\/5/)
  assert.match(rating('throttle'),/Single site/)
  assert.doesNotMatch(rating('unknown'),/Combined/)
})
