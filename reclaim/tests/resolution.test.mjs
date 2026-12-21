import { test } from 'node:test'
import assert from 'node:assert/strict'
import { apply, start, canClose, summary, suggest, draft, restore } from '../public/cases.mjs'
import { home, desk, stage, record } from '../public/views.mjs'
import { watch } from '../public/watch.mjs'

const data = {schema:2, consent:true, merchant:'Home Shop', kind:'refund', amount:'128',
  goal:'Please return the extra payment.', story:'I paid for one lamp twice.', minimum:'100',
  alternative:'original', escalate:true, disclose:false}
const date='2026-12-20'
const now=Date.parse(date+'T12:00:00')
const begin = patch=>start({...data,...patch},false,now)
const act = (c,type,patch={})=>apply(c,{type,...patch},now)
const verify = (c,type,label,patch={})=>act(c,type,{label,checked:true,...patch})
const post = (c,amount,label)=>verify(c,'posted',label,{amount})
const promise = c=>act(c,'promised',{amount:'128',label:'Business reply',outcome:'Reverse the extra charge',due:'2026-12-19'})

test('explicit card theft or unauthorized use takes priority over ordinary dispute wording',()=>{
  for (const story of [
    'My debit card was just stolen and I was charged twice.', 'My cards were stolen',
    'I did not authorize this credit card charge', 'I did not authorize this debit.',
    'I never approved these transactions.', 'My cards have recently been stolen.',
    'Someone stole both of my cards', 'My cards are now missing', 'My card was illegally taken',
    'An unauthorised debit on my card', 'Someone stole my credit and debit cards.',
    'My credit card was cloned and the purchase was duplicated.'
  ]) {
    assert.equal(suggest(story),'urgent',story)
    assert.throws(()=>begin({story}))
  }
  assert.equal(suggest('My debit card was charged twice for a missing package.'),'duplicate')
  assert.equal(suggest('Lost package paid by credit card'),'delivery')
})

test('missing or incorrect approval text cannot unlock an email handoff or a live sent transition',()=>{
  for (const snapshot of [undefined, '', null, 'A different draft']) {
    const saved = restore([{data,demo:false,time:now},{data:{type:'approve',snapshot},time:now}])
    assert.match(stage(saved),/Review updated/)
    assert.doesNotMatch(desk(saved),/mailto:|Copy letter/)
    assert.throws(()=>act(saved,'sent'))
    const renewed = act(saved,'approve',{snapshot:draft(saved)})
    assert.match(desk(renewed),/mailto:/)
  }
})

test('an elapsed date prompts a manual check without treating a partial credit or deadline as evidence of failure',()=>{
  const promised=promise(begin())
  assert.equal(watch(promised,'2026-12-19').late,false)
  const partial=post(promised,'80','Bank notice')
  const temp=act(partial,'provisional',{amount:'48',label:'Pending entry'})
  assert.deepEqual([watch(temp,date).late,watch(temp,date).remaining,temp.failed],[true,4800,false])
  assert.throws(()=>act(temp,'failure',{reason:'missing',label:'No refund'}))
  assert.throws(()=>verify(temp,'failure','Bank notice',{reason:'missing'}))
  assert.throws(()=>act(temp,'close'))
  const failed=verify(temp,'failure','Later statement',{reason:'missing'})
  assert.equal(watch(failed,date).state,'Resolution failed')
  assert.equal(failed.closed,false)
  assert.match(draft(failed),/has not posted in full/)
  assert.match(draft(failed),/2026-12-19/)
  assert.match(draft(failed),/\$48/)
  assert.doesNotMatch(draft(failed),/Later statement|Business reply/)
  assert.match(desk(failed),/Draft supervisor request/)
  const supervisor=act(failed,'escalate')
  assert.match(draft(supervisor),/supervisor/)
  assert.doesNotMatch(desk(supervisor),/mailto:/)
  const approved=act(supervisor,'approve',{snapshot:draft(supervisor)})
  const paid=post(approved,'48','Final credit')
  assert.doesNotMatch(desk(paid),/mailto:/)
  assert.equal(canClose(paid),false)
  const verified=act(paid,'provisional',{amount:'0',label:'Temporary credit released'})
  assert.equal(verified.failed,false)
  assert.equal(watch(act(verified,'close'),date).state,'Resolution verified')
})

