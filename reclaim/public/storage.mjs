import { restore } from './cases.mjs'

export const storageKey = 'reclaim.casebook.v1'
export function unpack(raw) {
  if (raw===null) return new Map()
  const data = JSON.parse(raw)
  const result = new Map()
  if (!Array.isArray(data)) throw Error('Invalid casebook')
  for (const item of data) {
    const {id,journal} = item
    if (!/^[0-9a-f-]{36}$/.test(id) || result.has(id)) throw Error('Invalid case ID')
    result.set(id,{journal, state:restore(journal)})
  }
  return result
}
export function save(storage, original, items) {
  const next = items.size ? JSON.stringify(Array.from(items, ([id, item])=>({id, journal:item.journal}))) : null
  if (storage.getItem(storageKey)!==original) throw Error('stale')
  if (next===null) storage.removeItem(storageKey)
  else storage.setItem(storageKey,next)
  if (storage.getItem(storageKey)!==next) throw Error('stale')
  return next
}
