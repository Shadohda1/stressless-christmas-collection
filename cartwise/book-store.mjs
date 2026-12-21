import {selectBooks} from './public/books.mjs'

const topics = new Map([
  ['birds','bird watching'],['garden','indoor gardening'],['bikes','mountain biking'],
  ['space','astronomy for beginners'],['ocean','marine life'],['cars','electric cars']
])
const limit = 750000

// Only fixed public subjects leave this machine. Never forward request data,
// cookies, saved recipients or spending limits to the store.
export async function searchStore(subject, transport=fetch) {
  if (!topics.has(subject)) throw Error('Unknown subject')
  const params = new URLSearchParams({term:topics.get(subject),country:'us',media:'ebook',entity:'ebook',limit:'16',explicit:'No'})
  const res=await transport('https://itunes.apple.com/search?'+params,{
    signal:AbortSignal.timeout(6500),redirect:'error',credentials:'omit',
    headers:{Accept:'application/json'}
  })
  if (!res.ok || !res.body || Number(res.headers.get('Content-Length'))>limit)
    throw Error('Search unavailable')
  const chunks=[]
  let size=0
  for await(const chunk of res.body) {
    size+=chunk.length
    if(size>limit) throw Error('Response too large')
    chunks.push(chunk)
  }
  const data=JSON.parse(Buffer.concat(chunks).toString('utf8'))
  const books=selectBooks(data,9999999,40)
  if(data.results.length && !books.length) throw Error('No usable prices')
  return {books,checkedAt:Date.now()}
}

export function authorized(req) {
  return req.method==='POST' &&
    req.headers.origin==='http://'+req.headers.host &&
    req.headers['x-cartwise-lookup']==='books' &&
    (!req.headers['sec-fetch-site'] || req.headers['sec-fetch-site']==='same-origin') &&
    !req.headers['transfer-encoding'] && Number(req.headers['content-length']||0)===0
}

let nextSearch=0
export async function booksRoute(req,res) {
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Type','application/json; charset=utf-8')
  if (!authorized(req)) return res.writeHead(403).end('{}')
  const subject=req.url.slice('/api/books/'.length)
  if (!topics.has(subject)) return res.writeHead(400).end('{}')
  if(Date.now()<nextSearch) return res.writeHead(429).end('{}')
  nextSearch=Date.now()+4000
  try {
    const offers=await searchStore(subject)
    if(!res.destroyed) res.writeHead(200).end(JSON.stringify(offers))
  } catch {
    if(!res.destroyed) res.writeHead(503).end('{}')
  }
}
