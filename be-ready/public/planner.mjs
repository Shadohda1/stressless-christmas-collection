import {startFields, validZone, uncertainContext} from './start-fields.mjs'
import {localParts, resolveLocal} from './clock.mjs'

export const minute = 60000
export const maxSource = 50000
export const durations = {
  routine: 'Morning routine', prep: 'Final preparation', buffer: 'Buffer before leaving',
  travel: 'Travel', coffee:'Coffee stop', park: 'Parking', walk: 'Walk inside', early: 'Extra early arrival'
}
export const profiles = [
  {name:'Everyday', routine:35, prep:15, buffer:10, travel:30, coffee:0, park:10, walk:5, early:5},
  {name:'Quick start', routine:15, prep:5, buffer:5, travel:15, coffee:0, park:0, walk:5, early:5}
]
export function preferredRoutine(custom) {
  // Don't silently choose between two competing defaults after a merge.
  const defaults=custom.filter(item=>item.preferred===true)
  return defaults.length===1 ? defaults[0] : profiles[0]
}
export const fields = {
  title:'Commitment', date:'Date', time:'Start time', zone:'Time zone', place:'Destination or address',
  room:'Room or floor', contact:'Contact', entrance:'Entrance', parking:'Parking instructions',
  instructions:'Check-in instructions', documents:'What to bring', preparation:'What to prepare', notes:'Special prep notes'
}

export function shiftDay(date, offset) {
  return new Date(Date.parse(date + 'T12:00:00Z') + offset * 86400000).toISOString().slice(0,10)
}

export function example(now = Date.now()) {
  const date = shiftDay(localParts(now, 'America/Denver').date, 7)
  return `Fictional example · For planning practice only
Subject: Job interview at Juniper Studio
When: ${date} at 9:30 AM MT
Where: 1240 Market Street, Denver, CO
Room: Aspen, 4th floor
Contact: Maya Chen • (303) 555-0142

Please check in 15 minutes early.
Check-in instructions: Ask reception for a visitor badge.
Entrance: South lobby on Market Street
Parking: Visitor garage on 13th, level 2
Bring: Photo ID, two copies of your résumé
Prepare: Choose three portfolio pieces
Special prep notes: Save your portfolio offline before leaving.`
}

function label(text, labels) {
  return (text.match(new RegExp('(?:^|\\n)[ \\t]*(?:' + labels + ')[ \\t]*[:–-][ \\t]*([^\\n]+)', 'i'))?.[1] || '').trim()
}
const months = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')
const padded = n => String(n).padStart(2,'0')

