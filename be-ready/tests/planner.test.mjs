import test from 'node:test'
import assert from 'node:assert/strict'
import {localParts} from '../public/clock.mjs'
import {profiles,example,extract,schedule,minute,recovery,conflicts,packingList,mapsURL,exportCalendar,maxSource} from '../public/planner.mjs'

function interview(changes={}) {
  return {...extract(example(Date.parse('2026-12-20T18:30:00Z'))),duration:{...profiles[0]},id:'test-id',revision:0,...changes}
}
const ics = start=>[
  'BEGIN:VCALENDAR','VERSION:2.0','BEGIN:VEVENT',
  'SUMMARY:Visit\\, Dr. Smith','DTSTART'+start,'LOCATION:Hospital\\, Main Entrance',
  'DESCRIPTION:Room: Level 8\\nParking: Garage B\\nBring: ID\\,',
  '  insurance card\\nPlease arrive 10 minutes early.',
  'ORGANIZER:mailto:host@example.org','BEGIN:VALARM','DESCRIPTION:Ignore','END:VALARM','END:VEVENT','END:VCALENDAR'
].join('\r\n')

test('sample is future dated in Denver and yields all editable facts',()=>{
  const p = interview()
  assert.equal(p.date,'2026-12-27')
  assert.equal(p.time,'09:30')
  assert.equal(p.zone,'America/Denver')
  assert.equal(p.check,15)
  assert.match(p.contact,/Maya/)
  assert.match(p.parking,/13th/)
  assert.match(p.room,/4th floor/)
  assert.match(p.entrance,/lobby/)
  assert.equal(packingList(p).length,5)
  assert.match(example(),/Fictional example/)
  assert.match(p.instructions,/badge/)
  assert.match(p.notes,/offline/)
  assert.equal(extract(example(Date.parse('2026-12-31T04:00:00Z'))).date,'2027-01-06')
})

test('reads labeled date and time and avoids guessing ambiguous or omitted facts',()=>{
  const p = extract('Subject: Counseling\nWhen: March 3rd, 2027 at 12:20 PM ET\nAddress: 12 Main Street\nBring ID.')
  assert.equal(p.title,'Counseling')
  assert.equal(p.date,'2027-03-03')
  assert.equal(p.time,'12:20')
  assert.equal(p.zone,'America/New_York')
  assert.equal(p.documents,'ID')
  const unsure = extract('Meet on 04/08/2027 at 7')
  assert.equal(unsure.date,'')
  assert.equal(unsure.time,'')
  assert.equal(unsure.zone,'')
  assert.equal(unsure.check,'')
  assert.equal(extract('Time: 12 AM').time,'00:00')
  assert.throws(()=>extract('1'.repeat(maxSource+1)))
})

test('calendar parsing handles folded lines, UTC, floating times and event metadata',()=>{
  const p = extract(ics(';TZID=Europe/Paris:20270408T130000'))
  assert.deepEqual([p.title,p.date,p.time,p.zone,p.check],['Visit, Dr. Smith','2027-04-08','13:00','Europe/Paris',10])
  assert.equal(p.documents,'ID, insurance card')
  assert.equal(p.contact,'host@example.org')
  assert.equal(p.place,'Hospital, Main Entrance')
  assert.equal(p.parking,'Garage B')
  assert.equal(p.room,'Level 8')
  assert.equal(extract(ics(':20270408T130000Z')).zone,'UTC')
  assert.equal(extract(ics(':20270408T130000')).zone,'')
})

test('rejects recurring, multiple, cancelled, all-day and incomplete calendar events',()=>{
  const event = ics(':20270408T130000Z')
  for (const text of [event+'\r\n'+event,event.replace('SUMMARY','RRULE:FREQ=WEEKLY\nSUMMARY'),
    event.replace('SUMMARY','STATUS:CANCELLED\nSUMMARY'),event.replace('END:VEVENT',''),ics(';VALUE=DATE:20270408')]) {
    assert.throws(()=>extract(text))
  }
})

test('calculates the full plan in appointment time with the prior evening',()=>{
  const p=interview(), t=schedule(p)
  const parts = epoch=>localParts(epoch,p.zone)
  assert.deepEqual(parts(t.night),{date:'2026-12-26',time:'20:00'})
  assert.deepEqual(t.steps.map(([epoch])=>parts(epoch).time),
    ['20:00','07:25','08:00','08:15','08:25','08:55','09:05','09:10','09:15','09:30'])
  assert.equal((t.start-t.wake)/minute,125)
})

test('midnight and DST changes use elapsed durations and reject invalid wall times',()=>{
  const early = schedule(interview({time:'01:00'}))
  assert.deepEqual(localParts(early.wake,'America/Denver'),{date:'2026-12-26',time:'22:55'})
  assert.equal(localParts(early.night,'America/Denver').date,'2026-12-25')
  const spring = schedule(interview({date:'2027-03-14',time:'03:30'}))
  assert.equal((spring.start-spring.wake)/minute,125)
  assert.equal(localParts(spring.wake,'America/Denver').time,'00:25')
  assert.throws(()=>schedule(interview({date:'2027-03-14',time:'02:30'})),/Nonexistent/)
  assert.throws(()=>schedule(interview({date:'2027-11-07',time:'01:30'})),/Ambiguous/)
})

