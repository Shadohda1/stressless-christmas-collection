import test from 'node:test'
import assert from 'node:assert/strict'
import {reconcile,retainRecovery,formCopy,keepEditing} from '../public/reconcile.mjs'

const base={plans:[{id:'one',done:[]}],profiles:[]}
const checked={plans:[{id:'one',done:['bring0']}],profiles:[]}
const custom={name:'Commute'}
const remote={plans:base.plans,profiles:[custom]}

test('a failed checkbox save can be retried after another tab adds a routine',()=>{
  const r=reconcile(base,checked,remote)
  assert.deepEqual(r.work,{plans:checked.plans,profiles:[custom]})
  assert.ok(r.pending)
  assert.deepEqual(r.conflicts,[])
})
test('a temporary new plan survives unrelated profile changes and repeated retries',()=>{
  const local={plans:[{id:'new'},...base.plans],profiles:[]}
  const r=reconcile(base,local,remote)
  assert.deepEqual(reconcile(remote,r.work,remote),r)
  assert.deepEqual(r.work.plans,local.plans)
})
test('concurrent changes to the same record are kept separate for recovery',()=>{
  const other={plans:[{id:'one',done:['bring1']}],profiles:[]}
  const r=reconcile(base,checked,other)
  assert.deepEqual(r.work,other)
  assert.deepEqual(r.conflicts[0].record,checked.plans[0])
  assert.equal(r.pending,false)
})
test('an external deletion overrides temporary edits without retaining an old reminder',()=>{
  const r=reconcile(base,checked,{plans:[],profiles:[]})
  assert.equal(r.removed,true)
  assert.deepEqual(r.work.plans,[])
  assert.deepEqual(r.conflicts,[])
  assert.equal(r.pending,false)
})
test('a pending removal remains pending after the other tab edits a routine',()=>{
  const r=reconcile(base,{plans:[],profiles:[]},remote)
  assert.deepEqual(r.work,{plans:[],profiles:[custom]})
  assert.ok(r.pending)
})

test('one collision freezes all updates, including a separate unsaved plan and routine',()=>{
  const a={id:'alpha',done:[]}, b={id:'bravo',done:[]}
  const changed=p=>({...p,done:['bring0']})
  const remote={plans:[{...a,done:['bring1']},b],profiles:[]}
  const merged=reconcile({plans:[a,b],profiles:[]},
    {plans:[changed(a),changed(b),{id:'third'}],profiles:[custom]},remote)
  assert.deepEqual(merged.work,remote)
  assert.deepEqual(merged.conflicts.map(x=>x.id),['alpha','bravo','third','commute'])
  assert.equal(merged.pending,false)
  const kept=retainRecovery(merged.conflicts,{plans:[b],profiles:[]})
  assert.deepEqual(kept.map(x=>x.id),['bravo','third','commute'])
  assert.equal(kept[0].record.done[0],'bring0')
})
test('a frozen edit exposes all pending differences for manual recovery and keeps saved times',()=>{
  const changed={plans:[{...base.plans[0],time:'08:15'}],profiles:[]}
  const remote={plans:base.plans,profiles:[custom]}
  const merged=reconcile(base,changed,remote,true)
  assert.deepEqual(merged.work,remote)
  assert.equal(merged.conflicts[0].record.time,'08:15')
  assert.equal(merged.pending,false)
})

test('a reopened never-saved plan remains readable through an unrelated deletion',()=>{
  const empty={plans:[],profiles:[]}
  assert.ok(keepEditing(base,empty,'two'))
  assert.ok(keepEditing(empty,remote,'two'))
  assert.ok(keepEditing(base,remote,'one'))
  assert.equal(keepEditing(base,empty,'one'),false)
  assert.equal(keepEditing(base,remote,null),false)
})
test('unsaved form copies expire with their parent, while new routines have no parent',()=>{
  const rec=formCopy(remote,'profiles','commute',{travel:'60'})
  const other=formCopy(remote,'profiles',null,{travel:'90'})
  const msg=formCopy(remote,'plans','one',{message:'Draft'})
  assert.deepEqual(retainRecovery([rec,other,msg],base),[other,msg])
  assert.deepEqual(retainRecovery([rec,other,msg],{plans:[],profiles:[custom]}),[rec,other])
  assert.equal(rec.record.unsavedForm.travel,'60')
})
