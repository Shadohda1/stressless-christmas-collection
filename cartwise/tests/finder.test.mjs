import test from 'node:test'
import assert from 'node:assert/strict'
import {findProducts, deviceKind} from '../public/finder.mjs'
import {products} from '../public/catalog.mjs'
import {giftPage,listPage,finder,matches,phonePage} from '../public/views.mjs'
import {initial,plan,rank,devices} from '../public/logic.mjs'
const search=q=>findProducts(q,products)
const empty={devices:false,books:false,ids:[]}

test('a separate search only offers relevant investigations',()=>{
  for(const q of ['phone','phone for my 8 year old','kids cell phone','GPS watch','smartwatch','watches','Pinwheel','Genesis 4','smartphones'])
    assert.deepEqual(search(q),{...empty,devices:true},q)
  for(const q of ['books','e-book','reading'])assert.deepEqual(search(q),{...empty,books:true},q)
  for(const q of ['','  ','a','headphones','microphone','notebook','phonebook','watchmaker','bookcase','unknown',null,1,'phone'.repeat(22)])
    assert.deepEqual(search(q),empty,String(q))
})

test('local names, interests and numbers lead to the right sets without including devices',()=>{
  for(const q of ['red panda','The Réd Pánda','LEGO 31394','set #31394'])assert.deepEqual(search(q).ids,['31394'])
  assert.deepEqual(search('turtle').ids,['31377'])
  assert.equal(search('lego').ids.length,9)
  assert.ok(search('birds').ids.includes('31173'))
  assert.ok(search('flowers').ids.includes('10343'))
  assert.equal(search('purple panda').ids.length,0)
  assert.equal(findProducts('red panda',[...products,...products]).ids.length,1)
})

test('only a requested category exposes the device workflow',()=>{
  const state=initial(),result=plan(state)
  for(const view of [giftPage(state,result),listPage(state,result),finder(state),matches(state,'turtle','0')]){
    assert.doesNotMatch(view,/Phone check|Compare phones|investigate|page:phone/i)
  }
  assert.match(matches(state,'phone','0'),/Compare phones &amp; watches for Mia/)
  assert.match(matches(state,'turtle','0'),/Compare for Mia/)
  assert.match(matches(state,'orchid','0'),/Recommended for ages/)
  assert.match(matches(state,'turtle',''),/Before you buy/)
})

test('a recipient search is a draft with escaped names, separate age and no automatic selection',()=>{
  const state=initial()
  state.people[0].name='<img src=x>'
  const before=structuredClone(state)
  const draft={name:state.people[0].name,profile:{...state.phone,age:12}}
  const view=phonePage(state,plan(state),draft)
  assert.match(view,/Devices for &lt;img src=x&gt;/)
  assert.match(view,/name="age"[^>]*value="12"/)
  assert.doesNotMatch(view,/data-action="device:/)
  assert.doesNotMatch(finder(state)+matches(state,'phone','0')+matches(state,'<img src=x>',''),/<img/)
  assert.deepEqual(state,before)
})

test('device type and all other must-haves remain hard requirements',()=>{
  const p=initial().phone
  for(const kind of ['watch','phone']){
    const found=rank(devices,{...p,must:[kind]})
    assert.ok(found.some(g=>g.reasons.length===0))
    for(const g of found.filter(g=>!g.reasons.length))assert.equal(products.find(v=>v.id===g.id).kind,kind)
  }
  assert.ok(rank(devices,{...p,must:['watch','phone']}).every(g=>g.reasons.length))
})

test('a device draft uses the same category evidence as the search results',()=>{
  for(const q of ['gpswatch','GPS-watch','wearable','wearables','Gabb Watch 3e','smartwatches','watch for my child']){
    assert.equal(search(q).devices,true,q)
    assert.equal(deviceKind(q,devices),'watch',q)
  }
  for(const q of ['Pinwheel','Genesis 4','cell-phone','smartphones']) assert.equal(deviceKind(q,devices),'phone',q)
  for(const q of ['Bark','gps','phone or watch','unknown']) assert.equal(deviceKind(q,devices),'',q)
})
