import test from 'node:test'
import assert from 'node:assert/strict'
import {suggestions} from '../public/departure.mjs'
import {extract,packingList,bringItems,schedule,profiles,exportCalendar} from '../public/planner.mjs'

function event(description,start=':20261227T163000Z'){
  return ['BEGIN:VCALENDAR','VERSION:2.0','BEGIN:VEVENT','SUMMARY:Visit','DTSTART'+start,
    'DESCRIPTION:'+description.replaceAll('\n','\\n').replaceAll(',','\\,'),'END:VEVENT','END:VCALENDAR'].join('\r\n')
}
const base='When: 2026-12-27 9:30 AM MT\n'

test('check-in uses its own zone when the appointment is UTC',()=>{
  for (const suffix of ['MT','Mountain Time','America/Denver','(MT)']) {
    const p=extract(event('Please check in by 9:15 AM '+suffix+'.'))
    assert.equal(p.zone,'UTC')
    assert.equal(p.time,'16:30')
    assert.equal(p.check,15)
    assert.match(p.checkWarning,/America\/Denver/)
  }
})

test('Pacific check-in and Mountain appointment retain their own wall times',()=>{
  for(const source of [
    base+'Check in by 8:15 AM PT',
    base.trim()+', check in by 8:15 a.m. PT.',
    base+'Check-in instructions: Check in at 08:15 America/Los_Angeles.',
    event('Check-in: 8:15 AM PT',';TZID=America/Denver:20261227T093000')
  ]) {
    const p=extract(source)
    assert.equal(p.zone,'America/Denver')
    assert.equal(p.time,'09:30')
    assert.equal(p.check,15)
    assert.match(p.checkWarning,/America\/Los_Angeles/)
  }
})

test('check-in date follows the appointment instant across midnight in another zone',()=>{
  const p=extract(event('Check in by 5:00 PM MT',':20261228T001500Z'))
  assert.equal(p.date,'2026-12-28')
  assert.equal(p.check,15)
  assert.equal(extract(event('Check in by 9:15 AM MT',':20270720T153000Z')).check,15)
})

test('unknown zones, floating events, gaps and repeated check-in times ask for review',()=>{
  for (const source of [
    event('Check in by 9:15 AM'),
    event('Check in by 9:15 AM MT',':20261227T093000'),
    base+'Check in by 8:15 AM IST',
    base+'Check in by 8:15 AM GMT+5',
    base+'Check in by 8:15 AM local time',
    event('Check in by 02:15 MT',':20270314T093000Z'),
    event('Check in by 01:15 MT',':20271107T083000Z')
  ]) {
    const p=extract(source)
    assert.equal(p.check,'')
    assert.match(p.checkWarning,/Verify.*time zone/)
  }
})

test('prohibitions and no-need phrases never generate positive packing or preparation items',()=>{
  for (const input of [
    'Do not bring a laptop. Do not prepare supporting documents.',
    'Please don’t bring the laptop or prepare supporting documents.',
    "You don't need to bring a laptop. No need to prepare supporting documents.",
    'You do not have to bring a laptop. You need not prepare supporting documents.',
    'Documents: No laptop required.\nPreparation: None.',
    'What to bring: do not bring a laptop.\nWhat to prepare: no need to prepare supporting documents.',
    'Bring: laptop not needed\nPrepare: supporting documents not required',
    'Check-in instructions: Do not bring a laptop or prepare supporting documents.',
    event('Do not bring a laptop.\nDo not prepare supporting documents.')
  ]) {
    const p=extract(input)
    assert.equal(p.documents,'',input)
    assert.equal(p.preparation,'',input)
    assert.equal(packingList(p).length,1,input)
  }
})

test('mixed positive and negative commands require confirmation in text, labels and calendar descriptions',()=>{
  for (const text of [
    'Do not bring a laptop. Bring your portfolio instead.',
    'No need to bring a laptop, but do bring your portfolio.',
    'Bring your portfolio and do not bring a laptop.',
    'Bring: your portfolio, not a laptop.',
    'What to bring: No laptop, your portfolio.',
    'Documents: Do not bring a laptop. Bring your portfolio instead.',
    'Instructions: Don’t bring your laptop, bring your portfolio.',
    event('Check-in instructions: No need to bring a laptop. Bring your portfolio instead.')
  ]) {
    const p=extract(text)
    assert.equal(p.restricted,true)
    assert.deepEqual(bringItems(p),[])
    assert.deepEqual(bringItems({...p,documents:'your portfolio'}),[['bring0','your portfolio']])
  }
})

test('an ambiguous list is withheld and a positive-only list preserves quantities',()=>{
  const text='Bring: 2 IDs (passport, photo ID), no laptop, two copies of your résumé.\nDo not prepare slides. Prepare a one-minute introduction.'
  for (const input of [text,event(text)]) {
    const restricted=extract(input)
    assert.equal(restricted.restricted,true)
    assert.deepEqual(bringItems(restricted),[])
    assert.equal(restricted.preparation,'')
    const positive=text.replace('no laptop, ','').replace('Do not prepare slides. ','')
    const p=extract(input===text ? positive : event(positive))
    assert.deepEqual(bringItems(p),[['bring0','2 IDs (passport, photo ID)'],['bring1','two copies of your résumé']])
    assert.equal(p.preparation,'a one-minute introduction')
    assert.doesNotMatch(JSON.stringify(packingList(p)),/laptop|slides/)
  }
})

test('negative check-in instructions do not introduce an earlier deadline',()=>{
  const p=extract(base+'Check-in instructions: Do not check in 30 minutes early. Check in by 8:15 AM PT.')
  assert.equal(p.restricted,true)
  assert.equal(p.check,'')
  assert.equal(p.instructions,'')
  assert.equal(extract(base+'Check in by 8:15 AM PT.').check,15)
  assert.equal(extract(base+'No need to arrive 20 minutes early.').check,'')
})

test('negation applies to joined commands and reminders to remember an item remain positive',()=>{
  const negative=extract('No need to bring a laptop and prepare slides.')
  assert.equal(negative.documents,'')
  assert.equal(negative.preparation,'')
  const positive=extract('Don’t forget to bring a portfolio and prepare an introduction.')
  assert.equal(positive.documents,'a portfolio')
  assert.equal(positive.preparation,'an introduction')
})

