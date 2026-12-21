// Epoch-ms bounds and whole-minute window bounds.
const M = 60000;
const MAX_DATE = 8640000000000000;
const fail = () => { throw new RangeError('invalid arrival or windows'); };
const isEpoch = (x) => Number.isSafeInteger(x) && Math.abs(x) <= MAX_DATE;

export function arriveBy(arrival, windows) {
  if (!isEpoch(arrival) || !Array.isArray(windows) || windows.length < 1 || windows.length > 96) fail();
  let best = null;
  let prevTo = -Infinity;
  for (let i = 0; i < windows.length; i++) {
    const w = windows[i];
    if (w === null || typeof w !== 'object' || Array.isArray(w)) fail();
    const { from, to, minutes } = w;
    if (!isEpoch(from) || !isEpoch(to) || from >= to || from % M !== 0 || to % M !== 0 ||
        !Number.isInteger(minutes) || minutes < 1 || minutes > 1440 || from < prevTo) fail();
    prevTo = to;
    const travel = minutes * M;
    // Latest whole-minute departure in [from, to) that can land by arrival.
    const depart = Math.min(to - M, Math.floor((arrival - travel) / M) * M);
    if (depart < from) continue;
    const arrive = depart + travel;
    if (!isEpoch(arrive)) fail();
    const spare = Math.floor((arrival - arrive) / M);
    if (!best || depart > best.depart) best = { depart, minutes, arrive, spare };
  }
  return best;
}