test('an incremental offer is evaluated with the credits posted at the time of the offer',()=>{
  const initial=post(begin(),'80','First credit')
  const offer=act(initial,'offer',{amount:'20',note:'Additional refund proposed.'})
  assert.match(desk(offer),/\$20 additional offer.*\$80 already posted.*Combined value \$100/)
  assert.doesNotMatch(desk(offer),/Below your minimum/)
  const low=act(initial,'offer',{amount:'19.99',note:'Partial refund proposed.'})
  assert.match(desk(low),/Below your minimum/)
  assert.equal(summary(low).received,8000)
  assert.equal(canClose(low),false)
})

test('partial reversal after closure retains the verified balance, history, and proof labels across replay',()=>{
  const events=[
    {type:'posted',amount:'128',label:'Original credit',checked:true},
    {type:'close'},
    {type:'failure',reason:'reversed',label:'Later debit',reverse:'Original credit',amount:'48',checked:true}
  ]
  const journal=[{data,demo:false,time:now},...events.map(data=>({data,time:now}))]
  const closed=restore(journal.slice(0,-1))
  assert.match(desk(closed),/Reopen case/)
  assert.match(record('failure',closed)[1],/Amount reversed/)
  assert.throws(()=>verify(closed,'failure','Proof',{reason:'reversed',amount:'129',reverse:'Original credit'}))
  assert.throws(()=>verify(closed,'failure','Proof',{reason:'reversed',amount:'48',reverse:'Missing'}))
  const reopened=restore(journal)
  assert.equal(reopened.closed,false)
  assert.equal(watch(reopened,date).state,'Case reopened')
  assert.equal(summary(reopened).received,8000)
  assert.equal(summary(reopened).remaining,4800)
  assert.match(draft(reopened),/reversed/)
  assert.doesNotMatch(desk(reopened),/mailto:/)
  assert.throws(()=>act(reopened,'undoCredit'))
  assert.throws(()=>post(reopened,'48','Original credit'))
  const repaired=act(post(reopened,'48','Restored credit'),'close')
  assert.equal(repaired.activity.filter(a=>a.text==='Verified and closed.').length,2)
  assert.equal(repaired.proofs.length,3)
})

test('cancellation requires checking the next bill, and a repeat charge invalidates the earlier confirmation',()=>{
  const cancel=begin({kind:'cancel',amount:'',minimum:'',goal:'Stop renewal.'})
  const promised=act(cancel,'promised',{outcome:'Stop the renewal',label:'Renewal email',due:'2026-12-01'})
  assert.equal(watch(promised,date).late,true)
  const future=verify(promised,'confirm','Cancellation accepted',{cycleDue:'2026-12-21'})
  assert.equal(watch(future,date).late,false)
  assert.throws(()=>verify(future,'cycle','Next statement'))
  assert.throws(()=>act(future,'close'))
  const confirmed=verify(promised,'confirm','Cancellation accepted',{cycleDue:'2026-12-18'})
  assert.equal(watch(confirmed,date).late,true)
  const closed=act(verify(confirmed,'cycle','Next statement'),'close')
  const reopened=verify(closed,'failure','Renewal charge',{reason:'renewed'})
  assert.ok(!reopened.confirmed && !reopened.verifiedCycle)
  assert.match(draft(reopened),/cancellation did not take effect/)
  assert.throws(()=>act(reopened,'close'))
  const reconfirmed=verify(reopened,'confirm','Support message')
  assert.equal(canClose(reconfirmed),false)
  assert.equal(canClose(verify(reconfirmed,'cycle','Fresh statement')),true)
})

test('warranty delivery needs its own evidence and a broken remedy needs fresh approval',()=>{
  const warranty=begin({kind:'warranty',escalate:false})
  const promised=promise(warranty)
  const paid=post(promised,'128','Refund')
  assert.throws(()=>act(paid,'close'))
  const done=act(verify(paid,'confirm','Working replacement'),'close')
  const failed=verify(done,'failure','Faulty product',{reason:'warranty'})
  assert.match(draft(failed),/warranty remedy/)
  assert.throws(()=>act(failed,'escalate'))
  assert.equal(canClose(failed),false)
  assert.equal(canClose(verify(failed,'confirm','Second replacement')),true)
})

