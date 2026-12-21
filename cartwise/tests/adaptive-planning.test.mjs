import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  plan, initial, person, lowerCost, stressTest, giftStale, withoutPerson, validate,
  record, sliderMax, kits, devices, evaluate
} from '../public/logic.mjs'
import { giftPage, proposal, compare, listPage, stressResults, buyReport } from '../public/views.mjs'

function savedSample(budget=9000) {
  const state={...initial(),budget}
  state.gifts=plan(state).picks.map(record)
  return state
}

test('adding a forgotten recipient keeps the approved copy until the explicit acceptance step',()=>{
  const state=savedSample(8000)
  const saved=structuredClone(state.gifts)
  state.people.push(person('Leo',7,2000,['hamster']))
  const next=plan(state)
  assert.equal(next.total,7795)
  assert.equal(next.count,5)
  assert.deepEqual(next.picks.map(g=>g.id),['31377','60486','31173','10344','31376'])
  assert.equal(giftStale(state,next),true)
  assert.ok(validate(JSON.parse(JSON.stringify(state))))
  const preview=proposal(state,next)
  for(const text of ['Adding Leo','$79.96 → $77.95','Red Panda','Tropical Toucan','New to this list','Accept changes','Keep saved list']) {
    assert.ok(preview.includes(text))
  }
  const list=listPage(state,next)
  assert.match(list,/Added since you saved · Leo/)
  assert.doesNotMatch(list,/<a /)
  assert.deepEqual(state.gifts,saved)
  state.gifts=next.picks.map(record)
  assert.equal(giftStale(state,plan(state)),false)
})

test('new, currently unmatchable people also need a list revision, and remain after reload',()=>{
  const state=savedSample()
  state.people.push(person('Alex',3,1000,[]))
  const restored=JSON.parse(JSON.stringify(state))
  assert.ok(validate(restored))
  const next=plan(restored)
  assert.equal(next.picks[4],null)
  assert.equal(giftStale(restored,next),true)
  assert.match(proposal(restored,next),/Still without gifts · Alex/)
  assert.equal(validate({...state,people:state.people.slice(0,3)}),false)
})

test('saved choices outweigh preferences, never mandatory rules or caps',()=>{
  const state=savedSample()
  state.people[2].likes=['toucan','ocean','tropical']
  const same=plan(state)
  assert.equal(same.picks[2].id,'31394')
  assert.equal(same.picks[2].score,0)
  assert.ok(stressTest(state,same).report.issues.some(i=>i.code==='weak' && i.index===2))
  state.people[2].cap=1800
  const changed=plan(state)
  assert.equal(changed.picks[2].id,'31173')
  assert.equal(giftStale(state,changed),true)
  const audit=stressTest(state,changed)
  assert.ok(audit.prior.issues.some(i=>i.code==='personal' && i.index===2))
  assert.ok(audit.prior.issues.some(i=>i.code==='excluded' && i.index===2))
  assert.match(proposal(state,changed),/over personal limit/)
  state.people[2].must=['large pieces']
  assert.equal(plan(state).picks[2],null)
})

test('profile removal keeps saved assignments aligned, including pending additions',()=>{
  const state=savedSample()
  state.people.push(person('Leo'))
  const next=withoutPerson(state,1)
  assert.equal(next.people[1].name,'Avery')
  assert.equal(next.gifts[1].id,'31394')
  assert.equal(state.gifts.length,4)
  assert.equal(next.gifts.length,3)
  assert.equal(next.people.length,4)
  assert.ok(validate(next))
  const removeNew=withoutPerson(next,3)
  assert.deepEqual(removeNew.gifts,next.gifts)
  assert.equal(giftStale(removeNew,plan(removeNew)),false)
  assert.throws(()=>withoutPerson(state,-1),RangeError)
  let last=removeNew
  while(last.people.length) last=withoutPerson(last,0)
  assert.equal(last.gifts,null)
  assert.ok(validate(last))
})