test('mixed directions require a manual choice before they can reach a map',()=>{
  const text='Check-in instructions: Do not enter via the south entrance. Enter via the east entrance.\nDo not park in the visitor lot. Park in the staff lot.'
  for(const source of [text,event(text)]) {
    const p=extract(source)
    assert.equal(p.restricted,true)
    assert.equal(p.entrance,'')
    assert.equal(p.parking,'')
    assert.equal(p.instructions,'')
    const positive=extract('Enter via the east entrance. Park in the staff lot.')
    assert.equal(positive.entrance,'Enter via the east entrance')
    assert.equal(positive.parking,'Park in the staff lot')
  }
})

test('forbidden, closed or ambiguous directions never become standalone recommendations',()=>{
  for (const text of [
    'Please don’t enter through the garage. Never park at the hotel. Do not report to security.',
    'Avoid Room A. Do not use the west entrance. Parking is prohibited here.',
    'Do not go to 124 Main Street. Do not sign in at reception. Park in Lot B only if directed.',
    'Do not use the west gate or enter through the loading bay. The visitor lot is closed.',
    'You should not ask reception. Do not check in at the south door.',
    'No parking is available. Use the time to update your résumé.'
  ]) {
    const p=extract(text)
    for (const key of ['entrance','parking','instructions','place','room']) assert.equal(p[key],'',key+' · '+text)
  }
})

test('labeled mixed directions require confirmation while ordinary instructions still extract',()=>{
  const p=extract('Parking: No visitor parking. Use Lot C.\nEntrance: Do not use the lobby. Use side door.')
  assert.equal(p.restricted,true)
  assert.equal(p.parking,'')
  assert.equal(p.entrance,'')
  const q=extract('Please use the east gate. Please park at Lot B. Report to reception.')
  assert.equal(q.entrance,'use the east gate')
  assert.equal(q.parking,'park at Lot B')
  assert.equal(q.instructions,'Report to reception')
})

test('one prohibition governs a whole list, including a trailing ban and calendar descriptions',()=>{
  for(const line of [
    'Bring: No laptops, phones or cameras.',
    'Bring: No laptops, phones, cameras.',
    'Bring: Laptops, phones and cameras are prohibited.',
    'Bring: Please do not bring phones, cameras or laptops.',
    'Bring: Not laptops, tablets, or phones.',
    'Prepare: No handouts, slides or projectors.'
  ]) for (const text of [line,event(line)]) {
    const p=extract(text)
    assert.equal(p.documents,'',text)
    assert.equal(p.preparation,'',text)
    assert.deepEqual(packingList(p),[['route','Review the route and entrance']])
  }
  assert.equal(extract('Bring: photo ID, no electronics, cameras or phones. Bring your portfolio.').documents,'')
  assert.equal(extract('Bring: photo ID. Bring your portfolio.').documents,'photo ID, your portfolio')
})

test('wrapped restrictions and a warning posing as an address need review',()=>{
  const p=extract('Address: Do not go to 23 Pine Street.\nDo not\nenter through the garage.\nDo not:\nPark at the west gate.\nDo not\nbring a phone.')
  for (const key of ['place','entrance','parking','documents']) assert.equal(p[key],'')
  assert.equal(extract('Bring: phones, cameras prohibited.').documents,'')
  assert.equal(extract('Bring: computers, devices not allowed.').documents,'')
})

test('a restricted invitation cannot create a route, timer or task from wrapped lists or contradictory cues',()=>{
  for(const phrase of [
    'Check-in: Do not check in 30 minutes early. Check in by 9:15 AM MT.',
    'Check-in 30 minutes early is prohibited.',
    'Do not use the south entrance or\nenter through the loading dock. Enter through the east entrance.',
    'You may not\npark at the front gate. Park at the east lot.',
    'Do not go to\n12 Main Street.',
    'Do not:\n- Park in the south lot.\n- Enter via the south door.\n- Bring your phone.',
    'Bring: No laptops, your phone, or cameras.',
    'Leave your devices at home. Bring a notebook.'
  ]) for (const source of [base+phrase,event(phrase)]) {
    const p=extract(source)
    assert.equal(p.restricted,true,phrase)
    for (const key of ['place','check','entrance','parking','room','documents','instructions','preparation','notes'])
      assert.equal(p[key],'',key+' '+phrase)
    assert.equal(p.date,'2026-12-27')
    assert.ok(p.time && p.zone)
  }
})

test('exclusive lists and off-limits headings require a manual packing decision',()=>{
  for(const text of ['Off-limits items to bring: phones, cameras.', 'Off‑limits: Bring phones.',
    'Only bring your photo ID.', 'You may only bring ID.', 'Bring ID only.',
    'Leave at home: phones, keys.', 'Phone-free site.', 'Things to leave behind: phones, tablets.',
    'Permitted items: badge and pen.', 'Phones must stay in your locker.','Bring just a pencil.'])
  for(const source of [base+text,event(text)]) {
    const p=extract(source)
    assert.equal(p.restricted,true,text)
    assert.equal(p.documents,'')
    assert.equal(p.check,'')
  }
})
test('an unsupported duration cannot become an early check-in',()=>{
  for(const text of ['Check in 15 minutes after the appointment starts.', 'Please arrive 15 minutes late.',
    'Check-in: 15 min following the start.', 'Check in 10 min after arrival.', 'Please arrive 10 minutes before closing.',
    'Check in 15 minutes after 9 am.', 'Please check in 15 minutes early or 30 minutes early.'])
  for(const source of [base+text,event(text)]) {
    const p=extract(source)
    assert.equal(p.restricted,true,text)
    assert.equal(p.check,'',text)
  }
  for(const text of ['Please check in 15 minutes early.','Arrive 15 min before the appointment.','Arrive 15 minutes prior to your interview.'])
    assert.equal(extract(base+text).check,15,text)
})
test('questions and indirect phrases do not create packing instructions',()=>{
  for (const text of ['Should I bring a laptop?', 'Our visitors used to bring devices.', 'Items you might bring: a laptop.', 'Ask us whether to prepare slides.'])
    assert.equal(packingList(extract(text)).length,1,text)
})

