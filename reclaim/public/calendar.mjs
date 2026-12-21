export function checkCalendar(date, uid, now = new Date()) {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new TypeError("Invalid date");
  const [y, m, d] = date.split("-").map(Number);
  if (y < 2000 || y > 2100) throw new RangeError("Invalid date");
  const start = new Date(Date.UTC(y, m - 1, d));
  if (start.getUTCFullYear() !== y || start.getUTCMonth() !== m - 1 || start.getUTCDate() !== d) throw new RangeError("Invalid date");
  if (typeof uid !== "string" || !/^[0-9a-f]{32}$/.test(uid)) throw new TypeError("Invalid uid");
  let t;
  try { t = Date.prototype.getTime.call(now); } catch { throw new TypeError("Invalid now"); }
  if (!Number.isFinite(t)) throw new TypeError("Invalid now");
  const n = new Date(t);
  if (n.getUTCFullYear() < 0 || n.getUTCFullYear() > 9999) throw new RangeError("Invalid now");
  const p = (v, l = 2) => String(v).padStart(l, "0");
  const ymd = (v) => `${p(v.getUTCFullYear(), 4)}${p(v.getUTCMonth() + 1)}${p(v.getUTCDate())}`;
  const stamp = `${p(n.getUTCFullYear(), 4)}${p(n.getUTCMonth() + 1)}${p(n.getUTCDate())}T${p(n.getUTCHours())}${p(n.getUTCMinutes())}${p(n.getUTCSeconds())}Z`;
  const end = new Date(Date.UTC(y, m - 1, d + 1));
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Reclaim//Calendar//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${uid}@reclaim.invalid`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${ymd(start)}`,
    `DTEND;VALUE=DATE:${ymd(end)}`,
    "SUMMARY:Review a follow-up",
    "DESCRIPTION:Check your records",
    "CLASS:PRIVATE",
    "TRANSP:TRANSPARENT",
    "END:VEVENT",
    "END:VCALENDAR"
  ].join("\r\n") + "\r\n";
}
