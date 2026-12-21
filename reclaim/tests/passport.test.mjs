import {test} from 'node:test'
import assert from 'node:assert/strict'
import {start,apply} from '../public/cases.mjs'
import {parsePassport,serialize,transcript,reuse} from '../public/passport.mjs'
const c=start({merchant:'Winter Shop',kind:'refund',story:'I returned a scarf.',goal:'Please return my payment.',amount:'80',alternative:'original',minimum:'40',label:'Return receipt',consent:true})
test('redacted passport contains only selected fields, import never grants authority',()=>{
 const raw=serialize(apply(c,{type:'posted',label:'Statement',checked:true,amount:'50'}),['story','goal','balance'])
 assert.doesNotMatch(raw,/Winter Shop|receipt|Statement|40|consent|posted|approval|alternative/)
 const p=parsePassport(raw)
 assert.match(transcript(p),/Outstanding \$30/)
 assert.deepEqual(reuse(p),{story:c.story,goal:c.goal})
 assert.throws(()=>serialize(c,[]))
})
test('demo remains labelled and never opens an assisted case',()=>{
 const p=parsePassport(serialize(start({},true),['story','goal','documents','history','terms']))
 assert.match(transcript(p),/CONTROLLED DEMO/)
 assert.throws(()=>reuse(p))
})
test('reject malformed or oversize passports and unsafe draft fields',()=>{
 const p=parsePassport(serialize(c,['story']))
 for (const value of ['',null,'x'.repeat(160001),'[]',JSON.stringify({...p,demo:'false'}),
    JSON.stringify({...p,fields:{...p.fields,approved:true}}),JSON.stringify({...p,fields:{}}),
    JSON.stringify({...p,fields:{story:'text\u202e'}})])
   assert.throws(()=>parsePassport(value))
 assert.throws(()=>reuse({...p,fields:{story:'PIN 0000'}}))
})
test('hiding evidence also hides labels in promise and history, regardless of redaction order',()=>{
  let current=apply(c,{type:'promised',amount:'80',outcome:'Refund',label:'Private family receipt',due:'2026-12-20'})
  current=apply(current,{type:'note',note:'WINTER SHOP filed the private family receipt.'})
  current=apply(current,{type:'posted',amount:'40',label:'Bank letter',checked:true})
  const fields=['history','promise','notes']
  const redacted=serialize(current,fields)
  assert.doesNotMatch(redacted,/Private family receipt|winter shop|Bank letter|\$40|\$80/i)
  assert.match(redacted,/2026-12-20/)
  assert.match(serialize(current,[...fields,'documents']),/Private family receipt/)
})
