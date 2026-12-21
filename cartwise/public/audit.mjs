export function auditBasket({people, picks, budget, extras = 0}) {
  const bad = () => { throw new TypeError('malformed input'); };
  const cents = (x) => Number.isSafeInteger(x) && x >= 0;
  if (!Array.isArray(people) || !Array.isArray(picks) ||
      people.length !== picks.length || !cents(budget) || !cents(extras)) bad();
  for (let i = 0; i < people.length; i++) {
    const p = people[i], pick = picks[i];
    if (!p || typeof p !== 'object' || Array.isArray(p) ||
        typeof p.name !== 'string' || !cents(p.cap) ||
        (p.lock !== null && typeof p.lock !== 'string')) bad();
    if (pick === null) continue;
    if (!pick || typeof pick !== 'object' || Array.isArray(pick) ||
        typeof pick.id !== 'string' || !pick.id || pick.id === 'skip' || !cents(pick.cents) ||
        typeof pick.score !== 'number' || !Number.isFinite(pick.score) ||
        !Array.isArray(pick.reasons) ||
        ![...pick.reasons].every((r) => typeof r === 'string')) bad();
  }
  const issues = [];
  const add = (index, code) => issues.push({ index, code });
  const seen = new Set();
  let total = extras;
  for (let i = 0; i < people.length; i++) {
    const p = people[i], pick = picks[i];
    if (pick === null) {
      if (p.lock === 'skip') continue;
      add(i, 'missing');
      if (p.lock !== null) add(i, 'held');
      continue;
    }
    if (p.lock !== null && pick.id !== p.lock) add(i, 'held');
    if (seen.has(pick.id)) add(i, 'duplicate');
    else seen.add(pick.id);
    if (pick.cents > p.cap) add(i, 'personal');
    if (pick.reasons.length > 0) add(i, 'excluded');
    if (pick.score <= 0) add(i, 'weak');
    total += pick.cents;
    if (!Number.isSafeInteger(total)) throw new RangeError('overflow');
  }
  if (total > budget) add(-1, 'over');
  return { total, remaining: budget - total, issues };
}
