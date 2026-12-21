import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

function shell({missingReader=false,missingShell=false}={}) {
  const paths=['/index.html','/app.mjs','/reader-worker.js','/reader-core.js','/reader-core.wasm','/eng.traineddata']
  const handlers={}, files=new Map()
  const cache={
    async addAll(list) {
      if ((missingReader && list.includes('/eng.traineddata')) || (missingShell && list.includes('/index.html'))) throw Error('Cache unavailable')
      for (const path of list) files.set(path,new Response('cached'))
    },
    match:async path=>files.get(path),
    put:async(path,item)=>files.set(path,item)
  }
  const origin='http://127.0.0.1:4183'
  runInNewContext(readFileSync(new URL('../worker.js',import.meta.url),'utf8'),{
    build:{version:'synthetic',paths},URL,caches:{open:async()=>cache},
    self:{location:{origin},addEventListener:(kind,action)=>{handlers[kind]=action}},
    fetch:async()=>new Response('network')
  })
  const install=()=>new Promise(resolve=>handlers.install({waitUntil:resolve}))
  const request=(path,method='GET')=>{
    let answer
    handlers.fetch({request:new Request(new URL(path,origin),{method}),respondWith:value=>{answer=value}})
    return answer
  }
  return {install,request,files}
}
test('a missing language file preserves the planner and retry can restore the reader',async()=>{
  const {install,request,files}=shell({missingReader:true})
  await install()
  assert.equal(await (await request('/')).text(),'cached')
  assert.equal(await (await request('/app.mjs')).text(),'cached')
  assert.equal(files.has('/eng.traineddata'),false)
  assert.equal(await (await request('/eng.traineddata')).text(),'network')
  assert.equal(files.has('/eng.traineddata'),true)
})
test('no active replacement if the planner itself does not cache',async()=>{
  const {install,files}=shell({missingShell:true})
  await assert.rejects(install())
  assert.equal(files.size,0)
})
test('the offline shell serves only listed same-origin GET assets',async()=>{
  const {install,request}=shell()
  await install()
  assert.equal(await (await request('/reader-core.wasm')).text(),'cached')
  assert.equal(request('/private.png'),undefined)
  assert.equal(request('/app.mjs','POST'),undefined)
  assert.equal(request('https://example.invalid/app.mjs'),undefined)
})
