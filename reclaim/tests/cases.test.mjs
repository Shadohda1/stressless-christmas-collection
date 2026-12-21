import { test } from 'node:test'
import assert from 'node:assert/strict'
import { start, apply, restore, draft, safeText, cents, money, canClose, suggest, summary, urgent } from '../public/cases.mjs'
import { desk, stage, home } from '../public/views.mjs'
import { imageSize, inspect } from '../public/attachment.mjs'
import { save, storageKey, unpack } from '../public/storage.mjs'

const data = {
  merchant:'Sample Shop', kind:'duplicate', story:'I paid twice for one order.',
  goal:'Please reverse the second charge.', amount:'100.09', alternative:'original',minimum:'90',
  label:'Store receipt',disclose:false,escalate:false
}
const begin = changes=>start({...data,...changes})
const run = (c,type,values={})=>apply(c,{type,checked:true,...(type==='approve'?{snapshot:draft(c)}:{}),...values})
const credit = (c,amount,label)=>run(c,'posted',{amount,label})

test('controlled demo keeps the full request open until two independent permanent entries post',()=>{
  let c = start({},true)
  for (const step of ['send','counter','check']) {
    assert.throws(()=>run(c,'close'))
    c = run(c,step)
    assert.equal(summary(c).received,0)
    assert.equal(summary(c).remaining,12800)
  }
  assert.equal(c.provisional,12800)
  assert.equal(c.promised,12800)
  assert.match(desk(c),/Controlled demo/)
  const part = run(c,'partial')
  assert.equal(part.provisional,0)
  assert.equal(summary(part).received,8000)
  assert.equal(summary(part).remaining,4800)
  assert.equal(summary(part).unkept,4800)
  assert.throws(()=>run(part,'close'))
  assert.throws(()=>run(part,'partial'))
  const done = run(part,'final')
  assert.equal(canClose(done),true)
  assert.equal(run(done,'close').closed,true)
  assert.equal(c.posted.length,0)
  assert.throws(()=>run(c,'approve'))
  assert.throws(()=>run(begin(),'send'))
})

test('amounts stay in cents, invalid input cannot round or overflow to a valid amount',()=>{
  assert.equal(cents('0.01'),1)
  assert.equal(cents('124.5'),12450)
  assert.equal(money(10110),'$101.10')
  for (const n of ['NaN','3.000','0','-1','1e3','2,000','1.','', '1000000']) assert.throws(()=>cents(n))
  assert.throws(()=>begin({minimum:'101'}))
  assert.throws(()=>begin({amount:'',minimum:''}))
})

test('approval must precede handoff and recording a message as sent',()=>{
  const c = begin()
  assert.doesNotMatch(desk(c),/mailto:|Copy letter/)
  assert.throws(()=>run(c,'sent'))
  assert.doesNotMatch(draft(c),/Store receipt/)
  assert.match(draft(c),/reverse the duplicate only/)
  assert.match(draft(c),/\$100\.09/)
  const approved = run(begin({disclose:true}),'approve')
  assert.match(approved.approved,/Store receipt/)
  assert.match(desk(approved),/mailto:/)
  const updated = run(approved,'evidence',{label:'Statement'})
  assert.doesNotMatch(updated.approved,/Statement/)
  assert.equal(run(updated,'sent').phase,'waiting')
  assert.throws(()=>run(updated,'approve'))
})

test('proposals, denials and counters are distinct from a promise or settlement',()=>{
  const offer = run(begin(),'offer',{amount:'58',note:'Offered store credit.'})
  assert.equal(offer.promised,0)
  assert.match(desk(offer),/Below your minimum/)
  assert.equal(run(offer,'follow').phase,'draft')
  assert.throws(()=>run(offer,'escalate'))
  const denied = run(begin({escalate:true}),'denied',{note:'Merchant declined.'})
  assert.throws(()=>run(denied,'close'))
  assert.match(draft(run(denied,'escalate')),/supervisor/)
  const stopped = run(denied,'stop')
  assert.equal(stopped.phase,'stopped')
  assert.throws(()=>run(stopped,'follow'))
})