function expectManualCheck(text) {
  const invitation='Where: 12 Main Street\nBring: badge\n'+text
  for (const source of [base+invitation,event(invitation)]) {
    const p={...extract(source),duration:profiles[0]}
    assert.equal(p.restricted,true,text)
    assert.equal(p.check,'',text)
    assert.equal(p.place,'',text)
    assert.equal(p.documents,'',text)
    assert.match(p.checkWarning,/Verify.*time zone/,text)
    assert.deepEqual(suggestions(p),[],text)
    assert.throws(()=>schedule(p),/Confirm the check-in/,text)
    assert.throws(()=>exportCalendar(p),/Confirm the check-in/,text)
    const manual={...p,check:0}
    assert.equal(schedule(manual).deadline,schedule(manual).start)
    assert.equal(schedule({...p,check:15}).deadline,schedule(manual).start-15*60000)
  }
}
test('multiple check-in clocks and corrections block the timeline until resolved',()=>{
  for (const text of [
    'Check in by 9:15 AM MT. Correction: check in by 8:15 AM MT.',
    'Check in by 9:15 AM MT.\nCheck-in: 08:15 MT.',
    'Check in by 9:15 AM MT or 8:15 AM MT.',
    'Check in by 9:15 AM MT. Or 8:15 AM MT.',
    'Check in by 9:15 AM MT.\nRevised time: 08:15 MT.',
    'Check in by 9:15 AM MT. Correction: 8:15 AM MT.',
    'Check in by 9:15 AM MT. Please arrive 15 minutes early.'
  ]) expectManualCheck(text)
})

test('conditional, questioning and unsupported timing cannot start a schedule',()=>{
  for (const text of [
    'Please arrive\n15 minutes early.', 'Check in:\n9:15 AM MT.',
    'Should I arrive 15 minutes early?', 'Arrive 15 minutes early?',
    'If possible, arrive 15 minutes early.', 'If you are new,\nplease arrive 15 minutes early.',
    'Please arrive 15 minutes early. Check in after the appointment starts.',
    'Check in after the appointment starts.', 'Can I check in by 9:15 AM MT?',
    'Check in by 9:15 AM MT if needed.', 'Check in by 9:15 AM IST.',
    'Please arrive about 15 minutes early.', 'Please arrive half an hour early.'
  ]) expectManualCheck(text)
})

test('items that must remain at home suppress packing suggestions and inferred tasks',()=>{
  for (const phrase of ['Cell phones must remain at home.', 'Devices must remain outside.', 'Phones must be left at home.']) {
    for (const source of [base+phrase,event(phrase)]) {
      const p=extract(source)
      assert.equal(p.restricted,true,phrase)
      assert.equal(p.documents,'')
      assert.deepEqual(suggestions(p),[])
      assert.deepEqual(suggestions({title:'Interview',source}),[])
      assert.deepEqual(suggestions({title:'Interview',notes:phrase}),[])
    }
  }
})

test('a repeated calendar description or start cannot replace a conflicting time',()=>{
  const source=event('Check in by 9:15 AM MT.')
  for (const field of ['DESCRIPTION:Check in by 8:15 AM MT.', 'DTSTART:20261227T153000Z']) {
    assert.throws(()=>extract(source.replace('END:VEVENT',field+'\r\nEND:VEVENT')),/enter details manually/)
  }
})

test('a deadline elsewhere in the message cannot be overridden by the first parseable clock',()=>{
  for(const other of ['New deadline: 8:15 AM MT.','Doors close 08:15 MT.', '8:15 a.m. MT.',
    'Correction — 8 am', 'Revised cutoff: 45 minutes early.', 'New deadline: 8.15am']) {
    for(const pair of [['Check-in: 9:15 AM MT.',other],[other,'Check in by 9:15 AM MT.']]) {
      expectManualCheck(pair.join('\n'))
    }
  }
  const duplicate=extract(base+'When: 2026-12-27 8:15 AM MT\nCheck-in: 9:15 AM MT.')
  assert.equal(duplicate.restricted,true)
  assert.equal(duplicate.time,'')
  assert.equal(duplicate.check,'')
  assert.throws(()=>schedule({...duplicate,duration:profiles[0],check:15}),/Enter the date/)
  expectManualCheck('New deadline: 8:15 AM MT.')
})

test('VEVENT title, location and folded lines cannot hide competing deadlines',()=>{
  for(const field of ['SUMMARY:Interview - Check in by 8:15 AM MT','LOCATION:Desk - check in 30 minutes early', 'SUMMARY:Check in early',
    'LOCATION:Check in at 8:15 AM','SUMMARY:Interview - Check in by 8:\r\n 15 AM MT',
    'SUMMARY:Interview 8:15 AM MT','LOCATION:Door closes at 08:15 MT']) {
    const p=extract(event('Check in by 9:15 AM MT.').replace('SUMMARY:Visit',field))
    assert.equal(p.restricted,true,field)
    assert.equal(p.check,'')
    assert.equal(p.place,'')
    assert.doesNotMatch(p.title,/8:15|30 minutes/)
    assert.throws(()=>schedule({...p,duration:profiles[0]}),/Confirm the check-in/)
    assert.throws(()=>exportCalendar({...p,duration:profiles[0]}),/Confirm the check-in/)
  }
})

test('the deadline is never copied into directions or substituted for the appointment start',()=>{
  for (const label of ['Check-in: 9:15 AM MT.', 'Check-in instructions: Check in by 9:15 AM MT.',
      'Check-in: 15 minutes early.', 'Please arrive 15 minutes early.']) {
    const directions='Check-in instructions: Ask reception for a visitor badge.'
    for(const body of [label+'\n'+directions,directions+'\n'+label]){
      for(const source of [base+body,event(body)]) {
        const p=extract(source)
        assert.equal(p.check,15,label)
        assert.match(p.instructions,/Ask reception for a visitor badge/)
        assert.doesNotMatch(p.instructions,/9:15|15 min/)
      }
    }
    assert.equal(extract(base+label).instructions,'',label)
  }
  const p=extract('Subject: Visit\nDate: 2026-12-27\nTime zone: MT\nCheck-in: 9:15 AM MT')
  assert.equal(p.time,'')
  assert.equal(p.check,'')
})

test('one clearly labeled time and separate directions survive any order',()=>{
  const source='Check-in: 9:15 AM MT.\nCheck-in instructions: Show badge at reception.\n'+base+'Where: 1240 Market Street'
  const p=extract(source)
  assert.equal(p.place,'1240 Market Street')
  assert.equal(p.time,'09:30')
  assert.equal(p.check,15)
  assert.equal(p.instructions,'Show badge at reception.')
  assert.equal(extract(base+'Check-in: South reception desk').instructions,'South reception desk')
  assert.equal(extract(base+'Check-in: Reception desk\nCheck-in details: Show badge').instructions,'Reception desk · Show badge')
})

