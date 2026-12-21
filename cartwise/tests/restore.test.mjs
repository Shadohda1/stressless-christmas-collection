import test from 'node:test'
import assert from 'node:assert/strict'
import {validate,initial,deviceStale} from '../public/logic.mjs'
test('a device cannot inherit malformed recipient fields on startup',()=>{
  const s=initial()
  s.device={id:'pinwheel',price:37896}
  assert.ok(validate(s))
  for(const likes of [1,{},null,'words']){
    s.phone.likes=likes
    assert.equal(validate(s),false)
    assert.doesNotThrow(()=>deviceStale(s))
  }
  delete s.phone.likes
  s.phone.maxPieces={}
  assert.equal(validate(s),false)
})
