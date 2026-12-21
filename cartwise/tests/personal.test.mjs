import test from 'node:test'
import assert from 'node:assert/strict'
import {initial,plan,record,stressTest,validate,giftStale} from '../public/logic.mjs'
import {listPage,itemForm} from '../public/views.mjs'
import {validExtras,spending} from '../public/extras.mjs'

const item=(name,cents=123,bought=false)=>({name,cents,bought})
test('an older plan has its full budget and a new plan starts empty',()=>{
  const s=initial()
  assert.deepEqual(s.extras,[])
  delete s.extras
  assert.ok(validate(s))
  assert.equal(plan(s).total,7996)
  assert.match(listPage(s,plan(s)),/Add my own item/)
})
test('reserving outside purchases keeps approved records and exposes overspending',()=>{
  const s=initial()
  s.gifts=plan(s).picks.map(record)
  const copy=structuredClone(s.gifts)
  s.extras=[item('Scarf',2001,true),item('Wrap',250)]
  const next=plan(s)
  assert.ok(next.total<=6749)
  assert.ok(giftStale(s,next))
  const audit=stressTest(s,next,300)
  assert.equal(audit.report.total,next.total+2551)
  assert.equal(audit.prior.remaining,-1547)
  assert.deepEqual(s.gifts,copy)
  assert.match(listPage(s,next),/12.47 over/)
  s.extras=[]
  assert.equal(giftStale(s,plan(s)),false)
})
test('an overdrawn budget releases no holds and allows recovery',()=>{
  const s=initial()
  s.people[0].lock='31377'
  s.extras=[item('Headphones',10000)]
  assert.equal(plan(s).count,0)
  assert.equal(stressTest(s,plan(s)).report.remaining,-1000)
  s.extras[0].cents=7500
  assert.equal(plan(s).picks[0].id,'31377')
})
test('bought and pending are exclusive, exact in cents and counted once',()=>{
  assert.deepEqual(spending([item('Wrap',19),item('Hat',130,true)],50,200),
    {planned:19,bought:130,total:199,remaining:1})
  assert.throws(()=>spending([item('Hat',-1)],50,200))
})
test('rejects duplicate, invalid, sparse, misleading or oversized entries on load',()=>{
  for(const extras of [null,{},[item('Wrap'),item('wrap')],[item('Té'),item('Te\u0301')],
    [item('red   hat'),item('Red hat')], [item('a\u202Eb')],[item('')],[item('Gift',1.1)],
    [item('A',1,1)],Array(3),Array.from({length:61},(_,i)=>item('Gift '+i)),[{...item('A'),raw:'x'}]]){
    assert.equal(validExtras(extras),false)
    assert.equal(validate({...initial(),extras}),false)
  }
})
test('stored names are text in the list and the editor',()=>{
  const s={...initial(),extras:[item('"><img src=x>')]}
  for(const html of [listPage(s,plan(s)),itemForm(s.extras[0],0)]) {
    assert.match(html,/&lt;img/)
    assert.doesNotMatch(html,/<img src=x>/)
  }
})
