const MIN_YEAR = 2020;
const MAX_YEAR = 2100;
const HOUR_MS = 60 * 60 * 1000;
const GRID_STEP_MS = 2 * HOUR_MS;
const GRID_RADIUS_STEPS = 9; // +/-18 hours
const NEIGHBOR_PROBE_MS = 18 * HOUR_MS;
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const formatterCache = new Map();

function getFormatter(zone) {
  if (typeof zone !== 'string' || zone.length === 0 || zone.trim() !== zone) {
    throw new RangeError(`Unknown or unsupported IANA time zone "${String(zone)}".`);
  }
  if (/^[+-]/.test(zone) || zone === 'Z') {
    throw new RangeError(`Unknown or unsupported IANA time zone "${zone}".`);
  }

  let formatter = formatterCache.get(zone);
  if (formatter !== undefined) {
    return formatter;
  }

  try {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      calendar: 'gregory',
      numberingSystem: 'latn',
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  } catch {
    throw new RangeError(`Unknown or unsupported IANA time zone "${zone}".`);
  }

  formatterCache.set(zone, formatter);
  return formatter;
}

function makeUtcMs(year, month, day, hour, minute, second) {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(hour, minute, second, 0);
  return date.getTime();
}

function partsAt(epochMs, formatter) {
  let parts;
  try {
    parts = formatter.formatToParts(epochMs);
  } catch {
    throw new RangeError(`Epoch milliseconds ${String(epochMs)} is outside the supported date range.`);
  }

  let year;
  let month;
  let day;
  let hour;
  let minute;
  let second;

  for (const part of parts) {
    switch (part.type) {
      case 'year':
        year = Number(part.value);
        break;
      case 'month':
        month = Number(part.value);
        break;
      case 'day':
        day = Number(part.value);
        break;
      case 'hour':
        hour = Number(part.value);
        break;
      case 'minute':
        minute = Number(part.value);
        break;
      case 'second':
        second = Number(part.value);
        break;
      default:
        break;
    }
  }

  if (hour === 24) {
    hour = 0;
  }

  if (
    !Number.isFinite(year) ||
    !Number.isFinite(month) ||
    !Number.isFinite(day) ||
    !Number.isFinite(hour) ||
    !Number.isFinite(minute) ||
    !Number.isFinite(second)
  ) {
    throw new Error('Unable to read Gregorian date/time parts from Intl.DateTimeFormat.');
  }

  return { year, month, day, hour, minute, second };
}

function offsetMsAt(epochMs, formatter) {
  const parts = partsAt(epochMs, formatter);
  const localWallMs = makeUtcMs(
    parts.year,
    parts.month,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second
  );
  const epochWholeSecondMs = Math.floor(epochMs / 1000) * 1000;
  return localWallMs - epochWholeSecondMs;
}

function matchesWall(epochMs, target, formatter) {
  const parts = partsAt(epochMs, formatter);
  return (
    parts.year === target.year &&
    parts.month === target.month &&
    parts.day === target.day &&
    parts.hour === target.hour &&
    parts.minute === target.minute &&
    parts.second === 0
  );
}

function daysInMonth(year, month) {
  if (month === 2) {
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    return leap ? 29 : 28;
  }
  return DAYS_IN_MONTH[month - 1];
}

