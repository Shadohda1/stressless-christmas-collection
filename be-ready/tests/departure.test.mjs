import test from 'node:test'
import assert from 'node:assert/strict'
import {due,suggestions} from '../public/departure.mjs'

test('departure opens at leave time, catches a late wake and respects dismissal',()=>{
  const plan={depart:80000,start:120000}
  assert.equal(due(plan,79999,false),false)
  assert.equal(due(plan,80000,false),true)
  assert.equal(due(plan,110000,false),true)
  assert.equal(due(plan,120000,true),false)
  assert.equal(due(plan,420000,false),false)
  assert.equal(due({depart:10,start:0},10,false),false)
  assert.equal(due(null,10,false),false)
  assert.equal(due(plan,NaN,false),false)
})
test('interview suggestions never replace a concrete requirement',()=>{
  const p={title:'JOB INTERVIEW',documents:'Two forms of ID, two copies of your résumé'}
  assert.deepEqual(suggestions(p),['Phone','Keys'])
  assert.equal(p.documents,'Two forms of ID, two copies of your résumé')
  assert.deepEqual(suggestions({title:'Podcast interview'}),['Phone','Keys'])
})
test('clinic suggestions are conditional and deduplicated',()=>{
  for(const title of ["Doctor’s appointment","Dental checkup","Medical appointment","Annual physical"]){
    assert.ok(suggestions({title}).some(x=>x.includes('Insurance card (if applicable)')))
    assert.deepEqual(suggestions({title,documents:'Insurance card, smartphone, keys and identification'}),[])
  }
})
test('an interview can suggest a digital résumé without assuming a print requirement',()=>{
  assert.deepEqual(suggestions({title:'Interview',documents:'Two forms of ID'}),
    ['Phone','Keys','Résumé (digital copy if useful)'])
  assert.deepEqual(suggestions({title:'Hiring interview',documents:'CV, photo ID, phone, keys'}),[])
})

test('optional suggestions respect restrictions in original text and calendar descriptions',()=>{
  for (const source of ['Bring: No laptops, phones or cameras. No printed résumés.', 'DESCRIPTION:No phones or résumés allowed.', 'Do not bring anything.', 'No cellphones allowed.', 'Do not bring a cellphone.']) {
    assert.deepEqual(suggestions({title:'Job interview',source}),[])
  }
  assert.deepEqual(suggestions({title:'Interview',source:'Bring: two forms of ID'}),['Phone','Keys','Photo ID','Résumé (digital copy if useful)'])
})

test('exclusive language blocks suggestions that could conflict with the invitation',()=>{
  for(const source of ['Phones are off-limits.', 'Only bring photo ID.', 'Leave at home: phones.',
      'You may only bring your ID.', 'Phones and cameras are off‑limits. Bring only photo ID.', 'Phone-free zone.'])
    assert.deepEqual(suggestions({title:'Job interview',source}),[],source)
})

test('an explicit opt-out keeps only the confirmed list',()=>{
  const plan={title:'Interview',documents:'Photo ID',suggestionsOff:true}
  assert.deepEqual(suggestions(plan),[])
  assert.equal(plan.documents,'Photo ID')
})
