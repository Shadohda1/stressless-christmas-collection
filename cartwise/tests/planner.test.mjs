import test from 'node:test'
import assert from 'node:assert/strict'
import {
  productById, kits, devices, initial, person, budgetEdit, parseAmount, validate, evaluate,
  rank, plan, record, giftStale, deviceStale
} from '../public/logic.mjs'
import { giftPage, phonePage, listPage, personForm, compare } from '../public/views.mjs'

test('budget entry accepts exact cents and rejects out-of-range or imprecise values',()=>{
  assert.equal(parseAmount('0'),0)
  assert.equal(parseAmount('9.9'),990)
  assert.equal(parseAmount('9.99'),999)
  assert.equal(parseAmount('99999.99'),9999999)
  for(const value of ['','-1','100000','3.001','Infinity','1e2',' ',null]) {
    assert.equal(parseAmount(value),null)
  }
})

test('initial plan has four distinct compatible sets, and responds to reductions and recovery',()=>{
  const state=initial()
  const original=plan(state)
  assert.deepEqual(original.picks.map(g=>g.id),['31377','60486','31394','10344'])
  assert.equal(original.total,7996)
  state.budget=6000
  const smaller=plan(state)
  assert.equal(smaller.total,5996)
  assert.equal(smaller.count,4)
  assert.equal(smaller.picks[2].id,'31376')
  state.budget=2000
  assert.equal(plan(state).count,2)
  state.budget=0
  assert.ok(plan(state).picks.every(g=>!g))
  state.budget=9000
  assert.deepEqual(plan(state),original)
})

test('personal cap, age, accessibility, deadline, and piece limit rule gifts out',()=>{
  const child=person('A',8,2999,['orchid'])
  const orchid=productById.get('10343')
  assert.equal(evaluate(orchid,child,'2027-01-03').reasons.length,2)
  child.age=18
  assert.equal(evaluate(orchid,child,'2027-01-03').reasons.length,1)
  assert.equal(evaluate(orchid,child,'2027-01-04').reasons.length,0)
  child.cap=2998
  child.maxPieces=273
  assert.equal(evaluate(orchid,child,'2027-01-04').reasons.length,2)
  const state=initial()
  state.people[0].must=['large pieces']
  assert.equal(plan(state).picks[0],null)
  state.people[0].must=['confirmed delivery']
  assert.equal(plan(state).picks[0],null)
  state.people[0].must=[]
  state.people[0].age=4
  assert.equal(plan(state).picks[0],null)
})

test('holds survive budget changes without overriding constraints, skips stay empty',()=>{
  const state=initial()
  state.people[0].lock='31394'
  state.people[1].lock='skip'
  assert.equal(plan(state).picks[0].id,'31394')
  assert.notEqual(plan(state).picks[2]?.id,'31394')
  state.budget=2500
  const tight=plan(state)
  assert.deepEqual(tight.picks.slice(0,2),[null,null])
  assert.match(tight.blocked[0],/paused/)
  state.budget=9000
  assert.equal(plan(state).picks[0].id,'31394')
  state.people[0].age=7
  assert.equal(plan(state).picks[0],null)
  assert.equal(plan(state).picks[2].id,'31394')
})

test('eight people across a range of budgets never get duplicates or an ineligible item',()=>{
  const state=initial()
  state.people.push(...state.people.map(p=>({...p,age:20})))
  state.people[0].lock='31377'
  assert.ok(validate(state))
  for(let budget=0;budget<18000;budget+=899) {
    state.budget=budget
    const {picks,total,count}=plan(state)
    assert.ok(total<=budget)
    assert.equal(new Set(picks.filter(Boolean).map(g=>g.id)).size,count)
    picks.forEach((g,i)=>{
      if(g) {
        assert.equal(g.reasons.length,0)
        assert.ok(state.people[i].cap>=g.cents)
        assert.ok(kits.includes(productById.get(g.id)))
      }
    })
  }
})

test('gender does not influence recommendations',()=>{
  const state=initial()
  const before=plan(state)
  state.people[0].gender='any'
  assert.deepEqual(plan(state),before)
})

test('phone check requires age evidence, a handset and year-one affordability',()=>{
  const {phone}=initial()
  const options=rank(devices,phone)
  assert.deepEqual(options.filter(g=>!g.reasons.length).map(g=>g.id),['pinwheel'])
  assert.equal(productById.get('pinwheel').initial,13899)
  assert.equal(options[0].cents,5900+4*7999)
  assert.ok(options.find(g=>g.id==='bark').reasons.some(r=>r.includes('Age')))
  assert.ok(options.find(g=>g.id==='gabb-watch').reasons.some(r=>r.includes('watch')))
  phone.cap=37895
  assert.ok(rank(devices,phone).every(g=>g.reasons.length))
  phone.cap=90000
  phone.must.push('911')
  assert.ok(rank(devices,phone).every(g=>g.reasons.length))
  phone.age=9
  assert.deepEqual(rank(devices,phone).filter(g=>!g.reasons.length).map(g=>g.id),['gabb'])
  phone.must.push('screen reader')
  assert.ok(rank(devices,phone).every(g=>g.reasons.length))
})

