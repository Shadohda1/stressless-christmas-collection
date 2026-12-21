import test from 'node:test'
import assert from 'node:assert/strict'
import {checkCalendar} from '../public/calendar.mjs'
import {calendarForm,desk} from '../public/views.mjs'
import {start} from '../public/cases.mjs'
const uid='0123456789abcdef'.repeat(2)
test('all-day export handles leap days, December rollover and DST without local shifts',()=>{
  for(const [d,end] of [['2032-02-29','20320301'],['2026-12-31','20270101'],['2027-03-14','20270315']]){
    const text=checkCalendar(d,uid,new Date('2026-12-31T19:00:22-07:00'))
    assert.ok(text.includes('DTSTART;VALUE=DATE:'+d.replaceAll('-','')+'\r\nDTEND;VALUE=DATE:'+end))
    assert.match(text,/DTSTAMP:20270101T020022Z/)
    assert.match(text,/END:VCALENDAR\r\n$/)
    assert.doesNotMatch(text.replaceAll('\r\n',''),/[\r\n]/)
  }
})
test('malformed dates, invalid clock and calendar injection are rejected',()=>{
  for(const d of ['2026-02-29','2026-12-01\nCOMMENT:something','2026-13-01','1999-01-01','2101-01-01',null])assert.throws(()=>checkCalendar(d,uid))
  assert.throws(()=>checkCalendar('2026-12-21',uid+'\r\nURL:x'))
  assert.throws(()=>checkCalendar('2026-12-21',uid,new Date(NaN)))
})
test('calendar file uses a private generic transparent event without alert or personal fields',()=>{
  const text=checkCalendar('2027-01-01',uid)
  assert.match(text,/CLASS:PRIVATE/)
  assert.match(text,/SUMMARY:Review a follow-up/)
  assert.match(text,/TRANSP:TRANSPARENT/)
  assert.doesNotMatch(text,/VALARM|LOCATION|ATTENDEE|URL:|MAILTO|ORGANIZER/)
})
test('the controlled demo has no follow-up download, old dates stay out of the new event',()=>{
  assert.doesNotMatch(desk(start({},true)),/data-go="calendar"/)
  assert.doesNotMatch(calendarForm({merchant:'Private shop',reminder:'2001-01-01'}),/Private shop|2001-01-01/)
})
