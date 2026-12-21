import {minute, schedule, durations} from './planner.mjs'
import {arriveBy} from './windows.mjs'

export const estimateSources = {
  original: 'Your confirmed estimate',
  manual: 'Your own estimate',
  route: 'Route estimate you entered',
  transit: 'Transit estimate you entered',
  morning: 'Simulation · Morning forecast',
  updated: 'Simulation · Updated forecast'
}
const freshness = 15 * minute
const validTime = n => Number.isSafeInteger(n) && n>=0 && n<=8640000000000000
const validMinutes = n => Number.isInteger(n) && n>=0 && n<=1440

export function travelInfo(plan, now) {
  const info=plan.travelInfo
  const current=plan.duration.travel
  const origin=Object.hasOwn(estimateSources,info?.source) ? info.source : 'original'
  const at=validTime(info?.at) ? info.at : null
  const failed=validTime(info?.failed) ? info.failed : null
  const aged=at!==null && now-at>=freshness
  const stale=at===null || at>now || aged || !!info?.rescheduled
  return {
    baseline:validMinutes(info?.baseline) ? info.baseline : current,
    current, source:origin, at, failed, aged, stale, rescheduled:!!info?.rescheduled
  }
}

// Preserve the source of an unchanged estimate. A new appointment time or
// destination needs a new travel check even when the minutes are unchanged.
export function reviewEstimate(next,previous,now) {
  if (!previous?.id || next.duration.travel!==previous.duration.travel)
    return {source:'original',at:now,baseline:next.duration.travel}
  const changed=next.place!==previous.place || schedule(next).depart!==schedule(previous).depart
  return {...previous.travelInfo,rescheduled:!!previous.travelInfo?.rescheduled || changed}
}

export function unavailable(plan,now) {
  return {...plan,travelInfo:{...plan.travelInfo,failed:now}}
}

export function demoForecast(plan,source) {
  const {start,arrival}=schedule(plan)
  if (!plan.source?.startsWith('Fictional example ·') || !['morning','updated'].includes(source))
    throw Error('Use the fictional interview for the travel simulation.')
  const peak=source==='morning' ? 40 : 55
  const from=start-150*minute
  const to=start+90*minute
  // The stop is separate from drive time and shifts departure into an earlier window.
  const latest=arrival-(plan.duration.coffee ?? 0)*minute
  const result=arriveBy(latest,[
    {from:from-1440*minute,to:from,minutes:30},
    {from,to,minutes:peak},
    {from:to,to:to+1440*minute,minutes:30}
  ])
  if (!result || result.spare!==0 || result.minutes!==peak || result.depart!==latest-peak*minute)
    throw Error('This departure falls outside the sample peak. Enter a travel estimate instead.')
  return {...result,from,to}
}

export function compareTravel(plan,source,minutes,now) {
  if (plan.noTravel) throw Error('This commitment has no trip to update.')
  const trial=['morning','updated'].includes(source)
  if (!trial && !['manual','route','transit'].includes(source)) throw Error('Choose a source for your estimate.')
  const simulation=trial ? demoForecast(plan,source) : null
  const travel=simulation?.minutes ?? minutes
  if (!validMinutes(travel)) throw Error('Enter a whole number of travel minutes from 0 to 1440.')
  const before=schedule(plan)
  if (!validTime(now) || now>=before.start) throw Error('Reschedule this appointment before updating travel.')
  const proposed={...plan,duration:{...plan.duration,travel}}
  const after=schedule(proposed)
  return {id:plan.id, revision:plan.revision, at:now, source, travel, simulation, before, after,
    difference:travel-plan.duration.travel}
}

export function confirmTravel(plan,proposal,now) {
  if (!proposal || !validTime(proposal.at) || proposal.at>now || now-proposal.at>=freshness)
    throw Error('This comparison expired. Compare again before confirming.')
  if (plan.id!==proposal.id || plan.revision!==proposal.revision ||
      schedule(plan).depart!==proposal.before.depart || plan.travelInfo?.failed>proposal.at)
    throw Error('The plan changed. Compare the departure times again.')
  const fresh=compareTravel(plan,proposal.source,proposal.travel,now)
  if (fresh.after.depart!==proposal.after.depart || fresh.after.wake!==proposal.after.wake)
    throw Error('The proposed times changed. Compare again.')
  const revised={...plan,travelInfo:{
    source:fresh.source,at:proposal.at,baseline:travelInfo(plan,now).baseline
  }}
  if (fresh.difference!==0) {
    revised.duration={...plan.duration,travel:fresh.travel,name:''}
    revised.revision=plan.revision+1
    delete revised.acknowledgedRevision
  }
  return revised
}

export function prepOutlook(plan,essential,optional,now) {
  if (!validMinutes(essential) || !validMinutes(optional))
    throw Error('Use whole minutes from 0 to 1440 for each group.')
  const t=schedule(plan)
  const from=Math.max(t.wake,Math.ceil(now/minute)*minute)
  const available=(t.depart-from)/minute
  const leaveAll=Math.max(t.depart,from+(essential+optional)*minute)
  const leaveCore=Math.max(t.depart,from+essential*minute)
  const deskAll=leaveAll+(t.desk-t.depart)
  const deskCore=leaveCore+(t.desk-t.depart)
  return {
    rehearsal:now<t.wake,from,available,essential,optional,leaveAll,leaveCore,deskAll,deskCore,
    defer:Math.min(optional,Math.max(0,essential+optional-available)),
    shortage:Math.max(0,essential-available),
    marginAll:(t.deadline-deskAll)/minute, marginCore:(t.deadline-deskCore)/minute
  }
}

export function missingDetails(plan) {
  const questions=[
    ['check','Check-in time','How early should I check in?'],
    ['entrance','Entrance','Which entrance should I use?'],
    ['room','Room or floor','Where should I go once inside?'],
    ['instructions','Check-in instructions','Who should I check in with?'],
    ['contact','Local contact','Who can I reach if I need help on arrival?'],
    ['documents','What to bring','Which documents or items should I bring, and how many?'],
    ['preparation','Preparation','Is there anything to prepare ahead of time?']
  ]
  if (plan.duration.park>0) questions.splice(1,0,['parking','Parking','Where should I park?'])
  return questions.filter(([k])=>plan[k]===undefined || plan[k]===null || String(plan[k]).trim()==='')
}

export function questionDraft(plan) {
  const gaps=missingDetails(plan)
  return gaps.length ? [
    'Hello, I’m preparing for '+plan.title+' on '+plan.date+'. Could you help me confirm a few details?',
    '',...gaps.map(([, ,text])=>'• '+text),'','Thank you!'
  ].join('\n') : ''
}

// A saved routine and the selected numeric fields must agree before preview.
export function applyRoutine(controls,profile) {
  for (const k of Object.keys(durations)) controls.namedItem(k).value=String(profile[k])
  controls.profile.value=profile.name
  controls.confirmed.checked=false
}
