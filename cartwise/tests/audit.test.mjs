import {auditBasket} from '../public/audit.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
const a={name:'A',cap:3000,lock:null}, gift={id:'one',cents:2900,score:1,reasons:[]}
test('skip by choice is not forgotten and add-ons count toward household costs',()=>{
 const opts={people:[a,{...a,lock:'skip'},a],picks:[gift,null,null],budget:3000,extras:101}
 assert.deepEqual(auditBasket(opts),{total:3001,remaining:-1,issues:[{index:2,code:'missing'},{index:-1,code:'over'}]})
})
test('independent flags for protected holds, duplicated sets and misleading cheap matches',()=>{
 const opts={people:[a,{...a,lock:'two',cap:2800}],picks:[gift,{...gift,reasons:['Unknown delivery'],score:0}],budget:6000}
 assert.deepEqual(auditBasket(opts).issues.map(i=>i.code),['held','duplicate','personal','excluded','weak'])
})
test('malformed or unsafe money is never treated as free',()=>{
 for (const extras of [-1,0.5,NaN,Number.MAX_SAFE_INTEGER]) assert.throws(()=>auditBasket({people:[a],picks:[gift],budget:2900,extras}))
})
