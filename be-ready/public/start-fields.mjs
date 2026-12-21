// Validate the entire labeled start. A second value for any component requires review.
const LABEL = /^[ \t]*(when|date|start[ \t]+date|appointment[ \t]+date|event[ \t]+date|time[ \t-]*zone|zone|time|(?:event|appointment|start)[ \t]+time|start)[ \t]*[:–-]/i;
const MONTHS = "january february march april may june july august september october november december".split(" ");
const ISO = /^(\d{4})-(\d{2})-(\d{2})(?=$|[ \t,])/;
const MONTH_FIRST = /^([a-z]{3,9}\.?)[ \t]+(\d{1,2})(?:(?:[ \t]*,[ \t]*|[ \t]+)(\d{4}))?(?=$|[ \t,])/i;
const DAY_FIRST = /^(\d{1,2})[ \t]+([a-z]{3,9}\.?)(?:[ \t]+(\d{4}))?(?=$|[ \t,])/i;
const CLOCK = /^(?:(?:0?[1-9]|1[0-2])(?::[0-5]\d)?[ \t]*(?:[ap]\.m\.|[ap]m)|(?:[01]\d|2[0-3]):[0-5]\d)(?=$|[ \t])/i;
const ARRIVAL = /,[ \t]*(?:please[ \t]+)?(?:arrive|check[ \t-]+in|arrival)[ \t]+(?:by|at)[ \t]+/i;

function readDate(value) {
  let m = ISO.exec(value), year, month, day;
  if (m) {
    [, year, month, day] = m;
    month = Number(month);
  } else {
    let name;
    if ((m = MONTH_FIRST.exec(value))) [, name, day, year] = m;
    else if ((m = DAY_FIRST.exec(value))) [, day, name, year] = m;
    else return "";
    name = name.toLowerCase().replace(/\.$/, "");
    month = 1 + MONTHS.findIndex(s =>
      name === s || name === s.slice(0, 3) || (s === "september" && name === "sept"));
  }
  const y = Number(year ?? 2000), d = Number(day);
  const leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return y > 0 && month >= 1 && month <= 12 && d >= 1 && d <= days[month - 1] ? m[0] : "";
}