test('ambiguous metadata cannot disappear through repeated event fields',()=>{
  for (const field of ['SUMMARY:Another visit','LOCATION:New venue']) {
    const s=event('Check in by 9:15 AM MT.').replace('SUMMARY:Visit','SUMMARY:Visit\r\nLOCATION:Main desk\r\n'+field)
    assert.throws(()=>extract(s),/enter details manually/)
  }
})

test('a second start date or competing zone cannot silently replace the primary one',()=>{
  for(const line of ['Date: 2026-12-26','Event date: 2027-01-01','Time zone: PT','Zone: Europe/Rome','Timezone: PST',
    'When: 2026-12-30','Start date: 2026-12-28','Date: Tuesday','Time zone: IST']){
    const text=line+'\nPlease arrive 15 minutes early.'
    for(const source of [base+text,text+'\n'+base,event(text,';TZID=America/Denver:20261227T093000')]) {
      const p={...extract(source),duration:profiles[0]}
      assert.equal(p.restricted,true,line)
      assert.equal(p.check,'')
      assert.equal(p.zone,'')
      assert.equal(p.date,'')
      assert.throws(()=>schedule(p),/Confirm the check-in/)
      assert.throws(()=>exportCalendar({...p,check:15}),/Enter the date/)
    }
  }
})

test('separate labeled fields build one unambiguous start and unsupported or overlapping fields ask for review',()=>{
  const p=extract('Date: 2026-12-27\nTime: 9:30 am\nZone: MT\nCheck in by 8:15 AM PT.')
  assert.deepEqual([p.date,p.time,p.zone,p.check],['2026-12-27','09:30','America/Denver',15])
  for(const when of ['2026-12-27 9:30 AM MT or PT','2026-12-27 9:30 AM MT PT','2026-12-27 9:30 AM UTC+5',
    '2026-12-27 9:30 AM PST','2026-12-27 or 2026-12-28 09:30 MT','2026-12-27 9:30 AM Mars/Olympus']) {
    const value=extract('When: '+when+'\nPlease arrive 15 minutes early.')
    assert.equal(value.restricted,true,when)
    assert.equal(value.zone,'')
  }
})

test('dotted clock suffixes cannot lose the time zone in plain text or calendars',()=>{
  for (const clock of ['9:15 a.m.','9:15 A.M.','9:15 am','09:15']) {
    for(const [suffix,expected] of [['UTC',435],['GMT',435],['MT',15],['IST',''],['unknown',''],['UTC+04','']]) {
      const text='Check in by '+clock+' '+suffix+'.'
      for(const source of [base+text,event(text,';TZID=America/Denver:20261227T093000')]){
        const p=extract(source)
        assert.equal(p.check,expected,text)
        if(expected==='')assert.equal(p.restricted,true,text)
      }
    }
  }
})

test('separate zone lines and words for a competing appointment time are never treated as desk directions',()=>{
  for(const text of ['Check in by 9:15 AM\nUTC', 'Check-in: 9:15 a.m.\nIST', 'Check in by 9:15 AM.\nEurope/Paris',
    'Check in by 9:15 AM MT.\nCheck-in instructions: Check in at eight.',
    'Check in by 9:15 AM MT.\nCheck-in: eight forty-five.',
    'Please arrive 15 minutes early.\nArrive at half past eight.',
    'Check in by 9:15 AM MT.\nArrival details: eight o’clock.'])expectManualCheck(text)
})

test('conflicting calendar time-zone properties never create a schedule',()=>{
  for (const start of [';TZID=America/Denver;TZID=America/Los_Angeles:20261227T093000',
    ';TZID=America/Denver:20261227T093000Z',';TZID=Bad/Zone:20261227T093000']) {
    assert.throws(()=>extract(event('Check in by 9:15 AM MT.',start)),/time zone/i)
  }
})

test('a clock suffix on another line or in another sentence never inherits a default zone',()=>{
  for(const zone of ['(UTC)','utc.', '(ET).','Eastern time','ET (New York)','(America/New_York)','UTC+01:00','(GMT -7)','(EST)','(Pacific Time)','(PST) local','[UTC]','(Etc/GMT+5)','IST (India)','Local time','(Central European Time)']) {
    for(const separator of ['\n','.\n\n','.\n ','; ']){
      const text='Check in by 9:15 AM'+separator+zone
      for(const source of [base+text,event(text,';TZID=America/Denver:20261227T093000')]) {
        const p={...extract(source),duration:profiles[0]}
        assert.equal(p.restricted,true,text)
        assert.equal(p.check,'',text)
        assert.throws(()=>schedule(p),/Confirm the check-in/)
        assert.throws(()=>exportCalendar(p),/Confirm the check-in/)
      }
    }
  }
})

test('an explicit check-in date cannot disappear or be confused with the appointment date',()=>{
  for(const text of ['Check-in date: 2026-12-26','Arrival date: December 26','Check in on Saturday',
    'Check in the day before.','Arrival day: Tuesday','Check-in: 12/26/2026','Arrival on 27 December','Check-in yesterday.','Check in tomorrow.']){
    for(const v of [text+'\nCheck in by 9:15 AM MT.','Check in by 9:15 AM MT.\n'+text]){
      for(const source of [base+v,event(v,';TZID=America/Denver:20261227T093000')]){
        const p={...extract(source),duration:profiles[0]}
        assert.equal(p.restricted,true,v)
        assert.equal(p.check,'',v)
        assert.throws(()=>exportCalendar(p),/Confirm the check-in/)
      }
    }
  }
})

test('calendar metadata cannot smuggle in another appointment date or time zone',()=>{
  for(const field of ['SUMMARY:Interview','LOCATION:Building 1','ORGANIZER:mailto:host@example.invalid']){
    for(const extra of ['Date: 2026-12-26','Zone: Europe/Paris','Time zone: PT','Start date: Dec 27, 2026','When: Saturday']){
      const s=event('Check in by 9:15 AM MT.',';TZID=America/Denver:20261227T093000').replace('SUMMARY:Visit',field+'\\n'+extra)
      const p={...extract(s),duration:profiles[0]}
      assert.equal(p.restricted,true,field+' '+extra)
      assert.equal(p.date,'')
      assert.equal(p.zone,'')
      assert.equal(p.check,'')
      assert.throws(()=>schedule(p),/Confirm the check-in/)
      assert.throws(()=>exportCalendar({...p,check:15}),/Enter the date/)
    }
  }
})