test('monetary requests remain open for temporary credit, partial payment, invalid or duplicate evidence',()=>{
  const pledged = run(begin(),'promised',{amount:'100.09',label:'Letter'})
  const provisional = run(pledged,'provisional',{amount:'100.09',label:'Bank notice'})
  assert.equal(summary(provisional).remaining,10009)
  assert.throws(()=>run(provisional,'close'))
  const partial = credit(provisional,'87.9','Statement A')
  assert.equal(summary(partial).remaining,1219)
  assert.equal(stage(partial),'Partially refunded')
  assert.throws(()=>credit(partial,'12.2','Statement B'))
  assert.throws(()=>credit(partial,'1','Statement A'))
  assert.throws(()=>credit(partial,'1','Letter'))
  assert.throws(()=>credit(partial,'1','123'))
  assert.throws(()=>credit(partial,'1',' '))
  assert.equal(partial,credit(partial,'87.90','  statement-a '))
  const posted = credit(partial,'12.19','Statement B')
  assert.equal(summary(posted).remaining,0)
  assert.throws(()=>run(posted,'close'))
  const final = run(posted,'provisional',{amount:'0',label:'Reversal'})
  assert.equal(run(final,'close').phase,'closed')
})

test('a posted refund does not by itself confirm cancellation or resolve a bank dispute',()=>{
  for (const kind of ['cancel','bank']) {
    let c = begin({kind})
    if (kind==='bank') c=run(c,'filed',{label:'Filing receipt'})
    c = credit(c,'100.09','Posted receipt')
    assert.throws(()=>run(c,'close'))
    c = run(c,'confirm',{label:'Written confirmation'})
    if (kind==='cancel') {
      assert.throws(()=>run(c,'close'))
      c = run(c,'cycle',{label:'Next bill'})
    }
    assert.equal(run(c,'close').phase,'closed')
  }
  const c = begin({kind:'cancel',amount:'',minimum:''})
  assert.throws(()=>run(c,'close'))
  assert.throws(()=>credit(c,'2','Credit'))
  const confirmed = run(c,'confirm',{label:'Support email'})
  assert.equal(canClose(confirmed),false)
  assert.equal(canClose(run(confirmed,'cycle',{label:'Statement'})),true)
})

test('plain language suggestions keep ordinary billing and missing orders separate from urgent card loss',()=>{
  const examples = [
    ['Charged twice for a book','duplicate'], ['I need a warranty repair','warranty'],
    ['My card was stolen','urgent'],['My card is missing','urgent'],['I lost my wallet','urgent'],
    ['An unauthorized payment','urgent'], ['My order never arrived','delivery'],
    ['I want to cancel my subscription','cancel'],['Broken mug delivered','damage'],
    ['Incorrect invoice','billing'], ['I need a price adjustment','price'],
    ['I dispute this amount','bank'],['Please refund my purchase','refund']
  ]
  for (const [s,k] of examples) assert.equal(suggest(s),k)
  assert.equal(urgent('I paid with my card and the store charged twice'),false)
  assert.throws(()=>begin({story:'My card was stolen'}))
})
test('likely secrets and long numbers are rejected, markup in local text is displayed literally',()=>{
  for (const s of ['111 111 111 111', '111-11-1111', 'CVV 123', 'OTP', 'pin 1111','passcode', 'card number', '１２３４５６', '１２３\u200b４５６', 'a@b.invalid', 'verification code']) {
    assert.throws(()=>safeText(s))
    assert.throws(()=>run(begin(),'note',{note:s}))
  }
  const hostile = begin({merchant:'<img src=x>'})
  assert.doesNotMatch(desk(hostile),/<img src=x>/)
  assert.match(home([['case',hostile]]),/&lt;img src=x&gt;/)
})