function dateIn(text) {
  const iso = text.match(/\b(20\d\d|2100)-(\d\d)-(\d\d)\b/)
  if (iso) return iso[0]
  const us = text.match(/\b(\d{1,2})\/(\d{1,2})\/(20\d\d)\b/)
  if (us && (+us[1] > 12 || +us[2] > 12)) {
    const [m,d] = +us[1] > 12 ? [us[2],us[1]] : [us[1],us[2]]
    return us[3] + '-' + padded(m) + '-' + padded(d)
  }
  const named = text.match(/\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d\d)\b/i)
  return named ? named[3] + '-' + padded(months.indexOf(named[1].slice(0,3).toLowerCase()) + 1) + '-' + padded(named[2]) : ''
}
function timeIn(text) {
  const match = text.match(/\b(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*([ap])\.?m\b/i)
  if (match) return padded((+match[1]%12)+(match[3].toLowerCase()==='p'?12:0)) + ':' + (match[2] || '00')
  return text.match(/\b(?:[01]\d|2[0-3]):[0-5]\d\b/)?.[0] || ''
}
const usZones = {ET:'New_York',CT:'Chicago',MT:'Denver',PT:'Los_Angeles'}
function zoneIn(text) {
  const zone = text.match(/\b[A-Za-z_]{2,30}\/[A-Za-z_]{2,30}(?:\/[A-Za-z_]{2,30})?\b/g)?.find(value=>{
    try { new Intl.DateTimeFormat('en',{timeZone:value}); return true } catch { return false }
  })
  if (zone) return zone
  if (/\b(?:UTC|GMT)\b(?!\s*[-+])/i.test(text)) return 'UTC'
  const abbreviation = text.match(/\b([ECMP])(?:D|S)?T\b/) ||
    text.match(/\b(E)astern\s+Time\b|\b(C)entral\s+Time\b|\b(M)ountain\s+Time\b|\b(P)acific\s+Time\b/i)
  return abbreviation ? 'America/'+usZones[abbreviation.slice(1).find(Boolean).toUpperCase()+'T'] : ''
}

function calendarFields(source) {
  const lines = source.replace(/\r?\n[ \t]/g,'').split(/\r?\n/)
  const events = lines.filter(line=>/^BEGIN:VEVENT$/i.test(line))
  if (lines.some(line=>/^METHOD(?:;[^:]*)?:\s*CANCEL\s*$/i.test(line)))
    throw Error('This calendar message cancels the event. Check with the organizer before planning.')
  if (events.length !== 1) throw Error('Choose a file containing one appointment. You can also enter a single date manually.')
  const items = new Map()
  const metadata = []
  // Include direct parent fields on either side of the event. Never
  // interpret timezone rules or nested alarms as appointment details.
  const stack=[]
  let additionalNotes=false
  const malformed=()=>Error('Use a complete calendar with one timed event, or enter the visit manually.')
  for (const line of lines) {
    const component=/^(BEGIN|END):([A-Z0-9-]+)$/i.exec(line)
    if(component) {
      const name=component[2].toUpperCase()
      if(component[1].toUpperCase()==='END') {
        if(stack.pop()!==name) throw malformed()
      } else {
        if(name==='VEVENT' && stack.length && stack.at(-1)!=='VCALENDAR') throw malformed()
        if(name==='VCALENDAR' && stack.length) throw malformed()
        stack.push(name)
      }
      continue
    }
    if(stack.length && !['VEVENT','VCALENDAR'].includes(stack.at(-1))) continue
    const inEvent=stack.at(-1)==='VEVENT'
    const separator = line.indexOf(':')
    if (separator < 0) continue
    const [key, ...params] = line.slice(0,separator).split(';')
    const value = line.slice(separator+1).replace(/\\([nN,;\\])/g, (_,c)=>/n/i.test(c)?'\n':c)
    if (/^(COMMENT|X-ALT-DESC)$/i.test(key)) additionalNotes=true
    if (!inEvent) {
      if (/^(DESCRIPTION|DTSTART|DTEND|DURATION|RRULE|RECURRENCE-ID)$/i.test(key)) additionalNotes=true
      if (!/^(VERSION|PRODID|CALSCALE|METHOD|UID|URL|LAST-MODIFIED|CREATED|DTSTAMP|REFRESH-INTERVAL|COLOR)$/i.test(key))
        metadata.push({field:key.toLowerCase(),value})
      continue
    }
    if (/^(DTSTART|DESCRIPTION|SUMMARY|LOCATION)$/i.test(key) && items.has(key.toUpperCase()))
      throw Error('This event repeats a start time, description, title or location. Confirm the appointment and check-in deadline, then enter details manually.')
    // Keep repeated human-readable properties for ambiguity checks. A correction
    // in a comment or contact field must not disappear behind the last value.
    if (!/^(?:DTSTART|DESCRIPTION|DTEND|DTSTAMP|LAST-MODIFIED|CREATED|UID|SEQUENCE|DURATION|URL|ATTACH|GEO|TRANSP|CLASS|STATUS)$/i.test(key)) metadata.push({field:key.toLowerCase(),value})
    items.set(key.toUpperCase(), {params, value})
  }
  if (stack.length || items.has('RRULE') || items.has('RDATE') || /^CANCELLED$/i.test(items.get('STATUS')?.value))
    throw Error('Use a complete, active, one-time event. For a series, enter the upcoming occurrence manually.')
  const start = items.get('DTSTART')
  const parts = start?.value.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(?:00)?(Z)?$/)
  if (!parts) throw Error('Use a timed calendar event that starts on a whole minute, or enter the date and time manually.')
  const zones = start.params.filter(p=>/^TZID=/i.test(p))
  const value = zones[0]?.slice(5).replace(/^"([^"]+)"$/,'$1')
  if (start.params.some(p=>!/^TZID=|^VALUE=DATE-TIME$/i.test(p)) ||
      zones.length>1 || (zones.length && (parts[6] || !validZone(value) ||
        (!value.includes('/') && !/^(UTC|GMT)$/i.test(value)))))
    throw Error('Confirm the appointment time zone. Enter a single unambiguous calendar start manually.')
  const zone = parts[6] ? 'UTC' : value || ''
  return {
    metadata,
    additionalNotes,
    title:items.get('SUMMARY')?.value || '',
    place:items.get('LOCATION')?.value || '',
    contact:items.get('ORGANIZER')?.value.replace(/^mailto:/i,'') || '',
    description:items.get('DESCRIPTION')?.value || '',
    date:parts[1]+'-'+parts[2]+'-'+parts[3], time:parts[4]+':'+parts[5], zone
  }
}

// Treat the wall clock beside "check in" independently of the appointment.
// A UTC calendar event often describes a visit at a local wall time.
function checkZone(suffix, defaultZone) {
  const tail=suffix.trim()
  if (!tail) return defaultZone
  const token=tail.startsWith('(') && tail.endsWith(')') ? tail.slice(1,-1) : tail
  if (!/^(?:[A-Za-z_]+\/[A-Za-z_]+(?:\/[A-Za-z_]+)?|(?:Mountain|Eastern|Central|Pacific) Time|UTC|GMT|[EMCP]T)$/i.test(token)) return ''
  return zoneIn(token.length===2 ? token.toUpperCase() : token)
}

function checkedLead(details, match, calendar) {
  details.checkWarning='Verify the check-in date, time and time zone. Enter how many minutes early to arrive.'
  const time=timeIn(match[1])
  const zone=checkZone(match[2],calendar && details.zone==='UTC' ? '' : details.zone)
  if (!time || !zone || !details.date || !details.time || !details.zone) return
  try {
    const start=resolveLocal(details.date,details.time,details.zone)
    const date=localParts(start,zone).date
    const lead=(start-resolveLocal(date,time,zone))/minute
    if (lead>0 && lead<=1440) {
      details.check=lead
      details.checkWarning='Check-in at '+time+' in '+zone+' converts to '+lead+' minutes before the start. Verify this if you edit the appointment.'
    }
  } catch { /* Keep the warning for unsupported, ambiguous or missing local times. */ }
}