test('an inline zone keeps its own clock, clean labels and unrelated address abbreviations still work',()=>{
  const field='Check in by 9:15 AM (UTC).'
  for(const source of [base+'Where: Hartford, CT\n'+field,event(field,';TZID=America/Denver:20261227T093000')]){
    const p={...extract(source),duration:profiles[0]}
    assert.equal(p.check,435)
    assert.match(exportCalendar({...p,id:'sample',revision:0},Date.UTC(2026,11,20)),/TRIGGER;VALUE=DATE-TIME:20261227T091500Z/)
  }
  const input='When: 2027-04-07 at 9:30 AM MT\nCheck in by 9:15 AM (UTC).'
  assert.equal(extract(input).check,375)
  assert.equal(extract(input.replace(' (UTC)','\n(UTC)')).check,'')
  assert.equal(extract(base+'Please arrive 15 minutes early.\nBring: 2 IDs').check,15)
})

test('secondary and repeated calendar notes cannot override check-in timing',()=>{
  for(const prop of ['COMMENT','CONTACT','X-HOST-DIRECTIONS','ORGANIZER','RESOURCES']) {
    for(const note of ['Correction - check in by 8:15 AM MT.','Doors close 8 AM','Check in at eight','Arrival date: Saturday']) {
      const input=event('Check in by 9:15 AM MT.').replace('END:VEVENT',prop+':'+note+'\r\n'+prop+':Desk\r\nEND:VEVENT')
      const p={...extract(input),duration:profiles[0]}
      assert.equal(p.restricted,true,prop+' '+note)
      assert.equal(p.check,'')
      assert.throws(()=>exportCalendar(p),/Confirm the check-in/)
    }
  }
})

test('arrival words cannot hide a second time zone in text, descriptions or comments',()=>{
  const local=';TZID=America/Denver:20270407T093000'
  const start='When: 2027-04-07 at 9:30 AM MT\n'
  for(const hint of ['Check-in timezone: UTC','ET for check-in.', '(UTC) for check-in.',
    'Check-in zone: ET.', 'Arrival: Eastern Time','UTC for arrival','Sign-in zone: Europe/Paris',
    'Check-in tz: IST','Check-in (GMT+2)','For check-in use ET','Check-in instructions: Pacific time.',
    'Arrive in EDT','Arriving in UTC','Arrival time-zone: CT','Check in: UK time','CET for check-in.']) {
    for(const lead of ['Check in by 9:15 AM','Check in by 9:15 AM MT.']){
      const parts=[lead+'\n'+hint,hint+'\n'+lead,lead+'; '+hint]
      const calendar=event(lead,local).replace('END:VEVENT','COMMENT:'+hint+'\r\nEND:VEVENT')
      for(const source of [...parts.map(x=>start+x),...parts.map(x=>event(x,local)),calendar]){
        const p={...extract(source),duration:profiles[0]}
        assert.equal(p.restricted,true,source)
        assert.equal(p.check,'',source)
        assert.throws(()=>schedule(p),/Confirm the check-in/)
        assert.throws(()=>exportCalendar(p),/Confirm the check-in/)
      }
    }
  }
})

test('a single attached zone still determines the exported deadline without confusing reception instructions',()=>{
  for(const [zone,minutes,clock] of [['UTC',375,'0915'],['ET',135,'1315'],['MT',15,'1515']]){
    const lead='Check in by 9:15 AM '+zone+'.\nCheck-in instructions: Ask at the desk.'
    for(const source of ['When: 2027-04-07 9:30 AM MT\n'+lead,event(lead,';TZID=America/Denver:20270407T093000')]){
      const p={...extract(source),duration:profiles[0],id:'visit',revision:0}
      assert.equal(p.check,minutes)
      assert.equal(p.instructions,'Ask at the desk.')
      assert.ok(exportCalendar(p).includes('TRIGGER;VALUE=DATE-TIME:20270407T'+clock+'00Z'))
    }
  }
})

test('a second arrival statement must be an unambiguous desk procedure',()=>{
  const start=';TZID=America/Denver:20270407T093000'
  const visit='When: 2027-04-07 at 9:30 AM MT\n'
  const instruction='Check in by 9:15 AM.'
  const ambiguous=['Eastern for check-in','Check-in: E.T.','Check-in: Eastern','Arrival: 0800',
    'Arrival instructions: 8h00','Arrive 0800','Eastern','Eastern for arrival','For arrival use London clocks',
    'Check in as agreed', 'Check-in: Europe/Lisbon', 'Check-in: 8h15', 'Check-in details: morning', 'Check-in as last amended',
    'Arriving at dawn','P.T. for check-in','Sign in using Berlin hours','Arrival instructions: Show badge before 0830.',
    'Check-in details: 8 sharp','Check-in: 800','Check-in instructions: Ask at reception by eight']
  for(const note of ambiguous) {
    const cal=event(instruction,start)
    for(const s of [visit+instruction+'\n'+note,visit+note+'\n'+instruction,
      event(instruction+'\n'+note,start),cal.replace('END:VEVENT','COMMENT:'+note+'\r\nEND:VEVENT')]) {
      const p={...extract(s),duration:profiles[0]}
      assert.equal(p.restricted,true,s)
      assert.equal(p.check,'',s)
      assert.throws(()=>schedule(p),/Confirm the check-in/)
      assert.throws(()=>exportCalendar(p),/Confirm the check-in/)
    }
  }
})

test('an arrival clock never overrides clear desk directions or missing-zone review',()=>{
  for(const details of ['Check-in: Reception desk','Check-in instructions: Ask at the front desk.',
    'Arrival instructions: Show badge at reception.','Check-in details: Present your ID at reception.']) {
    const p=extract(base+'Check in by 9:15 AM ET.\n'+details)
    assert.equal(p.check,135,details)
    assert.ok(p.instructions,details)
    assert.equal(extract(base+'Check in by 9:15 AM ET.\n'+details+'\nCheck-in: 0800').restricted,true)
  }
})

