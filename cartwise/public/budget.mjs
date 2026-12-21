export function allocate(groups, budgetCents) {
  if (!Array.isArray(groups) || groups.length > 8) {
    throw new TypeError("Expected an array of at most 8 recipient groups");
  }
  if (!Number.isSafeInteger(budgetCents) || budgetCents < 0) {
    throw new TypeError("Budget must be a nonnegative safe integer");
  }

  const ids = new Map();
  const catalog = [];
  for (const group of groups) {
    if (!Array.isArray(group)) throw new TypeError("Expected a recipient array");

    const offers = [];
    for (const offer of group) {
      if (offer === null || typeof offer !== "object" || Array.isArray(offer)) {
        throw new TypeError("Invalid gift offer");
      }
      const { id, cents, score } = offer;
      if (
        typeof id !== "string" ||
        !Number.isSafeInteger(cents) ||
        cents < 0 ||
        !Number.isInteger(score)
      ) {
        throw new TypeError("Invalid gift offer");
      }
      if (!ids.has(id)) {
        if (ids.size === 16) throw new RangeError("Expected at most 16 distinct gifts");
        ids.set(id, 1 << ids.size);
      }
      if (cents <= budgetCents) {
        offers.push({ offer, bit: ids.get(id), cents, score: BigInt(score) });
      }
    }
    catalog.push(offers);
  }

  // Forget used IDs once no remaining recipient can pick them.
  const remaining = Array(catalog.length + 1).fill(0);
  for (let i = catalog.length - 1; i >= 0; i--) {
    remaining[i] = remaining[i + 1];
    for (const { bit } of catalog[i]) remaining[i] |= bit;
  }

  function compareValue(a, b) {
    return b.count - a.count || (a.score > b.score ? -1 : a.score < b.score ? 1 : 0);
  }

  const start = { total: 0, count: 0, score: 0n, pick: null, prev: null };
  let states = new Map([[0, [start]]]);

  for (let i = 0; i < catalog.length; i++) {
    const next = new Map();
    const live = remaining[i + 1];

    function add(mask, state) {
      const bucket = next.get(mask);
      if (bucket) bucket.push(state);
      else next.set(mask, [state]);
    }

    for (const [mask, frontier] of states) {
      for (const prev of frontier) {
        const { total, count, score } = prev;
        add(mask & live, { total, count, score, pick: null, prev });

        for (const gift of catalog[i]) {
          if ((mask & gift.bit) || gift.cents > budgetCents - total) continue;
          add((mask | gift.bit) & live, {
            total: total + gift.cents,
            count: count + 1,
            score: score + gift.score,
            pick: gift.offer,
            prev,
          });
        }
      }
    }

    // At the same live mask, a cheaper state with equal or better value dominates.
    // Stable sorting keeps the first generated state on an exact tie.
    for (const frontier of next.values()) {
      frontier.sort((a, b) => a.total - b.total || compareValue(a, b));
      let kept = 0;
      for (const state of frontier) {
        if (kept === 0 || compareValue(state, frontier[kept - 1]) < 0) {
          frontier[kept++] = state;
        }
      }
      frontier.length = kept;
    }
    states = next;
  }

  // The final frontier has only mask zero and strictly improves with spend.
  const finalists = states.get(0);
  const best = finalists[finalists.length - 1];
  const picks = Array(catalog.length);
  for (let i = picks.length - 1, state = best; i >= 0; i--, state = state.prev) {
    picks[i] = state.pick;
  }

  // Use a Number when it can represent the exact sum, otherwise retain the BigInt.
  const score = Number(best.score);
  return {
    picks,
    total: best.total,
    count: best.count,
    score: Number.isFinite(score) && BigInt(score) === best.score ? score : best.score,
  };
}