test('calendar and reference checks prevent bad dates and stale deadlines',()=>{
  const c=begin()
  assert.throws(()=>act(c,'promised',{due:'2026-02-30',amount:'40',label:'Response'}))
  assert.throws(()=>watch(c,'2026-02-29'))
  const promised=act(c,'promised',{due:'2026-02-28',amount:'40',label:'Response'})
  const partial=post(promised,'40','Payment')
  assert.equal(watch(partial,date).late,false)
  assert.equal(canClose(partial),false)
})

test('legacy closure stays historical and never fabricates a next-bill check',()=>{
  const first={...data,kind:'cancel',minimum:'',amount:''}
  delete first.schema
  const journal=[{data:first,time:now,demo:false},{data:{type:'confirm',label:'Email',checked:true},time:now},{data:{type:'close'},time:now}]
  const legacy=restore(journal)
  assert.equal(legacy.verifiedCycle,'')
  assert.equal(watch(legacy,date).state,'Earlier closure')
  assert.doesNotMatch(desk(legacy),/Verified & closed/)
  journal[0].data.schema=2
  assert.throws(()=>restore(journal))
})

test('passport controls and Resolution Watch appear on demo, live, and closed cases',()=>{
  for (const c of [start({},true), begin(), act(post(begin(),'128','Receipt'),'close')]) {
    assert.match(desk(c),/data-go="passport">Advocacy Passport/)
    assert.match(desk(c),/Resolution Watch/)
    assert.match(home([['id',c]],c.demo),/data-go="import">(?:<svg [^>]+><path [^>]+\/><\/svg>)?Import passport<\/button>/)
  }
  assert.match(home([],false),/data-go="import">(?:<svg [^>]+><path [^>]+\/><\/svg>)?Import passport<\/button>/)
})
test('lost cards with brand names, conversational contractions and uncertain payments get priority',()=>{
 for(const story of ["I lost my Visa card","I've lost my Visa credit card and there are two charges.","My wallet's missing.","My card’s been stolen.","I was charged twice on my stolen Visa card.","I can't find my debit card","I have unfamiliar card transactions","My Mastercard is gone."]) {
   assert.equal(suggest(story),'urgent',story)
 }
 assert.equal(suggest('Missing package I bought with a Visa debit card.'),'delivery')
})
test('six card emergencies and six authorized order issues stay separate',()=>{
 const samples=[
  {
    "message": "I've just lost my Visa debit card and can't find it anywhere.",
    "urgent": true
  },
  {
    "message": "Someone stole my wallet, and my Mastercard credit card was inside.",
    "urgent": true
  },
  {
    "message": "My debit card was stolen while I was using the ATM.",
    "urgent": true
  },
  {
    "message": "There's an American Express transaction I didn't make or authorize showing up right now.",
    "urgent": true
  },
  {
    "message": "Can't find my wallet—it’s lost, with my Discover card still in it.",
    "urgent": true
  },
  {
    "message": "My Mastercard credit card just got stolen out of my bag.",
    "urgent": true
  },
  {
    "message": "I ordered this with my Visa, but the package says delivered and never arrived.",
    "urgent": false
  },
  {
    "message": "The purchase on my Mastercard is mine; the shipment just hasn't moved past label created.",
    "urgent": false
  },
  {
    "message": "I bought the jacket myself with American Express, and I'd like to return it because it doesn't fit.",
    "urgent": false
  },
  {
    "message": "I agreed to this subscription and authorized the Discover payment, but the included delivery is late.",
    "urgent": false
  },
  {
    "message": "I authorized one purchase, but the store accidentally billed my Visa twice for that same order.",
    "urgent": false
  },
  {
    "message": "Yep, I placed and paid for the order myself; the seller shipped the wrong item.",
    "urgent": false
  }
]
 for(const {message,urgent} of samples) assert.equal(suggest(message)==='urgent',urgent,message)
})