test('additional calendar comments require explicit resolution even when free-form',()=>{
  const visit=event('Check in by 9:15 AM MT.')
  for(const note of ['0800','With the London group','Meet in the lobby','See note from organizer']) {
    const p=extract(visit.replace('END:VEVENT','COMMENT:'+note+'\r\nEND:VEVENT'))
    assert.equal(p.restricted,true)
    assert.equal(p.check,'')
    assert.throws(()=>exportCalendar({...p,duration:profiles[0]}),/Confirm the check-in/)
  }
})

test('calendar notes before and after a single event cannot be silently discarded',()=>{
  const v=event('Check in by 9:15 AM MT.',';TZID=America/Denver:20270407T093000')
  for(const property of ['DESCRIPTION','COMMENT','NAME','X-WR-CALNAME','X-ALT-DESC','SUMMARY','CONTACT','LOCATION']) {
    const line=property+';LANGUAGE=en:Corrected check-in by 8:00 AM MT.'
    for(const text of [v.replace('BEGIN:VEVENT',line+'\r\nBEGIN:VEVENT'),v.replace('END:VEVENT','END:VEVENT\r\n'+line)]) {
      const p={...extract(text),duration:profiles[0]}
      assert.equal(p.restricted,true,property)
      assert.equal(p.check,'')
      assert.throws(()=>schedule(p),/Confirm the check-in/)
      assert.throws(()=>exportCalendar(p),/Confirm the check-in/)
    }
  }
})

test('compact competing times require review in titles, notes, locations and descriptions',()=>{
  const v=event('Check in by 9:15 AM MT.',';TZID=America/Denver:20270407T093000')
  for(const phrase of ['Revised start 0800','registration closes at 0800','Correction 800','Doors at 0800',
    'New start 08h00','Rescheduled to eight','Revised start at 8','Start moved to 08.00','Opening 8am','Start at 0800Z']){
    for(const input of ['Subject: Visit - '+phrase+'\n'+base+'Check in by 9:15 AM MT.',
      base+'Check in by 9:15 AM MT.\nNotes: '+phrase, v.replace('SUMMARY:Visit','SUMMARY:Visit - '+phrase),
      v.replace('END:VEVENT','LOCATION:Studio - '+phrase+'\r\nEND:VEVENT'),
      v.replace('DESCRIPTION:','DESCRIPTION:'+phrase+'\\n')]){
      const p={...extract(input),duration:profiles[0]}
      assert.equal(p.restricted,true,phrase)
      assert.equal(p.check,'')
      assert.throws(()=>exportCalendar(p),/Confirm the check-in/)
    }
  }
})

test('calendar timezone rules, alarm descriptions and street numbers stay scoped to their own fields',()=>{
  const zone=['BEGIN:VTIMEZONE','TZID:America/Denver','BEGIN:STANDARD','DTSTART:20261101T020000',
    'TZOFFSETFROM:-0600','TZOFFSETTO:-0700','END:STANDARD','END:VTIMEZONE'].join('\r\n')
  const alarm=['BEGIN:VALARM','DESCRIPTION:Reminder at 0800','TRIGGER:-PT30M','ACTION:DISPLAY','END:VALARM'].join('\r\n')
  const v=event('Check in by 9:15 AM MT.',';TZID=America/Denver:20270407T093000')
    .replace('BEGIN:VEVENT',zone+'\r\nBEGIN:VEVENT')
    .replace('END:VEVENT','LOCATION:1240 Market Street\r\n'+alarm+'\r\nEND:VEVENT')
  const p=extract(v)
  assert.equal(p.place,'1240 Market Street')
  assert.equal(p.check,15)
  assert.equal(p.zone,'America/Denver')
})

test('a revised start must be corrected separately from a check-in offset',()=>{
  const v=event('Check in by 9:15 AM MT.',';TZID=America/Denver:20270407T093000')
  const text='Revised start 0800'
  for(const input of [v.replace('SUMMARY:Visit','SUMMARY:Visit - '+text),
    v.replace('END:VCALENDAR','NAME:'+text+'\r\nEND:VCALENDAR'),
    base+'Check in by 9:15 AM MT.\nNotes: '+text]){
    const p=extract(input)
    assert.deepEqual([p.date,p.time,p.zone,p.check],['','','',''])
    assert.throws(()=>exportCalendar({...p,duration:profiles[0],check:15}),/Enter the date/)
  }
})

function mustResolveTime(source) {
  const p={...extract(source),id:'visit',revision:1,duration:profiles[0]}
  assert.equal(p.restricted,true,source)
  assert.equal(p.check,'',source)
  assert.equal(p.place,'',source)
  assert.throws(()=>schedule(p),/Confirm the check-in/,source)
  assert.throws(()=>exportCalendar(p),/Confirm the check-in/,source)
  return p
}

test('leading clocks are timing evidence in calendar titles, parent properties and folded lines',()=>{
  const v=event('Check in by 9:15 AM MT.',';TZID=America/Denver:20270407T093000')
  for(const source of [v.replace('SUMMARY:Visit','SUMMARY:0800 sharp - Interview'),
    v.replace('BEGIN:VEVENT','NAME:0800 Interview\r\nBEGIN:VEVENT'),
    'Subject: 0800 Interview\n'+base+'Check-in: 9:15 AM MT.']) {
    const p=mustResolveTime(source)
    assert.equal(p.time,'')
    assert.throws(()=>exportCalendar({...p,check:15}),/Enter the date/)
  }
  for(const text of ['0800 Interview','0800 sharp - Interview','800 Interview','08\r\n 00 Interview','0800MT Interview','０８００ Interview']){
    for(const field of ['NAME','SUMMARY','X-WR-CALNAME','CONTACT','LOCATION','X-NOTES']){
      const line=field+';LANGUAGE=en:'+text
      for(const source of [v.replace('BEGIN:VEVENT',line+'\r\nBEGIN:VEVENT'),v.replace('END:VEVENT','END:VEVENT\r\n'+line),
        v.replace('SUMMARY:Visit',line)]) mustResolveTime(source)
    }
  }
})