test('zero minutes remain valid, invalid inputs fail instead of skewing times',()=>{
  const p=interview({check:''})
  for (const k of Object.keys(p.duration)) if (k!=='name') p.duration[k]=0
  const t=schedule(p)
  assert.equal(t.wake,t.start)
  for (const n of [-1,0.1,NaN,Infinity,1441,'15']) {
    p.duration.travel=n
    assert.throws(()=>schedule(p))
  }
  assert.throws(()=>schedule(interview({zone:''})))
})

test('rescheduling changes all times, excluding own record from cross-zone overlaps',()=>{
  const p=interview()
  const q=interview({id:'new-id',time:'17:30',zone:'UTC'})
  assert.deepEqual(conflicts(p,[p,q]),[q])
  const moved=interview({date:'2026-12-28'})
  assert.deepEqual(conflicts(moved,[p,q]),[])
  const before=schedule(p), after=schedule(moved)
  for (const key of Object.keys(before).filter(k=>k!=='steps')) assert.equal(after[key]-before[key],1440*minute)
})

test('recovery spends home buffer then early margin and never reduces travel',()=>{
  const t=schedule(interview())
  for (const delay of [0,3,10,12,15,16,60]) {
    const r=recovery(t,delay)
    assert.equal(r.safe,15-delay)
    assert.equal(r.bufferUsed,Math.min(10,delay))
    assert.equal(r.earlyUsed,Math.min(5,Math.max(0,delay-10)))
    assert.equal(r.desk-r.depart,t.desk-t.depart)
    assert.equal(r.depart,t.depart+Math.max(0,delay-10)*minute)
  }
  assert.equal(recovery(t,15).desk,t.deadline)
  assert.equal(recovery(t,16).desk,t.deadline+minute)
  assert.equal(recovery(t,6,true).safe,-1)
  assert.equal(recovery(t,-15,true).safe,20)
})

test('calendar export includes future absolute alerts, folds UTF-8 and escapes user text',()=>{
  const p = interview({title:'Café 😍, Paris; '+'A'.repeat(105)+'\r\nATTENDEE:bad',revision:3})
  const t = schedule(p)
  const data = exportCalendar(p,t.ready)
  assert.match(data,/SEQUENCE:3\r\n/)
  assert.match(data,/DTSTART:20261227T163000Z/)
  assert.match(data,/TRIGGER;VALUE=DATE-TIME:20261227T152500Z/)
  assert.equal((data.match(/BEGIN:VALARM/g)||[]).length,5)
  assert.ok(!data.includes('\r\nATTENDEE:'))
  assert.ok(!data.includes(p.contact))
  assert.ok(data.split('\r\n').every(line=>Buffer.byteLength(line)<=75))
  assert.equal(extract(data).title,p.title.replace('\r\n','\n'))
  assert.equal(extract(data).place,p.place)
  assert.ok(!exportCalendar(p,t.start).includes('VALARM'))
})

test('maps encode only the destination and cannot add parameters',()=>{
  const address = '123 Market #20 &mode=xyz?🛣️'
  for (const [provider,host,key] of [['apple','maps.apple.com','daddr'],['google','www.google.com','destination']]) {
    const url = new URL(mapsURL(provider,address))
    assert.equal(url.protocol,'https:')
    assert.equal(url.host,host)
    assert.equal(url.searchParams.get(key),address)
    assert.equal(url.searchParams.has('mode'),false)
  }
})

test('converts explicit same-day check-in times and flags uncertain deadlines for review',()=>{
  const base = 'Interview\nWhen: July 15, 2027 at 10:00 AM PT\n'
  assert.equal(extract(base+'Check in by 9:45 AM.').check,15)
  assert.equal(extract(base+'Check-in: 09:30').check,30)
  const unknown = extract(base+'Check in by 10:45 AM.')
  assert.equal(unknown.check,'')
  assert.match(unknown.checkWarning,/Verify/)
  assert.equal(extract(base+'Room:\nParking: Main lot').room,'')
  assert.throws(()=>recovery(schedule(interview()),-1))
})

test('arrival instructions and prep notes survive invitation and calendar extraction',()=>{
  const p = extract('Room: Unit A\nCheck-in instructions: Ask for the visitor pass.\nSpecial prep notes: Call the coordinator first.')
  assert.equal(p.instructions,'Ask for the visitor pass.')
  assert.equal(p.notes,'Call the coordinator first.')
  assert.equal(packingList(p).at(-1)[1],p.notes)
  const calendar = ics(':20270408T130000Z').replace('Room: Level 8','Report to the main desk.\\nPrep notes: Open the QR code.\\nRoom: Level 8')
  const q=extract(calendar)
  assert.equal(q.instructions,'Report to the main desk')
  assert.equal(q.notes,'Open the QR code.')
})

test('the packing checklist preserves requested quantities and parenthetical descriptions',()=>{
  const plan=extract('Bring: 2 IDs (passport, photo ID), one signed résumé; 1,000 flyers')
  assert.deepEqual(packingList(plan).slice(1),[
    ['bring0','Pack · 2 IDs (passport, photo ID)'],
    ['bring1','Pack · one signed résumé'],
    ['bring2','Pack · 1,000 flyers']
  ])
  assert.deepEqual(packingList(extract('Job interview')), [['route','Review the route and entrance']])
})