export function validZone(zone) {
  if (/^(?:ET|CT|MT|PT|UTC|GMT|(?:Mountain|Pacific|Central|Eastern) Time)$/i.test(zone)) return true;
  if (!zone.includes("/") || zone.length > 128 || /^(?:UTC|GMT)[+-]/i.test(zone) ||
      !/^[a-z][a-z0-9_+-]*(?:\/[a-z0-9_+-]+)*$/i.test(zone)) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

function readClock(value) {
  const time = CLOCK.exec(value)?.[0];
  if (!time) return null;
  const zone = value.slice(time.length).trim();
  return !zone || validZone(zone) ? { time, zone } : null;
}

function readStart(value) {
  const date = readDate(value);
  if (!date) return readClock(value);
  const tail = value.slice(date.length);
  if (!tail) return { date };
  const separator = /^(?:[ \t]*,[ \t]*|[ \t]+(?:at[ \t]+)?)/i.exec(tail);
  const clock = separator && readClock(tail.slice(separator[0].length));
  return clock ? { date, ...clock } : null;
}

export function startFields(text, calendar = false) {
  const empty = () => ({ ambiguous: false, date: "", time: "", zone: "" });
  const fail = () => ({ ...empty(), ambiguous: true });
  const result = empty(), seen = new Set();

  text = text.replace(/(\d)(?:st|nd|rd|th)\b/gi, "$1");
  for (const line of text.split(/\r\n|\n|\r/)) {
    const match = LABEL.exec(line);
    if (!match) continue;
    const label = match[1].toLowerCase().replace(/[ \t-]+/g, " ");
    if (calendar || seen.has(label)) return fail();
    seen.add(label);
    let value = line.slice(match[0].length).trim(), fields;
    if (label === "when") {
      const arrival = ARRIVAL.exec(value);
      if (arrival) {
        const instruction = value.slice(arrival.index + arrival[0].length);
        if (!readClock(instruction) &&
            !(instruction.endsWith(".") && readClock(instruction.slice(0, -1)))) return fail();
        value = value.slice(0, arrival.index).trimEnd();
      }
    }
    if (label === "zone" || label === "timezone" || label === "time zone") {
      fields = validZone(value) ? { zone: value } : null;
    } else if (label.endsWith("date")) {
      fields = value && readDate(value) === value ? { date: value } : null;
    } else if (label === "time" || label.endsWith(" time")) {
      fields = readClock(value);
    } else {
      fields = readStart(value);
    }
    if (!fields) return fail();
    for (const [key, raw] of Object.entries(fields)) {
      if (!raw) continue;
      if (result[key]) return fail();
      result[key] = raw;
    }
  }
  return result;
}

// A detached qualifier can change a check-in by a full day or several hours.
// Primary labels have already passed the complete-field parser above.
const months = 'Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?';
const weekdays = 'Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday';
const day = '(\\d{1,2})(?:st|nd|rd|th)?';
const dateCue = new RegExp(`\\b(?:(\\d{4})-(\\d{1,2})-(\\d{1,2})|(\\d{1,2})[/-](\\d{1,2})(?:[/-](\\d{4}|\\d{2}))?|(${months})\\.?[ \\t]{1,8}${day}(?:[, \\t]{1,8}(\\d{4}))?|${day}[ \\t]{1,8}(${months})\\.?(?:[, \\t]{1,8}(\\d{4}))?|((?:(?:next|last|this)[ \\t]{1,8})?(?:${weekdays})|today|tomorrow|yesterday))\\b`, 'i');
const detachedZone = /\b(?:UTC|GMT|[EMCP][DS]?T|C(?:E|ES)T|E(?:E|ES)T|IST|BST|JST|HST|AK[SD]T|A[EC][SD]T|(?:time[ -]?)?zone|tz(?:id)?|(?:eastern|central|mountain|pacific)|(?:local|standard|daylight)\s+(?:standard\s+|daylight\s+)?time|[a-z_]+\/[a-z_]+)\b/i
const dottedOrCompact = /(?:^|\s|\()(?:(?:[EMCP]\.[DS]?\.?T\.?|U\.T\.C\.?|G\.M\.T\.?)(?=\s|$|\))|(?:[01]?\d|2[0-3])(?:h|[.])\d{2}\b)/i
const arrivalClock = /\b(?:\d{1,2}:\d{2}(?:\s*[ap]m)?|\d{1,2}\s*[ap]m)\b/i
const standaloneZone = /^[\s(\[{"'*-]*(?:[A-Z]{2,5}|[+-]\d{1,4})\s*[\])}"'.!]*$/
const arrivalDate = /\b(?:date|day|tonight|tomorrow|yesterday|eve|tonite)\b/i
const clockEnd = /(?:\d{1,2}:\d{2}(?:\s*[ap]m)?|\d{1,2}\s*[ap]m)\s*(?:[\[(]?[a-z_]+(?:[ /][a-z_]+){0,2}[)\]]?)?$/i
const labeledDetail = /^(?:subject|title|appointment|event|where|location|room|floor|suite|entrance|contact|address|parking|bring|what to bring|documents|prepare|notes|special prep notes|check[ -]?in(?: instructions| details)?|arrival instructions)\s*[:–-]/i

export function uncertainContext(text) {
  let afterClock = false
  for (const raw of text.split(/[.!;](?:\s+|$)|[\r\n\u2028\u2029]/)) {
    const line=raw.trim()
    if (!line) continue
    if (LABEL.test(line)) {
      afterClock=clockEnd.test(line)
      continue
    }
    const check=/\b(?:arriv(?:e|al|ing)|check[ -]?in|be there|sign[ -]?in|report)\b/i.test(line)
    if (dateCue.test(line) || (check && arrivalDate.test(line))) return true
    if (!check && afterClock && !labeledDetail.test(line)) return true
    // Only a complete clock instruction can own a zone. Its entire suffix
    // must still pass readLead and checkedLead. A mention of check-in alone
    // cannot exempt a qualifier in another sentence or calendar property.
    const address = /^(?:where|address|location|destination|venue)\s*[:–-]/i.test(line)
    const detail = address && !check ? line.replace(/,\s*(?:CT|MT)(?:\s+\d{5}(?:-\d{4})?)?$/i,'') : line
    if (!(check && arrivalClock.test(line)) &&
        (detachedZone.test(detail) || standaloneZone.test(detail) || dottedOrCompact.test(detail))) return true
    afterClock=clockEnd.test(line)
  }
  return false
}