test('explicit updated appointment times require a new start before scheduling and exporting',()=>{
  const v=event('Check in by 9:15 AM MT.',';TZID=America/Denver:20270407T093000')
  for(const phrase of ['0800 updated appointment time','0800 Updated time','0800 updated start','Changed event time 0800']){
    for(const source of [v.replace('BEGIN:VEVENT','NAME:'+phrase+'\r\nBEGIN:VEVENT'),
        v.replace('END:VEVENT','END:VEVENT\r\nNAME:'+phrase),v.replace('SUMMARY:Visit','SUMMARY:'+phrase),
        base+'Check in by 9:15 AM MT.\nNotes: '+phrase]){
      const p=mustResolveTime(source)
      assert.deepEqual([p.date,p.time,p.zone],['','',''])
      assert.throws(()=>exportCalendar({...p,check:15}),/Enter the date/)
      const corrected={...p,date:'2027-04-07',time:'08:00',zone:'America/Denver',check:15,title:'Visit',place:'Studio'}
      const file=exportCalendar(corrected,Date.UTC(2027,3,6))
      assert.match(file,/TRIGGER;VALUE=DATE-TIME:20270407T134500Z/)
      assert.doesNotMatch(file,/TRIGGER;VALUE=DATE-TIME:20270407T151500Z/)
    }
  }
})

test('a real address, phone or ordinary field cannot hide an additional deadline',()=>{
  const lead='Check-in: 9:15 AM MT.'
  const v=event(lead,';TZID=America/Denver:20270407T093000')
  for(const line of ['Where: 1240 Market Street - Be on-site by 0800','Address: 1240 Market St. On-site 0800',
      'Location: 0800 Meeting','Venue: 1240 Market Road, entry 800','Room: 203, briefing 0800','Suite: 120 - before 0800',
      'Contact: (303) 555-0142 · 0800 sharp','Host: Jay 0800','Phone: 303-555-0142 - 0800',
      'Parking: Garage open 0800', 'Entrance: South lobby by 0800','From: welcome desk 0800','Floor: 2 by 0800']){
    mustResolveTime('When: 2027-04-07 9:30 AM MT\n'+line+'\n'+lead)
    mustResolveTime(event(line+'\n'+lead,';TZID=America/Denver:20270407T093000'))
    mustResolveTime(v.replace('END:VEVENT',line.replace(': ',':')+'\r\nEND:VEVENT'))
  }
})

test('structured street, room and telephone numbers do not erase a clear check-in',()=>{
  const s=base+'Where: 1240 Market Street, Denver, CO\nRoom: 305\nContact: Maya (303) 555-0142\nCheck-in: 9:15 AM MT.'
  const p=extract(s)
  assert.deepEqual([p.check,p.place,p.room,p.contact],[15,'1240 Market Street, Denver, CO','305','Maya (303) 555-0142'])
  const v=event('Check-in: 9:15 AM MT.',';TZID=America/Denver:20270407T093000')
    .replace('END:VEVENT','LOCATION:1240 Market Street\r\nCONTACT:Maya (303) 555-0142\r\nEND:VEVENT')
  assert.equal(extract(v).check,15)
  mustResolveTime(v.replace('Street','Street - Be on-site by 0800'))
  mustResolveTime(v.replace('0142','0142 - briefing 0800'))
})

test('a time in the heading cannot be resolved by entering only check-in minutes',()=>{
  const old=event('Check in by 9:15 AM MT.',';TZID=America/Denver:20270407T093000')
  for(const phrase of ['0800 Interview - Check-in at reception','0800 Interview — report to reception','8 AM Interview','8 a.m. Interview',
    'Interview at noon','Midnight meeting','Report to lobby - 8:00 AM meeting',
    'Check in at reception - 0800 interview','Interview 8am','Interview at eight','Meeting at 8','Eight o’clock interview','Interview 08h',
    '0800 interview - arrive 15 minutes early','Interview - Check in by 8:15 AM MT']){
    const inputs=['Subject: '+phrase+'\n'+base+'Check-in: 9:15 AM MT.',
      old.replace('SUMMARY:Visit','SUMMARY:'+phrase),old.replace('BEGIN:VEVENT','NAME:'+phrase+'\r\nBEGIN:VEVENT'),
      old.replace('END:VEVENT','END:VEVENT\r\nX-WR-CALNAME:'+phrase)]
    for(const source of inputs){
      const p=mustResolveTime(source)
      assert.deepEqual([p.date,p.time,p.zone,p.check],['','','',''],phrase)
      const partial={...p,title:'Visit',place:'Studio',check:15}
      assert.throws(()=>schedule(partial),/Enter the date/,phrase)
      assert.throws(()=>exportCalendar(partial),/Enter the date/,phrase)
      const resolved={...partial,date:'2027-04-07',time:'08:00',zone:'America/Denver'}
      const file=exportCalendar(resolved,Date.UTC(2027,3,6))
      assert.match(file,/DTSTART:20270407T140000Z/)
      assert.match(file,/TRIGGER;VALUE=DATE-TIME:20270407T134500Z/)
      assert.doesNotMatch(file,/20270407T15(?:15|30)00Z/)
    }
  }
})

test('duplicate and nested title labels cannot hide a second start',()=>{
  const v=event('Title: 8 AM interview\nCheck in by 9:15 AM MT.',';TZID=America/Denver:20270407T093000')
  for(const s of [v,'8 AM Interview\n'+base+'Check-in: 9:15 AM MT.',base+'Subject: Interview\nSubject: 8 AM Interview\nCheck-in: 9:15 AM MT.',
    base+'Title: Visit\nEvent: 0800 Interview - Check in at reception\nCheck-in: 9:15 AM MT.',
    '  Subject: 8 AM Interview\n'+base+'Check-in: 9:15 AM MT.',
    'Appointment: 8 AM Interview\n'+base+'Check-in: 9:15 AM MT.']){
    const p=mustResolveTime(s)
    assert.equal(p.time,'')
    assert.throws(()=>exportCalendar({...p,check:15}),/Enter the date/)
  }
})

test('ordinary phone formatting retains appointment details without hiding an extra time',()=>{
  for(const phone of ['(303)555-0142','(303) 555-0142','303-555-0142','+1 (303)555-0142']){
    const line=base+'Contact: Maya '+phone+'\nCheck in by 9:15 AM MT.'
    const p=extract(line)
    assert.deepEqual([p.time,p.check,p.contact],['09:30',15,'Maya '+phone])
    mustResolveTime(line.replace(phone,phone+' · 0800 briefing'))
  }
})

