import test from 'node:test'
import assert from 'node:assert/strict'
import {arriveBy} from '../public/windows.mjs'
const m=60000
const range=(a,b,minutes)=>({from:a*m,to:b*m,minutes})
test('A 30-minute evening drive is not the morning forecast. Updated windows shift departure',()=>{
  const trip=peak=>[range(0,400,30),range(400,600,peak),range(600,1440,30)]
  assert.equal(arriveBy(1250*m,trip(40)).depart,1220*m)
  assert.equal(arriveBy(530*m,trip(40)).depart,490*m)
  assert.equal(arriveBy(530*m,trip(55)).depart,475*m)
})
test('A later rush window can be too slow even if entered just at the boundary',()=>{
  assert.deepEqual(arriveBy(440*m,[range(100,400,30),range(400,600,55)]),
    {depart:399*m,minutes:30,arrive:429*m,spare:11})
  assert.equal(arriveBy(440*m,[range(400,600,55)]),null)
})
test('No extrapolation from overlapped, empty, unordered or invalid time series',()=>{
 for (const input of [[],[range(1,5,0)],[range(1,10,1),range(9,20,3)],[range(4,6,1),range(1,3,2)],[{from:1,to:m,minutes:30}],[range(1,2,NaN)]])
   assert.throws(()=>arriveBy(500*m,input))
})
