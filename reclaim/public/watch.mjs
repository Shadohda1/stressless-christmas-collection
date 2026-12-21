// Calendar days are local to the user. A date passing is a prompt to check,
// never sufficient evidence of a breach or a refund.
function day(s) {
  if (typeof s!=='string' || !/^\d{4}-\d\d-\d\d$/.test(s) ||
      !Number.isFinite(Date.parse(s)) || new Date(s).toISOString().slice(0,10)!==s)
    throw Error('Invalid verification date')
  return s
}
function cents(n) {
  if (!Number.isSafeInteger(n) || n<0) throw Error('Invalid amount')
  return n
}
export function watch(c,today) {
  day(today)
  const posted=c.posted.reduce((total,item)=>cents(total+cents(item.cents)),0)
  const remaining=cents(cents(c.requested)-posted)
  const provisional=cents(c.provisional)>0
  const promised=cents(c.promised)>0 || !!c.promiseLabel
  const cycle=c.kind==='cancel' && !c.verifiedCycle
  const outcome=(!c.requested || ['cancel','warranty','bank'].includes(c.kind)) && !c.confirmed
  const pending=!!remaining || provisional || cycle || outcome
  const unpaidPromise=c.promised>posted
  const checkCycle=cycle && c.confirmed
  const dates=[checkCycle && c.cycleDue, (unpaidPromise || outcome) && c.due].filter(Boolean)
  const late=dates.some(date=>day(date)<today) && pending && !c.closed
  const result=(state,reason,needsCheck=false)=>({state,late,remaining,needsCheck,reason})
  if (c.closed && c.phase==='stopped') return result('Stopped','Stopped without verification.')
  if (c.closed && c.legacyClosure) return result('Earlier closure','Additional outcome checks were not recorded.')
  if (c.closed && c.phase==='closed' && !pending) return result('Resolution verified','Closed against your recorded evidence.')
  if (c.reopened && pending) return result('Case reopened','Check the revised request and the latest evidence before sharing.',true)
  if (c.failed) return result('Resolution failed','You recorded a failed outcome. Review the evidence and prepare a follow-up.',true)
  if (!pending) return result('Verification pending','Your entries match. Review the evidence before closing.',true)
  if (late) return result('Verification pending','The check date has passed. Verify your records before reporting a failure.',true)
  if (provisional) return result('Verification pending','Temporary credit is separate from permanent funds.',true)
  if (cycle && c.confirmed) return result('Verification pending','Check the next billing cycle for further charges.',true)
  if (posted) return result('Verification pending',remaining?'Check for the remaining balance.':'Verify the noncash outcome too.',true)
  if (promised) return result('Resolution promised',c.due?'Check for delivery or permanent credit by the agreed date.':'Check for delivery or permanent credit using your own records.',true)
  if (c.phase==='offer' || c.phase==='denied') return result('Response received','Compare the reply with your terms.')
  if (c.phase==='waiting' || c.filed) return result('Request submitted','You recorded a submission. Keep the response and follow-up date.')
  return result('Request prepared','Review the request before any handoff.')
}
