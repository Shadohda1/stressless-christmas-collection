// Reconcile whole records against the last successful write. Never transplant
// one version's checklist into a different version of the same appointment.
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const idFor=(key,row)=>key==='plans'?row.id:row.name.toLowerCase()

// Copies that never reached storage survive unrelated updates. If a record
// existed in storage, deleting it removes its associated recovery copy too.
export function retainRecovery(records,remote) {
  return records.filter(c=>c.localOnly || contains(remote,c.key,c.id))
}

function contains(state,key,id) {
  return state[key].some(row=>idFor(key,row)===id)
}

// A brand-new plan can be open for editing before its first successful save.
// Its absence in another tab is not a deletion. A full erase is handled first.
export function keepEditing(base,remote,id) {
  return Boolean(id && (!contains(base,'plans',id) || contains(remote,'plans',id)))
}

export function formCopy(base,key,id,fields) {
  return {key,id,localOnly:!contains(base,key,id),record:{unsavedForm:fields}}
}

export function reconcile(base,local,remote,freeze=false) {
  const changes=[]
  let collision=false
  let removed=false
  const work={plans:[],profiles:[]}
  for (const key of ['plans','profiles']) {
    const index=rows=>new Map(rows.map(row=>[idFor(key,row),row]))
    const original=index(base[key]), mine=index(local[key]), saved=index(remote[key])
    for (const id of new Set([...mine.keys(),...saved.keys(),...original.keys()])) {
      const before=original.get(id), here=mine.get(id), there=saved.get(id)
      let use=there
      if (!same(before,here) && !same(here,there)) {
        if (before!==undefined && there===undefined) removed=true
        else {
          changes.push({key,id,record:here??null,localOnly:there===undefined})
          if (!same(before,there)) collision=true
          use=here
        }
      }
      if (use) work[key].push(use)
    }
  }
  // A freeze prevents retries for the entire tab. Include every remaining
  // difference, even those on records that did not themselves collide.
  if (collision || freeze) return {work:remote,conflicts:changes,removed,pending:false}
  return {work,conflicts:[],removed,pending:changes.length>0}
}
