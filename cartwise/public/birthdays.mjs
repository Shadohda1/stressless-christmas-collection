// Calendar arithmetic uses whole UTC dates. Today is the user's local civil date.
const DAY = 86400000
const pad = n => String(n).padStart(2,'0')
export const todayLocal = (now=new Date()) =>
  [now.getFullYear(),pad(now.getMonth()+1),pad(now.getDate())].join('-')
const iso = n => new Date(n*DAY).toISOString().slice(0,10)
function validDay(s) {
  return typeof s==='string' && /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) && iso(Date.parse(s)/DAY)===s
}
function anniversary(mmdd,y) {
  // Observe leap birthdays on Feb 28 in shorter years.
  const date=y+'-'+mmdd
  return validDay(date) ? date : y+'-02-28'
}
export function birthdayPlan(mmdd,today) {
  if(mmdd==='') return null
  if(typeof mmdd!=='string' || !validDay('2000-'+mmdd) ||
      !validDay(today) || today<'1000' || today>='9990') throw new RangeError('Invalid calendar date')
  const year=Number(today.slice(0,4))
  let date=anniversary(mmdd,year)
  if(date<today) date=anniversary(mmdd,year+1)
  const d=Date.parse(date)/DAY
  return {date,fortnight:iso(d-14),week:iso(d-7),days:d-Date.parse(today)/DAY}
}
export function currentAge(p,today) {
  if(!p.birthday || today<=p.asOf) return p.age
  const count=date=>{
    const y=Number(date.slice(0,4))
    return y+Number(anniversary(p.birthday,y)<=date)
  }
  return p.age+count(today)-count(p.asOf)
}
const plain=(s,n)=>typeof s==='string' && s.length<=n && s===s.trim() &&
  !/[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(s)
export function validDirectory(list) {
  if(!Array.isArray(list) || list.length>100) return false
  const ids=new Set()
  for(const p of list) {
    if(!p || typeof p.id!=='string' || !/^[a-f0-9-]{36}$/.test(p.id) || ids.has(p.id) ||
       !plain(p.name,32) || !p.name || !plain(p.wish,100) || !plain(p.color,24) ||
       !Number.isInteger(p.age) || p.age<0 || p.age>120 || !Number.isInteger(p.cap) || p.cap<0 || p.cap>9999999 ||
       !validDay(p.asOf) || p.asOf<'1000' || p.asOf>='9990' ||
       typeof p.remind!=='boolean' || (!p.birthday && p.remind) ||
       (p.birthday!=='' && (typeof p.birthday!=='string' || !validDay('2000-'+p.birthday))) ||
       ![p.dismissed,p.sent].every(x=>typeof x==='string' && (x===''||/^\d{4}-\d\d-\d\d-(14|7)$/.test(x)))) return false
    ids.add(p.id)
  }
  return true
}
export function upcoming(list,today) {
  return list.flatMap((p,i)=>{
    if(!p.remind || !p.birthday) return []
    const b=birthdayPlan(p.birthday,today)
    if(b.days>14) return []
    const key=b.date+'-'+(b.days>7?14:7)
    return key===p.dismissed ? [] : [{p,i,key,days:b.days}]
  }).sort((a,b)=>a.days-b.days)
}
// A calendar copy is independent of the app. Separate timed events survive
// importers that support only one alarm per event. Never include profile data by default.
export function calendar(p,now=new Date(),includeName=false) {
  if(!validDirectory([p]) || !p.birthday) throw new RangeError('Select a valid birthday')
  const today=todayLocal(now)
  const stamp=now.toISOString().replace(/[-:]/g,'').slice(0,15)+'Z'
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//CartWise//Gift reminders//EN','CALSCALE:GREGORIAN']
  const name=includeName?p.name.replace(/[\\,;]/g,x=>'\\'+x)+'’s birthday':'Birthday'
  let cursor=today
  for(let i=0;i<5;i++) {
    const b=birthdayPlan(p.birthday,cursor)
    for(const [lead,date] of [[14,b.fortnight],[7,b.week]]) {
      if(date<today || (date===today && now.getHours()>=9)) continue
      const start=date.replaceAll('-','')
      lines.push('BEGIN:VEVENT','UID:'+p.id+'-'+start+'@cartwise.local','DTSTAMP:'+stamp,
        'DTSTART:'+start+'T090000','DURATION:PT10M','CLASS:PRIVATE','TRANSP:TRANSPARENT',
        'SUMMARY:'+name+' in '+lead+' days · Find a gift?',
        'DESCRIPTION:Would you like to find a gift? Open People in CartWise.',
        'BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:PT0S','DESCRIPTION:Birthday coming up. Find a gift?',
        'END:VALARM','END:VEVENT')
    }
    cursor=iso(Date.parse(b.date)/DAY+1)
  }
  lines.push('END:VCALENDAR')
  const encoder=new TextEncoder()
  return lines.map(line=>{
    let row='',bytes=0
    for(const char of line) {
      const len=encoder.encode(char).length
      if(bytes+len>75) {row+='\r\n '; bytes=1}
      row+=char
      bytes+=len
    }
    return row
  }).join('\r\n')+'\r\n'
}