function parseDate(date) {
  if (typeof date !== 'string') {
    throw new RangeError(`Invalid date "${String(date)}": expected strict YYYY-MM-DD.`);
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (match === null) {
    throw new RangeError(`Invalid date "${date}": expected strict YYYY-MM-DD.`);
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (year < MIN_YEAR || year > MAX_YEAR) {
    throw new RangeError(
      `Invalid date "${date}": supported year range is ${MIN_YEAR}-${MAX_YEAR}.`
    );
  }
  if (month < 1 || month > 12) {
    throw new RangeError(`Invalid date "${date}": month must be 01-12.`);
  }
  if (day < 1 || day > daysInMonth(year, month)) {
    throw new RangeError(`Invalid date "${date}": day does not exist in that month.`);
  }

  return { year, month, day };
}

function parseTime(time) {
  if (typeof time !== 'string') {
    throw new RangeError(`Invalid time "${String(time)}": expected strict 24-hour HH:mm.`);
  }

  const match = /^(\d{2}):(\d{2})$/.exec(time);
  if (match === null) {
    throw new RangeError(`Invalid time "${time}": expected strict 24-hour HH:mm.`);
  }

  const hour = Number(match[1]);
  const minute = Number(match[2]);

  if (hour > 23 || minute > 59) {
    throw new RangeError(`Invalid time "${time}": hours must be 00-23 and minutes 00-59.`);
  }

  return { hour, minute };
}

export function resolveLocal(date, time, zone) {
  const parsedDate = parseDate(date);
  const parsedTime = parseTime(time);
  const formatter = getFormatter(zone);

  const wallMs = makeUtcMs(
    parsedDate.year,
    parsedDate.month,
    parsedDate.day,
    parsedTime.hour,
    parsedTime.minute,
    0
  );

  const target = {
    year: parsedDate.year,
    month: parsedDate.month,
    day: parsedDate.day,
    hour: parsedTime.hour,
    minute: parsedTime.minute
  };

  // All offset samples are explicit to the requested zone; the device zone is never used.
  const initialOffset = offsetMsAt(wallMs, formatter);
  const initialCandidate = wallMs - initialOffset;

  if (matchesWall(initialCandidate, target, formatter)) {
    const beforeOffset = offsetMsAt(initialCandidate - NEIGHBOR_PROBE_MS, formatter);
    const afterOffset = offsetMsAt(initialCandidate + NEIGHBOR_PROBE_MS, formatter);

    // Unchanged offsets across the probe span mean no fall-back twin can exist nearby.
    if (beforeOffset === initialOffset && afterOffset === initialOffset) {
      return initialCandidate;
    }
  }

  // Bounded fallback: sample a fixed +/-18 hour window around the wall instant.
  // Modern IANA offsets lie within this window, so every regime that can hold
  // an exact candidate is represented by at least one sample.
  const offsets = new Set();
  const addOffsetAt = (epochMs) => {
    offsets.add(offsetMsAt(epochMs, formatter));
  };

  for (let step = -GRID_RADIUS_STEPS; step <= GRID_RADIUS_STEPS; step += 1) {
    addOffsetAt(wallMs + step * GRID_STEP_MS);
  }
  addOffsetAt(initialCandidate);
  addOffsetAt(initialCandidate - NEIGHBOR_PROBE_MS);
  addOffsetAt(initialCandidate + NEIGHBOR_PROBE_MS);

  // One bounded refinement pass at the epochs implied by the sampled offsets.
  for (const offset of [...offsets]) {
    addOffsetAt(wallMs - offset);
  }

  const solutions = new Set();
  for (const offset of offsets) {
    const candidate = wallMs - offset;

    // Invariant: a candidate is valid only if formatting it back reproduces
    // the exact requested wall date and time (with zero seconds).
    if (matchesWall(candidate, target, formatter)) {
      solutions.add(candidate);
    }
  }

  if (solutions.size === 1) {
    return solutions.values().next().value;
  }

  // Invariant: zero exact candidates is a spring-forward gap; more than one is
  // a fall-back repetition. They must be reported distinctly.
  if (solutions.size > 1) {
    throw new RangeError(
      `Ambiguous local time ${date} ${time} in ${zone}: this wall time is ambiguous because the clock falls back and occurs twice.`
    );
  }

  throw new RangeError(
    `Nonexistent local time ${date} ${time} in ${zone}: this wall time does not exist because the clock springs forward and skips it.`
  );
}

export function localParts(epochMs, zone) {
  if (typeof epochMs !== 'number' || !Number.isFinite(epochMs)) {
    throw new RangeError(
      `Invalid epoch milliseconds "${String(epochMs)}": expected a finite number.`
    );
  }

  const formatter = getFormatter(zone);
  const parts = partsAt(epochMs, formatter);

  const date = `${String(parts.year).padStart(4, '0')}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
  const time = `${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`;

  return { date, time };
}