test('impossible requirements produce a no-buy result with exclusions and no add action',()=>{
  const state=initial()
  state.phone.must.push('screen reader')
  const html=phonePage(state)
  assert.match(html,/No verified match/)
  assert.match(html,/Why others fell short/)
  assert.doesNotMatch(html,/data-action="device:/)
})

test('gift and phone lists have separate budgets, save reliably and block obsolete store links',()=>{
  const state=initial()
  state.gifts=plan(state).picks.map(record)
  state.device=record(rank(devices,state.phone)[0])
  const restored=JSON.parse(JSON.stringify(state))
  assert.equal(validate(restored),true)
  assert.equal(giftStale(restored,plan(restored)),false)
  assert.equal(deviceStale(restored),false)
  const saved=listPage(restored,plan(restored))
  assert.equal(saved.match(/<a /g).length,5)
  restored.budget=2000
  assert.equal(giftStale(restored,plan(restored)),true)
  assert.equal(deviceStale(restored),false)
  restored.phone.cap=100
  assert.equal(deviceStale(restored),true)
  const obsolete=listPage(restored,plan(restored))
  assert.doesNotMatch(obsolete,/<a /)
  assert.match(obsolete,/Review required/)
})

test('invalid persisted data is rejected before rendering',()=>{
  const good=initial()
  assert.ok(validate(good))
  assert.ok(validate(initial(false)))
  for(const invalid of [null,{},[],{v:2},{budget:-1},{date:'2025-02-29'}, {title:'  '},
    {people:[null]}, {people:[{...good.people[0],lock:'bad'}]}, {people:[{...good.people[0],likes:['bad']}]},
    {device:{id:'bad',price:1}}, {gifts:[{}]}, {phone:{...good.phone,must:['gps']}}]) {
    assert.equal(validate(invalid && Object.keys(invalid).length?{...good,...invalid}:invalid),false)
  }
})

test('profile free text is escaped across edits, matching, and saved list',()=>{
  const state=initial()
  const value='"><img src=x onerror=alert(1)>'
  state.title=state.people[0].name=state.people[0].gender=value
  const result=plan(state)
  state.gifts=result.picks.map(record)
  assert.ok(validate(state))
  for(const html of [giftPage(state,result),personForm(state.people[0],0),compare(state,result,0),listPage(state,result)]) {
    assert.doesNotMatch(html,/<img/)
    assert.match(html,/&lt;img/)
  }
})

test('sources link directly to secure external sites without opener access',()=>{
  const state=initial()
  const result=plan(state)
  const html=phonePage(state)+compare(state,result,0)
  const links=[...html.matchAll(/<a [^>]+>/g)]
  assert.ok(links.length>=devices.length+kits.length)
  for (const [tag] of links) {
    assert.match(tag,/href="https:\/\//)
    assert.match(tag,/rel="noopener noreferrer"/)
  }
})

test('annual Pinwheel is opt-in and changes upfront and annual estimates, preserving old list cost',()=>{
  const state=initial()
  state.device=record(rank(devices,state.phone)[0])
  assert.equal(state.device.price,37896)
  state.phone.cap=36000
  assert.ok(rank(devices,state.phone).every(g=>g.reasons.length))
  state.phone.prepay=true
  const annual=rank(devices,state.phone)[0]
  assert.equal(annual.id,'pinwheel')
  assert.equal(annual.cents,34399)
  assert.equal(annual.reasons.length,0)
  const html=phonePage(state)
  assert.match(html,/Up front<strong>\$343\.99/)
  assert.match(html,/First year<strong>\$343\.99/)
  assert.equal(deviceStale(state),true)
  assert.equal(state.device.price,37896)
  assert.match(listPage(state,plan(state)),/Review required/)
  state.device=record(annual)
  assert.equal(deviceStale(state),false)
  assert.ok(validate(JSON.parse(JSON.stringify(state))))
  state.phone.cap=45000
  state.phone.prepay=false
  assert.equal(deviceStale(state),true)
})

test('known unsupported 911 on Gabb Watch differs from unverified 911 on Pinwheel',()=>{
  const {phone}=initial()
  phone.must.push('911')
  assert.ok(evaluate(productById.get('gabb-watch'),phone).reasons.includes('Cannot call 911'))
  assert.ok(evaluate(productById.get('pinwheel'),phone).reasons.includes('911 calling unverified'))
})

test('typing invalid inputs previews each prefix without changing saved cents', () => {
  const savedCents = 4321;
  for (const [text, previews] of [
    ['12.345', [100, 1200, 4321, 1230, 1234, 4321]],
    ['123456', [100, 1200, 12300, 123400, 1234500, 4321]],
  ]) {
    for (let i = 1; i <= text.length; i++) {
      const preview = previews[i - 1];
      assert.deepStrictEqual(budgetEdit(savedCents, text.slice(0, i)), {
        preview, valid: preview !== 4321,
      });
      assert.strictEqual(savedCents, 4321);
    }
  }
});
test('clear, invalid paste, cents, leading zeros, zero, and maximum', () => {
  const savedCents = 4321;
  for (const [raw, preview, valid] of [
    ['', 4321, false], ['$12.34', 4321, false],
    [' 12', 4321, false], ['12\n', 4321, false],
    ['1e2', 4321, false], ['１２', 4321, false],
    ['0', 0, true], ['0.00', 0, true],
    ['12.3', 1230, true], ['12.34', 1234, true],
    ['00001.02', 102, true], ['00000', 0, true],
    ['99999.99', 9999999, true],
  ]) {
    assert.deepStrictEqual(budgetEdit(savedCents, raw), {preview, valid});
    assert.strictEqual(savedCents, 4321);
  }
});