// A ban can span multiple sentences, calendar folds or a whole list. Avoid
// guessing its scope. Only user-entered facts may drive a restricted visit.
const negative=/\b(?:no|none|nothing|not|never|neither|nor|without|skip|avoid|exclude|unnecessary|optional|prohibit(?:ed|s|ion|ions)?|forbid(?:den|s)?|ban(?:ned|s)?|disallow(?:ed|s)?|restrict(?:ed|s|ion|ions)?|closed|blocked|unavailable|cannot|cancel(?:ed|led)?|unless|except|instead of|rather than|refrain|proscribed|barred|denied|off limits|[a-z]+n['’]t|dont|cant|wont|shouldnt|mustnt|isnt|arent|wouldnt|neednt)\b/i
// A storage command can name an arbitrarily long or wrapped list of items.
// Treat the command itself as a request for review. Do not search for a
// destination such as "home" within a fixed distance, or guess the items.
const storageInstruction=/\b(?:leav(?:e|ing)(?![.!?]|$| END:VALARM\b| home(?: (?:after|before|by|at|around|early|late|when)\b|[.!?,]|$))|keep(?:ing)?|stow(?:ed|ing)?|check (?:your|all) (?:bags?|devices?)|(?:be|are|is|must be) (?:kept|left|stored|locked|secured|checked))\b/i
export function hasRestrictions(source) {
  if (typeof source!=='string') return false
  const raw=source.normalize('NFKC').replace(/[\u200B-\u200D\uFEFF\u00AD]/g,'')
  const exclusive=/\b(?:only|solely|exclusively|just|permitted|allowed|permission|limited to|limits?|(?:stay|remain|be left|be kept) (?:at home|home|behind|outside|in|away|out)|(?:phone|device|camera|electronics?|bag|paper|screen)s? free|unauthorized|notwithstanding|exclusion|embargo|barring|prohibiting|disallowed|confiscated|refused|unacceptable|excluded|unwelcome|inadmissible|inadvisable)\b/i
  const test=s=>{
    const line=s.replace(/\\[nN]/g,' ').replace(/[\p{Pd}_\s]+/gu,' ')
      .replace(/\bfor planning practice only\b/gi,'')
      .replace(/\b(?:don['’]t|do not) forget to (?=bring\b|prepare\b)/gi,'')
    return storageInstruction.test(line) || negative.test(line) || exclusive.test(line)
  }
  return test(raw) || test(raw.replace(/\r?\n[ \t]/g,''))
}

// Accept one complete instruction. Keep questions and alternatives intact,
// including those following a valid lead or a period in an am/pm suffix.
const arrivalCue=/\b(?:check[ -]?in|arriv(?:e|al|ing)|be there|sign[ -]?in|report)\b/i
const timingCue=/\b(?:early|late|before|after|prior|following|ahead|advance|starts?|noon|midnight|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|o[’\x27 ]clock|past|quarter|half|minutes?|mins?|hours?|hrs?|deadline|time|by|at$|between)\b|\d *(?:min|am|pm|:)|\b(?:at|by|check[ -]?in|arrive) *(?:: *)?\d/i
const minuteLead=/^(?:check[ -]?in|arriv(?:e|al)|be there)(?: (?:at least|is|a minimum of))?:? *(\d{1,3}) *min(?:ute)?s? (?:early|beforehand|in advance|(?:before|prior to)(?: (?:the|your))? (?:start(?: time)?|appointment|event|interview|visit|meeting)(?: starts| begins)?)$/i
const clockLead=/^(?:check[ -]?in|arriv(?:e|al)|be there)(?: time)? *(?:at|by|:) *((?:1[0-2]|0?[1-9])(?::[0-5]\d)? *[ap]m\b|(?:[01]\d|2[0-3]):[0-5]\d)(.*)$/i
function normalizedTiming(text) {
  return text.normalize('NFKC').replace(/[\u200B-\u200D\uFEFF\u00AD]/g,'')
    .replace(/\p{Pd}/gu,'-').replace(/\b([ap])\.m\b\.?/gi,'$1m')
}

// An explicit time has to belong to one recognized field. A correction may
// precede the old time or have no arrival verb at all. Keep such conflicts
// out of both the preview and calendar export until someone resolves them.
const clockToken=/\b(?:\d{1,2}[:.]\d{2}(?:\s*[ap]m)?|\d{1,2}\s*[ap]m|noon|midnight)\b/gi
const timeSpan=/\b(?:\d+|half an?|one|two|three|four|five|ten|fifteen|thirty|forty|sixty)\s*[- ]?(?:minutes?|mins?|hrs?|hours?)\b/i
const deadlineLabel=/\b(?:deadline|cut[ -]?off|latest arrival|last admission|doors? close[sd]?)\b/i
const timesIn=line=>line.match(clockToken)?.length || 0
const includesTime=value=>timesIn(value)>0 || timeSpan.test(value) || deadlineLabel.test(value)
// Check timing statements even when their clocks use compact digits or
// unsupported spoken hours. Exclude ordinary street and phone numbers.
const correction=/\b(?:revis(?:ed|ion)|correct(?:ion|ed)|reschedul\w*|moved|postponed|starts?|begins?|closes?|deadlines?|cut[ -]?off|new (?:time|date)|registration|last admission|doors? open|scheduled for|opening at)\b/i
const compactClock=/(?:^|[^\w])(?:[01]?\d|2[0-3])(?:h|[.:])?[0-5]\d(?:z|h|hrs?|hours?|[ap]m|[empc][sd]?t|utc|gmt)?(?=$|[^\w])/i
// Treat an unresolved arrival instruction as a whole. A qualifier, a
// range or a line break can separate the obligation from its hour.
const onSite=/\b(?:on[\s-]*site|be\s+present|must\s+be\s+(?:at|in|there)|attendance\s+required)\b/i
const hourCue=/\b(?:by|before|at|after|from|until|between|no later than|no earlier than|due|latest|prior to)\b[\s:=(#@–—-]*(?:$|\p{Nd}|noon\b|midnight\b|(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b)/iu
const unclaimedHour=/\p{Nd}|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/iu
const clockWords=/\b(?:o[’' ]?clock|sharp|at the latest|at the earliest)\b|(?:\b\d{1,2}\s*(?:h|hrs?|hours?|latest|earliest)\b)|@\s*\d/i
const extraTiming=line=>correction.test(line) || hourCue.test(line) || clockWords.test(line) ||
  compactClock.test(line.replace(/\b\d{1,3}(?:,\d{3})+\b/g,''))

// Ignore only the numeric token that actually belongs to a structured field.
// A street address can be followed by a deadline, even on the same line.
// Keep the original intact for review and the Arrival Card.
const addressField=/^(?:where|address|location|destination|venue)$/i
const streetNumber=/^\s*[1-9]\d{0,5}(?=[ \t]+(?:[\p{L}.'’\-]+[ \t]+){1,5}(?:street|st|avenue|ave|road|rd|boulevard|blvd|drive|dr|lane|ln|way|court|ct|plaza|place|pl|circle|cir|parkway|pkwy|highway|hwy|terrace|trail)\b)/iu
const phoneNumber=/(?:^|[^\d])(?:\+?1[ .-])?(?:\([2-9]\d{2}\)[ .-]?|[2-9]\d{2}[ .-])\d{3}[ .-]\d{4}\b/g
const unitNumber=/\b(?:suite|room|unit|floor|level|building|lot|garage|gate)\s*#?\s*\d{1,4}[a-z]?\b/gi
const ordinalNumber=/\b\d{1,3}(?:st|nd|rd|th)\b/gi
const itemCount=/\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?=(?:forms? of (?:id|identification)|ids?|copies|résumés?|resumes?|portfolio pieces|documents?|photos?|pieces of id)\b)/gi
function timingDetail(field,value) {
  if(addressField.test(field)) {
    value=value.replace(streetNumber,'').replace(/\b[A-Z]{2}\s+\d{5}(?:-\d{4})?\s*$/,'')
  }
  if(/^(?:contact|contact person|phone|host|organizer|who|from|to)$/i.test(field)) return value.replace(phoneNumber,' ')
  if(/^(?:room|floor|suite)$/i.test(field) && /^\s*[1-9]\d{0,3}[a-z]?\s*$/i.test(value)) return ''
  if(addressField.test(field) || /^(?:room|floor|suite|entrance|parking|park|entry|enter)$/i.test(field))
    return value.replace(unitNumber,' ').replace(ordinalNumber,' ')
  if(/^(?:bring|documents|what to bring|prepare|what to prepare|items|preparation)$/i.test(field) || /^(?:please )?(?:bring|prepare)\b/i.test(value))
    return value.replace(itemCount,' ')
  return value
}
// An unclaimed number in a timed invitation needs confirmation regardless
// of word order. Do not treat an entire line as safe just because one
// number was a street address, suite, phone number or item count.
function uncertainDetail(field,value,structured) {
  const rest=timingDetail(field,value)
  return onSite.test(value) || extraTiming(rest) || (structured && unclaimedHour.test(rest))
}
const timingInMetadata=(value,field='')=>{
  const text=normalizedTiming(value)
  return includesTime(text) || arrivalCue.test(text) || uncertainDetail(field,text,true)
}
const startField=/^(?:when|date|(?:appointment|event|start) (?:time|date)|time|start)\s*[:–-]\s*/i

// Only a labeled desk procedure may coexist with a deadline. A second
// unrecognized arrival statement cannot be discarded as unrelated prose.
function deskProcedure(line) {
  if (/^(?:please )?(?:report to|check[ -]?in (?:with|at)|sign in (?:with|at)) (?:the )?(?:front |main |visitor |reception )?(?:desk|reception|receptionist|lobby)$/i.test(line)) return true
  const content=line.match(/^(?:check[ -]?in(?: instructions| details)?|arrival instructions|upon arrival)\s*:\s*(.+)$/i)?.[1]
  if(!content || timingCue.test(content) || arrivalCue.test(content) || /[0-9?]/.test(content)) return false
  return /^(?:(?:please )?(?:ask|show|present|collect|visit|use|go to|meet|see|bring|give|take|pick up|display|scan|provide|tell)\b|(?:[a-z]+ ){0,3}(?:desk|reception|lobby|receptionist)$)/i.test(content)
}

function readLead(text,calendar) {
  const normalized=normalizedTiming(text)
  const structured=Boolean(calendar || arrivalCue.test(normalized) || normalized.split('\n').some(l=>startField.test(l.trim())))
  if (onSite.test(normalized) || (structured && uncertainContext(normalized))) return {uncertain:true}
  let startClocks=0
  if (!calendar) {
    for (const line of normalized.split('\n')) {
      if (!startField.test(line.trim())) continue
      const prefix=line.split(arrivalCue)[0]
      startClocks+=timesIn(prefix)
    }
  }
  if (startClocks>1) return {uncertain:true,conflictingStart:true}
  // A wrapped instruction has no reliable sentence boundary. Never let a
  // detached time silently turn into the appointment's start time.
  if (/\b(?:check[ -]?in|arrive|arrival|be there) *(?:: *)?\n\s*(?:\d|early|before|after|at\b|by\b)/i.test(normalized)) return {uncertain:true}
  const lines=normalized.split(/[.!;](?:\s+|$)|\n/).map(line=>line.trim().replace(/[ \t]+/g,' '))
  let found
  const uncertain={uncertain:true}
  for (const line of lines) {
    if (deskProcedure(line) && !unclaimedHour.test(line)) continue
    if (!arrivalCue.test(line)) {
      const preparation=/^(?:please )?(?:prepare|bring|practice|rehearse|review)\b/i.test(line) && !/\b(?:before|earl(?:y|ier)|ahead|prior|late|advance)\b/i.test(line)
      // A task duration can describe the requested material itself.
      if (preparation && /^(?:please )?(?:prepare|practice|rehearse|review) (?:an? )?(?:\d+|one|two|three|five|ten)[ -]minute (?:introduction|presentation|speech|talk|pitch)$/i.test(line)) continue
      const labeled=/^([a-z ]{1,30}?)\s*[:–-]\s*(.*)$/i.exec(line)
      const field=labeled?.[1].trim() || ''
      if (!startField.test(line) && (correction.test(field) || (structured && unclaimedHour.test(field)) ||
          uncertainDetail(field,labeled?.[2] ?? line,structured))) return uncertain
      if (deadlineLabel.test(line) || (timeSpan.test(line) && !preparation) ||
          (/\b(?:or|now|instead|actually|updated?|revised?|change[ds]?|new time)\b/i.test(line) && timingCue.test(line))) return uncertain
      continue
    }
    if (found) return uncertain
    const comma=line.indexOf(',')
    const hasStart=comma>0 && /^(?:when|time|start): /i.test(line) && !arrivalCue.test(line.slice(0,comma))
    const command=(hasStart ? line.slice(comma+1).trim() : line)
      .replace(/^(?:check[ -]?in|arrival) (?:instructions|details): */i,'')
      .replace(/^(?:[•*-] *)?(?:please )?/i,'')
    const duration=command.match(minuteLead)
    const clock=command.match(clockLead)
    if (!duration && !clock) return uncertain
    found=duration ? {minutes:Number(duration[1])} : {clock}
  }
  if (found && /\b(?:if|whether|maybe|perhaps|possibly|unless|instead|correction|corrected|alternatively|tentative|depending)\b/i.test(normalized)) return uncertain
  const clocks=timesIn(normalized)
  if (clocks>1 && !found) return uncertain
  if ((found || startClocks || calendar) && clocks!==startClocks+Number(Boolean(found?.clock))) return uncertain
  if (found?.clock && !calendar && startClocks!==1) return uncertain
  return found || {}
}
// Keep labeled directions verbatim. For prose, infer only from an intact,
// unconditional sentence. Never extract an imperative from inside a warning.
function checkDirections(text, fallback) {
  // Check-in can denote a deadline or a procedure. Do not copy a clock
  // into editable directions that would become stale on rescheduling.
  const directions=[]
  for (const line of text.split('\n')) {
    if (!line.trim()) continue
    const content=label(line,'check[ -]?in instructions|check[ -]?in details|arrival instructions|upon arrival|reception|check[ -]?in')
    if (content && !includesTime(normalizedTiming(content))) directions.push(content)
  }
  if (directions.length) return [...new Set(directions)].join(' · ')
  return includesTime(normalizedTiming(fallback)) ? '' : fallback
}

function directions(text) {
  const safe=text.split(/\n|[.!?](?:\s+|$)/).map(s=>s.trim())
    .filter(s=>!negative.test(s) && !/\b(?:unless|if|except|instead of|rather than)\b/i.test(s))
  const commands=safe.map(s=>s.replace(/^(?:[•*-]\s*)?(?:(?:arrival|check[ -]?in) instructions:\s*)?(?:please\s+)?/i,''))
  const instruction=re=>commands.find(s=>re.test(s)) || ''
  const match=re=>safe.map(s=>s.match(re)?.[0]).find(Boolean) || ''
  return {
    entrance:instruction(/^(?:enter (?:via|through) .+|use the .*\b(?:entrance|entry|gate|door|lobby)\b)/i),
    parking:instruction(/^(?:park (?:in|at)|parking is) .+/i),
    instructions:instruction(/^(?:ask (?:at )?(?:the )?reception|report to|sign in (?:at|with)|check in (?:at|with) (?!\d))/i),
    room:match(/\b(?:room|suite|floor)\s+\w+\b|\b\d{1,2}(?:st|nd|rd|th) floor\b/i),
    place:match(/\b\d{1,6}\s+[^,\n]{1,65}\b(?:street|st|avenue|ave|road|rd|lane|ln|boulevard|blvd|drive|dr|way|plaza)\b.*/i)
  }
}
const command=/^(?:(?:please|do|remember to|don['’]t forget to|do not forget to|you (?:must|should|need to))\s+)*(bring|prepare)\b/i
const taskLabel=/^(what to bring|bring|documents|items|what to prepare|prepare|preparation|prep|beforehand|review)\s*[:–-]\s*/i

// Only reached on ordinary invitations. Restriction handling precedes every
// split so that punctuation cannot turn a prohibited action into a request.
function requestedTasks(text) {
  const result={documents:[],preparation:[]}
  const parts=text.split(/\n|(?<=[.!?])\s+|(?:[,;]|\band\b)\s*(?=(?:please\s+)?(?:do\s+)?(?:bring|prepare)\b)/i)
  for (const part of parts) {
    let body=part.trim().replace(/^[•*-]\s*/,'')
    if (/\?|\b(?:if|whether|might|maybe|unless|possibly|could|perhaps)\b/i.test(body)) continue
    const heading=body.match(taskLabel)
    const action=body.match(command)
    if (!heading && !action) continue
    const group=/^(?:what to bring|bring|documents|items)$/i.test((heading||action)[1]) ? 'documents':'preparation'
    if (heading) body=body.slice(heading[0].length).replace(/^(?:please\s+)?(?:bring|prepare)\b/i,'')
    else body=body.slice(action.index+action[0].length)
    body=body.trim().replace(/^:\s*/,'').replace(/[.!?]+$/,'')
    if (!body || /^(?:n\/a|nil)$/i.test(body)) continue
    for (const [,item] of bringItems({documents:body})) result[group].push(item)
  }
  return {documents:result.documents.join(', '),preparation:result.preparation.join(', ')}
}

// Recognize a short, self-written commitment followed by exactly one complete
// start. Never collapse free-form email headers, competing clocks or restrictions.
function commitmentLines(text) {
  if (text.length>240 || text.includes(': ') || hasRestrictions(text)) return text
  const match=/^([\p{L}][\p{L} '&’\-]{0,95}?)(?:[ \t]+(?:on[ \t]+)?|\n)([A-Za-z]{3,9}\.?[ \t]+\d{1,2}(?:st|nd|rd|th)?,?[ \t]+\d{4}|\d{4}-\d{2}-\d{2})[ \t]+(?:at[ \t]+)?([^\n]+?)\.?$/iu.exec(text)
  if (!match) return text
  const [,title,date,clock]=match
  if (arrivalCue.test(title) || timingInMetadata(title) || uncertainContext(title) ||
      /\b(?:except|cancel(?:led|ed)?|not|after|before|until|from|between|instead|earlier|later|or|tomorrow|today|yesterday|next|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i.test(title)) return text
  const when='When: '+date+' at '+clock
  const parsed=startFields(when)
  return !parsed.ambiguous && parsed.time && parsed.date ? 'Commitment: '+title.trim()+'\n'+when : text
}

export function extract(source) {
  if (typeof source!=='string' || source.length>maxSource) throw Error('Use less than 50,000 characters.')
  const calendar = /^BEGIN:(?:VCALENDAR|VEVENT)/im.test(source) ? calendarFields(source) : null
  const raw = (calendar?.description ?? source).replace(/\r\n?/g,'\n').trim()
  const text=calendar ? raw : commitmentLines(raw)
  const metadata=(calendar?.metadata || []).map(({field,value})=>({field,value:normalizedTiming(value)}))
  const start=startFields(normalizedTiming(text),Boolean(calendar))
  if (metadata.some(({value})=>startFields(value,true).ambiguous)) start.ambiguous=true
  const lead=readLead(text,calendar)
  const heading=calendar?.title || label(text,'subject|title|event|appointment|commitment')
  // When the conflicting fact is the event start, correcting only the
  // check-in offset is insufficient. Require the start fields again too.
  const revisedStart=/\b(?:(?:updated|changed) time|(?:revised|corrected|correction to|new|updated|changed) (?:start|date|(?:event|appointment|visit) (?:time|start|date))|rescheduled|start (?:moved|changed|updated)|(?:event|visit|appointment) (?:begins|starts|moved) (?:at|to|now|\d))\b/i
  if([heading,...metadata.map(({value})=>value),normalizedTiming(text)].some(value=>revisedStart.test(value))) start.ambiguous=true
  // Titles are free text. Never let a desk instruction elsewhere in a
  // title explain away a competing start. Use the same test for every
  // heading, including repeated labels and titles inside a description.
  const headings=metadata.filter(({field})=>/^(?:name|summary|x-wr-calname|title|subject)$/.test(field))
    .map(({value})=>value)
  for(const line of normalizedTiming(text).split('\n')) {
    const labelMatch=/^\s*(?:subject|title|event|appointment|commitment)\s*[:–-]\s*(.+)$/i.exec(line)
    if(labelMatch) headings.push(labelMatch[1])
  }
  // The first unlabelled line can also become the title of a pasted invite.
  const first=normalizedTiming(text.split('\n',1)[0])
  if(!calendar && !/^[a-z][a-z -]*\s*:/i.test(first) &&
      /\b(?:interview|appointment|meeting|consultation|session|visit)\b/i.test(first) &&
      !/^(?:please )?(?:check[ -]?in|arrive|arrival|be there)\b/i.test(first)) headings.push(first)
  const titleTiming=headings.some(value=>timingInMetadata(value) || uncertainContext('Subject: '+value) ||
    /\p{Nd}|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?:o['’ ]?clock|[ap]\.?m\.?)\b/iu.test(value))
  if(titleTiming) start.ambiguous=true
  const otherTiming=metadata.some(({field,value})=>timingInMetadata(value,field) || uncertainContext('Subject: '+value))
  function manualCheck(checkWarning) {
    // Retain only the title and explicit appointment metadata. In particular,
    // never substitute a check-in clock or an old address for a missing field.
    const clearStart=start.ambiguous || lead.conflictingStart
    return {
      ...Object.fromEntries(Object.keys(fields).map(k=>[k,''])),
      title:clearStart?'':heading,
      date:clearStart ? '' : (calendar?.date ?? dateIn(start.date)),
      time:clearStart ? '' : (calendar?.time ?? timeIn(start.time)),
      zone:clearStart ? '' : (calendar?.zone ?? checkZone(start.zone,'')),
      check:'',restricted:true,
      ...(checkWarning ? {checkWarning} : {})
    }
  }
  if (start.ambiguous) return manualCheck('Verify a single start date, time and time zone and the required check-in time with the host.')
  if (lead.uncertain || otherTiming || calendar?.additionalNotes) return manualCheck('Check-in timing is unclear. Verify the start, deadline and time zone with the host. Enter the confirmed minutes before the start. This plan cannot use a later deadline.')
  if (hasRestrictions(source) || hasRestrictions(text)) return manualCheck()
  const labeled = start.date || start.time || start.zone
  const rawTitle = label(text,'subject|title|event|appointment|commitment')
  const description = text.replace(/^(?:from|to|sent|date sent|cc):.*$/gim,'')
  const firstLine = text.split('\n')[0]
  const route = directions(text)
  const address = calendar?.place || label(text,'where|location|destination|address|venue') || route.place
  const details = {
    title: calendar?.title || rawTitle || (/\binterview\b/i.test(text) ? 'Interview' :
      (!/^(hi|dear|hello|hey)\b/i.test(firstLine) && !firstLine.includes(':') && firstLine.length<=65 ? firstLine : '')),
    date: calendar?.date || dateIn(labeled ? start.date : description),
    time: calendar?.time || timeIn(labeled ? start.time : description),
    zone: calendar?.zone ?? checkZone(start.zone,''),
    place: negative.test(address) ? '' : address,
    room: label(text,'room|floor|suite') || route.room,
    contact: label(text,'contact|contact person|host|phone|who') || calendar?.contact ||
      text.match(/[a-z0-9_.+-]{1,64}@[a-z0-9.-]{1,253}\.[a-z]{2,24}/i)?.[0] || '',
    entrance: label(text,'entrance|enter|entry') || route.entrance,
    parking: label(text,'parking|park') || route.parking,
    instructions: checkDirections(text,route.instructions),
    notes: label(text,'special prep notes|special prep|special preparation|prep notes|preparation notes|special instructions|notes'),
    ...requestedTasks(text),
    check: lead.minutes ?? ''
  }
  if (lead.clock) {
    checkedLead(details,lead.clock,calendar)
    if (details.check==='') return manualCheck(details.checkWarning)
  }
  return details
}

function minutes(n, label) {
  if (!Number.isInteger(n) || n<0 || n>1440) throw Error(label+' must be a whole number of minutes from 0 to 1440.')
  return n * minute
}

export function schedule(plan) {
  const {date,time,zone,check,noTravel=false} = plan
  if (typeof noTravel!=='boolean') throw Error('Choose whether your plan involves travel.')
  // Keep trip preferences available for editing. Leave them out of the math at home.
  const d=noTravel ? {...plan.duration,travel:0,coffee:0,park:0,walk:0} : plan.duration
  if (plan.restricted && check==='') throw Error('Confirm the check-in deadline before viewing your timeline. Enter the minutes before the start, or 0 if the deadline is the start time.')
  if (!date || !time || !zone) throw Error('Enter the date, start time and time zone to see the schedule.')
  const start = resolveLocal(date,time,zone)
  const deadline = start-minutes(check === '' ? 0 : check,'Check-in')
  const desk = deadline-minutes(d.early,'Early arrival')
  const parked = desk-minutes(d.walk,'Walking')
  const arrival = parked-minutes(d.park,'Parking')
  const coffee = d.coffee===undefined ? 0 : d.coffee
  const depart = arrival-minutes(d.travel,'Travel')-minutes(coffee,'Coffee stop')
  const ready = depart-minutes(d.buffer,'Buffer')
  const preparation = ready-minutes(d.prep,'Preparation')
  const wake = preparation-minutes(d.routine,'Morning routine')
  const night = resolveLocal(shiftDay(localParts(wake,zone).date,-1),'20:00',zone)
  const steps = [
    [night,'Night before',noTravel?'Review your checklist':'Pack and review directions'],
    [wake,noTravel?'Start getting ready':'Wake up',d.routine+(noTravel?' min to prepare':' min morning routine')],
    d.prep && [preparation,'Final prep',d.prep+' min to get ready'],
    [ready,noTravel?'Finish prep':'Be ready',d.buffer+(noTravel?' min buffer':' min buffer before leaving')],
    noTravel ? [depart,'Be ready',d.early+' min ahead of the deadline'] : [depart,'Leave',d.travel+' min travel estimate'+(coffee?' + '+coffee+' min coffee stop':'')],
    !noTravel && [arrival,'Arrive',d.park+' min to park'],
    d.walk && [parked,'Walk inside',d.walk+' min to the desk'],
    !noTravel && d.early && [desk,'At the desk',d.early+' min before the deadline'],
    check && [deadline,noTravel?'Ready deadline':'Check in by',check+' min before the start'],
    [start,plan.title || 'Commitment','Scheduled start']
  ].filter(Boolean)
  return {night,wake,preparation,ready,depart,arrival,parked,desk,deadline,start,steps}
}

export function recovery(timeline, delay, leaving = false) {
  if (!Number.isInteger(delay) || (!leaving && (delay<0 || delay>1440)) || Math.abs(delay)>52560000) throw Error('Enter a whole number of minutes.')
  const {ready,depart,desk,deadline} = timeline
  const buffer = (depart-ready)/minute
  const shift = leaving ? delay : Math.max(0,delay-buffer)
  const remaining = (deadline-desk)/minute - shift
  return {
    depart: depart + shift*minute, desk: desk + shift*minute, remaining,
    bufferUsed: leaving ? Math.min(buffer,Math.max(0,buffer+delay)) : Math.min(delay,buffer),
    safe: remaining+(leaving ? 0 : Math.max(0,buffer-delay)),
    earlyUsed: Math.min((deadline-desk)/minute,Math.max(0,shift))
  }
}

export function conflicts(plan, others) {
  const a = schedule(plan)
  return others.filter(other=>{
    if (other.id === plan.id && plan.id) return false
    const b = schedule(other)
    return a.wake <= b.start && b.wake <= a.start
  })
}

// Commas in a quantity or parenthetical explanation belong to the item.
export function bringItems({documents}) {
  const items = []
  let depth = 0
  let start = 0
  for (let i=0; i<=documents.length; i++) {
    const c = documents[i]
    if (c==='(' || c==='[') depth++
    if (c===')' || c===']') depth = Math.max(0,depth-1)
    const groupedNumber = c===',' && /\d/.test(documents[i-1]) && /^\d{3}\b/.test(documents.slice(i+1,i+5))
    if (i===documents.length || (!depth && !groupedNumber && /[,;\n]/.test(c))) {
      const item = documents.slice(start,i).trim()
      if (item) items.push(['bring'+items.length,item])
      start = i+1
    }
  }
  return items
}

export function packingList(plan) {
  const items = plan.noTravel ? [['setup','Check your workspace and materials']] : [['route','Review the route and entrance']]
  const split = (value,kind,prefix) => value.split(/[,;\n]+/).map(s=>s.trim()).filter(Boolean)
    .forEach((s,i)=>items.push([kind+i,prefix+s]))
  if (plan.preparation) split(plan.preparation,'prep','Prepare · ')
  if (plan.documents) for (const [key,label] of bringItems(plan)) items.push([key,(plan.noTravel?'Have ready · ':'Pack · ')+label])
  if (plan.notes) items.push(['notes',plan.notes])
  return items
}

export function mapsURL(provider, destination) {
  const base = provider==='apple' ? 'https://maps.apple.com/?daddr=' : 'https://www.google.com/maps/dir/?api=1&destination='
  return base + encodeURIComponent(destination)
}

function calendarText(value) {
  return value.replaceAll('\\','\\\\').replace(/\r\n?|\n/g,'\\n').replace(/[,;]/g,'\\$&')
}
function stamp(epoch) {
  return new Date(epoch).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'')
}
function foldLine(line) {
  let folded = ''
  let bytes = 0
  const encoder = new TextEncoder()
  for (const c of line) {
    const n = encoder.encode(c).length
    if (bytes+n>75) {folded+='\r\n '; bytes=1}
    folded+=c
    bytes+=n
  }
  return folded
}
export function exportCalendar(plan, now=Date.now()) {
  const {start,steps} = schedule(plan)
  const alarms = new Set()
  const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Be Ready//Planner//EN','BEGIN:VEVENT',
    'UID:'+calendarText(plan.id)+'@be-ready.local','SEQUENCE:'+Number(plan.revision),'DTSTAMP:'+stamp(now),
    'DTSTART:'+stamp(start),'SUMMARY:'+calendarText(plan.title)]
  if (!plan.noTravel) lines.push('LOCATION:'+calendarText(plan.place))
  for (const [epoch,label] of steps) {
    if (epoch<=now || epoch>=start || alarms.has(epoch)) continue
    alarms.add(epoch)
    lines.push('BEGIN:VALARM','ACTION:DISPLAY','TRIGGER;VALUE=DATE-TIME:'+stamp(epoch),
      'DESCRIPTION:'+calendarText('Be Ready · '+label),'END:VALARM')
  }
  return [...lines,'END:VEVENT','END:VCALENDAR',''].map(foldLine).join('\r\n')
}
