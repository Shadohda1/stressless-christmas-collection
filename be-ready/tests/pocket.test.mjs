import test from 'node:test'
import assert from 'node:assert/strict'
import {pocketText} from '../public/pocket.mjs'
const plan={title:'Interview',appointment:'Dec 27, 2026 9:30 AM',checkIn:'Dec 27, 2026 9:15 AM',zone:'America/Denver',place:'100 Main St'}
test('portable arrival details preserve both times, zone, entrance and parking',()=>{
  const result=pocketText({...plan,entrance:'East door',parking:'South lot',room:'Suite 209'})
  for(const value of [...Object.values(plan),'East door','South lot','Suite 209','Saved copy'])assert.ok(result.includes(value))
})
test('raw source and separately stored private fields are omitted',()=>{
  const hidden=Object.fromEntries(['source','contact','notes','documents','preparation','phone','email','id'].map(k=>[k,'PRIVATE']))
  assert.doesNotMatch(pocketText({...plan,...hidden}),/PRIVATE/)
})
test('multiline instructions stay inside the same field',()=>{
  const text=pocketText({...plan,instructions:'Visitor badge\r\nSee reception'})
  assert.match(text,/Instructions:\n  Visitor badge\n  See reception/)
})
test('missing required fields, controls and bidi overrides block the short copy',()=>{
  for(const key of Object.keys(plan)){
    for(const value of [' ',undefined,1,'east\u202ewest','test\0x'])assert.throws(()=>pocketText({...plan,[key]:value}))
  }
  assert.throws(()=>pocketText(Object.create(plan)))
})
