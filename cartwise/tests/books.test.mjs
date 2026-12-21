import test from 'node:test'
import assert from 'node:assert/strict'
import {authorized,searchStore} from '../book-store.mjs'
import {selectBooks} from '../public/books.mjs'

const sample={kind:'ebook',trackId:123,trackName:'Air & Sky',artistName:'A Reader',price:1.99,currency:'USD'}
const make=changes=>({...sample,...changes})
const select=(results,cents=205)=>selectBooks({results},cents)

test('accepts the US ebook schema without a music rating, using canonical links only',()=>{
  assert.deepEqual(select([make({trackViewUrl:'https://example.invalid/'})]),[
    {id:123,title:'Air & Sky',author:'A Reader',cents:199,url:'https://books.apple.com/us/book/id123'}])
  assert.deepEqual(select([sample],198),[])
  assert.equal(select([sample],199)[0].cents,199)
  assert.equal(select([make({price:0})],0)[0].cents,0)
})
test('rejects invalid amounts, foreign currencies, other media and explicit labels',()=>{
  for(const price of [null,'0',-1.99,1.999,NaN,Infinity,undefined]) assert.deepEqual(select([make({price})]),[])
  for(const fields of [{currency:'GBP'},{kind:'song'},{trackExplicitness:'explicit'},{trackId:'20'},{trackId:0},
    {trackName:'<svg>'},{trackName:'x'.repeat(201)},{artistName:'  '},{artistName:'A\u202eB'}])
    assert.deepEqual(select([make(fields)]),[])
})
test('mixed offers preserve source order without duplicates or contradictory prices',()=>{
  const more=Array.from({length:10},(_,i)=>make({trackId:i+1}))
  assert.deepEqual(select([sample,sample,...more]).map(r=>r.id),[123,1,2,3,4])
  assert.deepEqual(select([sample,make({price:9.99}),sample]),[])
  assert.deepEqual(select([null,[],{},0]),[])
  assert.throws(()=>select(Array(41).fill(sample)))
  assert.throws(()=>select([sample],1.01))
  assert.throws(()=>selectBooks(null,199))
})
test('the book endpoint requires a local, bodyless POST with deliberate intent',()=>{
  const headers={host:'localhost:4181',origin:'http://localhost:4181','x-cartwise-lookup':'books'}
  const allowed=(patch={},method='POST')=>authorized({method,headers:{...headers,...patch}})
  assert.ok(allowed())
  assert.equal(allowed({},'GET'),false)
  for(const patch of [{origin:'https://example.invalid'},{origin:undefined},{'x-cartwise-lookup':undefined},
    {'sec-fetch-site':'cross-site'},{'content-length':'10'},{'transfer-encoding':'chunked'}]) assert.equal(allowed(patch),false)
})
test('fixed catalog request shares no plan or contact data and strips upstream fields',async()=>{
  const value=await searchStore('birds',async(url,opts)=>{
    const u=new URL(url)
    assert.equal(u.origin+u.pathname,'https://itunes.apple.com/search')
    assert.deepEqual([...u.searchParams.keys()],['term','country','media','entity','limit','explicit'])
    assert.equal(u.searchParams.get('explicit'),'No')
    assert.equal(u.searchParams.get('term'),'bird watching')
    assert.equal(opts.credentials,'omit')
    assert.equal(opts.redirect,'error')
    return Response.json({results:[make({description:'hidden'})]})
  })
  assert.deepEqual(value.books,select([sample]))
  assert.ok(Number.isSafeInteger(value.checkedAt))
  let called=false
  await assert.rejects(searchStore('anything else',()=>{called=true}))
  assert.equal(called,false)
})
test('unavailable, empty, slow, invalid and oversized responses cannot become invented offers',async()=>{
  for(const failure of [
    ()=>Response.json({}, {status:503}),()=>new Response('not json'),()=>Response.json({results:[{}]}),
    ()=>new Response('x'.repeat(750001)),()=>{throw new DOMException('timeout','TimeoutError')}
  ]) await assert.rejects(searchStore('ocean',failure))
  assert.deepEqual((await searchStore('ocean',()=>Response.json({results:[]}))).books,[])
})