function visitWithExtraDirection(direction) {
  const location='1240 Market Street — '+direction
  const lead='Check in by 11:15 AM MT.'
  return [
    'Subject: Consultation\nWhen: 2027-05-12 11:30 AM MT\nWhere: '+location+'\n'+lead,
    event(lead,';TZID=America/Denver:20270512T113000').replace('END:VEVENT','LOCATION:'+location.replaceAll('\n','\\n')+'\r\nEND:VEVENT')
  ]
}

test('an arrival hour beside the address must be confirmed across all 24 hours',()=>{
  for(let hour=0; hour<24; hour++){
    for(const value of new Set([String(hour),String(hour).padStart(2,'0')])){
      for(const source of visitWithExtraDirection('be on-site by '+value)) mustResolveTime(source)
    }
  }
})

test('short hour directions, clock words and split lines cannot silently move a deadline',()=>{
  for(const direction of ['be on-site by 10 o’clock',"be onsite by 10 o'clock",'before 11','at 10','until 09',
    'after 10','from 12','by ten','by 10h','by 10 sharp','by: 10','by (10)','by １０',
    'by 10AM','be on site by\n10','be on-site no later than 10','present by 10','10 o’clock latest',
    '10 sharp','on site 10','be there by 10','doors open 10','by 1000']){
    for(const source of visitWithExtraDirection(direction)) mustResolveTime(source)
  }
})

test('only a confirmed earlier obligation can replace a conflicting arrival deadline',()=>{
  for(const source of visitWithExtraDirection('be on-site by 10')){
    const result=mustResolveTime(source)
    const corrected={...result,title:'Consultation',place:'1240 Market Street',check:90}
    const timeline=schedule(corrected)
    assert.equal(timeline.deadline,Date.UTC(2027,4,12,16,0))
    assert.ok(timeline.depart<timeline.deadline)
    const file=exportCalendar(corrected,Date.UTC(2027,4,11))
    assert.match(file,/TRIGGER;VALUE=DATE-TIME:20270512T160000Z/)
    assert.doesNotMatch(file,/TRIGGER;VALUE=DATE-TIME:20270512T171500Z/)
  }
})

test('arrival obligations stay unresolved across qualifiers, ranges and typography',()=>{
  for(const phrase of ['by exactly 10','by about 10','by “10”','between 10 and 11','at roughly ten',
      'by around １０','at ≈ 10','between nine and eleven','at least by [10]','from 10–11','by around\n10']){
    for(const cue of ['be on-site','Be onsite','be on site','be on‑site','be on\u200bsite']){
      for(const source of visitWithExtraDirection(cue+' '+phrase)){
        const p=mustResolveTime(source)
        assert.deepEqual([p.time,p.date,p.zone],['11:30','2027-05-12','America/Denver'])
      }
    }
  }
})

test('a number outside a recognized field can signal a deadline without a nearby verb',()=>{
  for(const direction of ['10 – mandatory orientation','access window 09 to 10','briefing roughly ten',
    'doors lock around 10','10 for security','morning session (１０)','orientation after breakfast at around 10',
    'orientation ~9','queue from approx. 9','at a quarter past nine','at\napproximately 10','ten for security',
    'be present in the lobby','be on-site','security window ٩–١٠']){
    for(const source of visitWithExtraDirection(direction)) mustResolveTime(source)
  }
})

test('separate fields and folded directions cannot hide exceptions to the deadline',()=>{
  const v=event('Check in by 9:15 AM MT.',';TZID=America/Denver:20261227T093000')
  for(const value of ['Contact: Maya (303) 555-0142 — meet by around 8','Room: 305 — security from about 8',
      'Entrance: South lobby between eight and nine','Parking: level 2, shuttle departs at approx. 8',
      'Notes: Be on-site by exactly eight','Suite: 210, security screen 8','Bring: 2 IDs for processing by around 8']){
    mustResolveTime(base+value+'\nCheck in by 9:15 AM MT.')
    mustResolveTime(event(value+'\nCheck in by 9:15 AM MT.',';TZID=America/Denver:20261227T093000'))
    mustResolveTime(v.replace('END:VEVENT',value.replace(': ',':')+'\r\nEND:VEVENT'))
  }
  mustResolveTime(v.replace('END:VEVENT','LOCATION:1240 Market Street — be on-si\r\n te by exactly 8\r\nEND:VEVENT'))
  mustResolveTime(base+'Be on-site by exactly\n8\nCheck in by 9:15 AM MT.')
})

test('unambiguous address parts, telephone numbers and packing counts retain the confirmed lead',()=>{
  const details='Where: 1240 Market Street, Suite 310, Denver, CO 80202\nContact: Maya (303) 555-0142\nRoom: Aspen, 4th floor\nParking: Visitor garage on 13th, level 2\nBring: 2 IDs, two copies of a résumé\nCheck in by 9:15 AM MT.'
  for(const source of [base+details,event(details,';TZID=America/Denver:20261227T093000')]){
    const p=extract(source)
    assert.equal(p.check,15)
    assert.match(p.place,/Suite 310/)
    assert.match(p.documents,/2 IDs/)
    assert.match(p.parking,/level 2/)
  }
})

test('manual confirmation after a range or qualifier exports only the corrected arrival obligation',()=>{
  for(const phrase of ['be on-site by exactly 10','be onsite between 10 and 11']){
    for(const s of visitWithExtraDirection(phrase)){
      const p=mustResolveTime(s)
      const corrected={...p,place:'1240 Market Street',title:'Visit',check:90}
      const plan=schedule(corrected)
      assert.equal(plan.deadline,Date.UTC(2027,4,12,16))
      assert.equal(plan.depart,Date.UTC(2027,4,12,15,10))
      const file=exportCalendar(corrected,Date.UTC(2027,4,11))
      assert.match(file,/TRIGGER;VALUE=DATE-TIME:20270512T160000Z/)
      assert.doesNotMatch(file,/20270512T171500Z|exactly|between/)
    }
  }
})

test('timing before a dash or colon is not discarded as a field label',()=>{
  for(const note of ['ten – mandatory briefing','about ten: security','ten - lobby access','ten: doors lock']){
    const body=note+'\nCheck in by 9:15 AM MT.'
    mustResolveTime(base+body)
    mustResolveTime(event(body,';TZID=America/Denver:20261227T093000'))
  }
})