test('a paused hold does not block another recipient from holding an available set',()=>{
  const state=savedSample()
  state.people[0].lock='31394'
  state.people[0].age=7
  const current=plan(state)
  assert.equal(current.picks[0],null)
  assert.equal(current.picks[2].id,'31394')
  const html=compare(state,current,2)
  assert.match(html,/data-action="hold:2:31394"/)
  assert.doesNotMatch(html,/Held for another person/)
  state.people[0].age=8
  const resumed=plan(state)
  assert.equal(resumed.picks[0].id,'31394')
  assert.notEqual(resumed.picks[2]?.id,'31394')
  assert.doesNotMatch(compare(state,resumed,2),/data-action="hold:2:31394"/)
})

test('stress test computes household extras, surfaces a cheaper option, and leaves the plan untouched',()=>{
  const state=savedSample()
  const snapshot=structuredClone(state)
  const current=plan(state)
  const {report,cheaper}=stressTest(state,current,2000)
  assert.equal(report.total,9996)
  assert.equal(report.remaining,-996)
  assert.deepEqual(report.issues,[{code:'over',index:-1}])
  assert.equal(cheaper.total,5996)
  assert.equal(cheaper.count,current.count)
  assert.ok(cheaper.picks.every((g,i)=>g.score>0 && g.cents<=state.people[i].cap))
  assert.match(stressResults(state,current,2000),/data-action="cheaper:2000"/)
  assert.doesNotMatch(stressResults(state,current,5000),/data-action="cheaper:/)
  assert.match(proposal(state,current,cheaper,2000),/data-action="acceptCheaper:2000"/)
  assert.deepEqual(state,snapshot)
  state.gifts=cheaper.picks.map(record)
  assert.deepEqual(plan(state).picks,cheaper.picks)
  assert.equal(lowerCost(state,plan(state)),null)
})

test('stress test shows duplicate saved selections, skips, unmatched holds and extras separately',()=>{
  const state=savedSample()
  state.gifts[1]=state.gifts[0]
  state.people[2].lock='31394'
  state.people[2].cap=900
  state.people[3].lock='skip'
  const current=plan(state)
  const {report,prior}=stressTest(state,current,11)
  assert.ok(prior.issues.some(i=>i.code==='duplicate'))
  assert.ok(report.issues.some(i=>i.index===2 && i.code==='held'))
  assert.ok(!report.issues.some(i=>i.index===3))
  assert.equal(report.total,current.total+11)
  const html=stressResults(state,current,11)
  for(const text of ['Duplicates found','Skipped by choice','Hold or skip not satisfied','accessory costs']) assert.ok(html.includes(text))
  assert.throws(()=>stressTest(state,current,-1),TypeError)
})

test('economy preview never drops a covered person, overrides holds or fills intentional skips',()=>{
  const state=savedSample()
  state.people[0].lock='31377'
  state.people[1].lock='skip'
  const current=plan(state)
  const less=lowerCost(state,current)
  assert.ok(less)
  assert.deepEqual(less.picks.map(Boolean),current.picks.map(Boolean))
  assert.equal(less.picks[0].id,'31377')
  assert.equal(less.picks[1],null)
  state.people[2].lock='31394'
  assert.equal(lowerCost(state,plan(state)),null)
})

test('maximum exact input never creates a six-digit invalid slider position',()=>{
  const state=savedSample(9999999)
  assert.ok(validate(state))
  assert.equal(sliderMax(state.budget),99999)
  const html=giftPage(state,plan(state))
  assert.match(html,/id="slider" min="0" max="99999" step="1" value="99999"/)
  assert.doesNotMatch(html,/100000/)
})

test('before-you-buy reports separate evidence, limitations, review samples and hidden costs for all products',()=>{
  const state=initial()
  for(const item of kits.concat(devices)) {
    const device=devices.includes(item)
    const pick=evaluate(item,device?state.phone:state.people[0],state.date)
    const html=buyReport(item,pick,device?null:state.date)
    for(const text of ['Safety &amp; fit','Delivery &amp; returns','Review evidence','What you pay',item.url]) {
      assert.ok(html.includes(text))
    }
    if(!item.review) assert.match(html,/No verified review pattern/)
    if(item.id==='pinwheel') {
      assert.match(html,/\$319\.96 for service/)
      assert.match(html,/\$378\.96 total/)
      assert.match(html,/inaccurate location tracking/)
    }
    if(item.id==='31377') assert.match(html,/Only one can be built at a time/)
  }
})