test('journal replay preserves exact amounts, credit evidence, privacy choices, and reminders',()=>{
  const journal = [
    {data,demo:false,time:1},
    {data:{type:'approve'},time:2},
    {data:{type:'sent'},time:3},
    {data:{type:'remind',date:'2026-12-23'},time:4},
    {data:{type:'posted',checked:true,amount:'59.99',label:'First receipt'},time:5}
  ]
  const state = restore(journal)
  assert.equal(summary(state).remaining,4010)
  assert.equal(state.activity.length,5)
  assert.equal(state.reminder,'2026-12-23')
  assert.throws(()=>run(state,'remind',{date:'2026-02-30'}))
  const id = crypto.randomUUID()
  const browser = {
    value:null,
    setItem(k,v){assert.equal(k,storageKey); this.value=v},
    getItem(k){assert.equal(k,storageKey);return this.value},
    removeItem(k){assert.equal(k,storageKey);this.value=null}
  }
  const saved = save(browser,null,new Map([[id,{journal,state}]]))
  assert.deepEqual(unpack(browser.value).get(id).state,state)
  assert.throws(()=>save(browser,null,new Map()),/stale/)
  assert.equal(browser.value,saved)
  assert.throws(()=>save({...browser,setItem(){throw Error('Quota')}},saved,unpack(saved)),/Quota/)
  assert.equal(browser.value,saved)
  assert.equal(save(browser,saved,new Map()),null)
  assert.equal(browser.value,null)
  assert.equal(unpack(null).size,0)
  assert.throws(()=>unpack('{'))
  assert.throws(()=>restore([...journal,{data:{type:'close'},time:6}]))
})

test('invalid, animated or oversized images fail before rendering',async()=>{
  await assert.rejects(inspect({size:3000001}),/Too large/)
  assert.throws(()=>imageSize('image/jpeg',new Uint8Array(16).buffer))
  assert.throws(()=>imageSize('image/svg+xml',new ArrayBuffer(64)))
  const png = new DataView(new ArrayBuffer(64))
  ;[0x89504e47,0x0d0a1a0a,13,0x49484452,900,512].forEach((v,i)=>png.setUint32(i*4,v))
  assert.deepEqual(imageSize('image/png',png.buffer),{w:900,h:512})
  png.setUint32(16,9000)
  assert.throws(()=>imageSize('image/png',png.buffer))
  png.setUint32(16,900)
  png.setUint32(37,0x6163544c)
  assert.throws(()=>imageSize('image/png',png.buffer))
})

test('a balance change invalidates an unsent approval and corrections leave their own record',()=>{
  const approved = run(begin(),'approve')
  assert.throws(()=>apply(approved,{type:'posted',amount:'21',label:'Statement'}))
  const partial = credit(approved,'20','Statement')
  assert.equal(partial.phase,'draft')
  assert.equal(partial.approved,undefined)
  assert.doesNotMatch(desk(partial),/mailto:/)
  assert.match(draft(partial),/requesting \$80\.09/)
  const fixed = run(partial,'undoCredit')
  assert.equal(summary(fixed).received,0)
  assert.match(fixed.activity.at(-1).text,/removed a mistaken entry/)
  assert.equal(fixed.activity.length,partial.activity.length+1)
  const corrected = credit(fixed,'25.99','Statement')
  assert.equal(summary(corrected).remaining,7410)
  assert.throws(()=>run(fixed,'undoCredit'))
})

test('ordinary charges and prices are separated from unverifiable payment details',()=>{
  assert.equal(suggest('My card was charged for a missing order'),'delivery')
  assert.equal(urgent('This is a duplicate, not fraud.'),false)
  assert.equal(urgent('A charge I did not make.'),true)
  assert.equal(urgent('I don’t recognize this merchant.'),true)
  assert.equal(urgent('Someone used my bank card.'),true)
  assert.equal(urgent('My card was used without permission.'),true)
  for (const s of ['I paid $128 twice.', 'It cost $125.09', 'It was 123 dollars.']) assert.equal(safeText(s),s)
  for (const s of ['code 123', '1234', '000', '111\n222']) assert.throws(()=>safeText(s))
})

test('a revised letter cannot silently inherit a previous handoff approval on reload',()=>{
  const stale = restore([
    {data,demo:false,time:1},
    {data:{type:'approve',snapshot:'Different approved letter.'},time:2}
  ])
  assert.doesNotMatch(desk(stale),/mailto:|Copy letter/)
  assert.match(stage(stale),/Review updated draft/)
  const fresh = run(stale,'approve',{snapshot:draft(stale)})
  assert.equal(fresh.approved,draft(stale))
  assert.match(desk(fresh),/mailto:/)
})
