import test from "node:test";
import assert from "node:assert/strict";
import { allocate } from "../public/budget.mjs";

const TIMEOUT = 5_000;

function gift(id, cents, score) {
  return { id, cents, score };
}

function freezeCatalog(groups) {
  return Object.freeze(
    groups.map((group) => Object.freeze(group.map(Object.freeze))),
  );
}

// Enumerate every assignment without pruning or allocator-specific state.
function oracle(groups, budget) {
  let best = null;
  const used = new Set();

  function visit(index, count, score, total) {
    if (index === groups.length) {
      if (
        best === null ||
        count > best.count ||
        (count === best.count && score > best.score) ||
        (count === best.count && score === best.score && total < best.total)
      ) {
        best = { count, score, total };
      }
      return;
    }

    visit(index + 1, count, score, total);
    for (const offer of groups[index]) {
      if (used.has(offer.id) || offer.cents > budget - total) continue;
      used.add(offer.id);
      visit(
        index + 1,
        count + 1,
        score + BigInt(offer.score),
        total + offer.cents,
      );
      used.delete(offer.id);
    }
  }

  visit(0, 0, 0n, 0);
  return best;
}

function verify(groups, budget, expected = oracle(groups, budget)) {
  const result = allocate(groups, budget);
  assert.ok(Array.isArray(result.picks));
  assert.equal(result.picks.length, groups.length);

  const used = new Set();
  let count = 0;
  let total = 0;
  let score = 0n;

  for (let index = 0; index < groups.length; index++) {
    const pick = result.picks[index];
    if (pick === null) continue;

    assert.ok(groups[index].includes(pick), `Foreign pick at group ${index}`);
    assert.ok(!used.has(pick.id), `Duplicate selected ID: ${pick.id}`);
    assert.ok(pick.cents <= budget - total, "Budget exceeded");
    used.add(pick.id);
    count++;
    total += pick.cents;
    score += BigInt(pick.score);
  }

  assert.equal(result.count, count);
  assert.equal(result.total, total);

  const numericScore = Number(score);
  const expectedScore =
    Number.isFinite(numericScore) && BigInt(numericScore) === score
      ? numericScore
      : score;
  assert.equal(result.score, expectedScore);
  assert.deepEqual({ count, score, total }, expected);
  return result;
}

test("coverage outranks score, including negative scores", { timeout: TIMEOUT }, () => {
  const groups = freezeCatalog([
    [gift("premium", 10, 1_000), gift("basic", 5, -100)],
    [gift("other", 5, -100)],
  ]);
  const result = verify(groups, 10, { count: 2, score: -200n, total: 10 });
  assert.deepEqual(result.picks, [groups[0][1], groups[1][0]]);
});

test("score outranks spend at equal coverage", { timeout: TIMEOUT }, () => {
  const groups = freezeCatalog([
    [gift("cheap", 1, 9), gift("better", 9, 10)],
    [gift("other", 1, 0)],
  ]);
  const result = verify(groups, 10, { count: 2, score: 10n, total: 10 });
  assert.strictEqual(result.picks[0], groups[0][1]);
});

test("minimum spend breaks equal coverage and score", { timeout: TIMEOUT }, () => {
  const groups = freezeCatalog([
    [gift("expensive", 8, 7), gift("cheap", 2, 7)],
    [gift("other", 1, 3)],
  ]);
  const result = verify(groups, 9, { count: 2, score: 10n, total: 3 });
  assert.strictEqual(result.picks[0], groups[0][1]);
});

test("shared IDs require globally optimal assignment", { timeout: TIMEOUT }, () => {
  const groups = freezeCatalog([
    [gift("shared", 1, 100), gift("alternative", 1, 1)],
    [gift("shared", 1, 99)],
  ]);
  const result = verify(groups, 2, { count: 2, score: 100n, total: 2 });
  assert.deepEqual(result.picks, [groups[0][1], groups[1][0]]);
});

test("duplicates within and across groups remain distinct offers but one gift", {
  timeout: TIMEOUT,
}, () => {
  const groups = freezeCatalog([
    [
      gift("shared", 4, 2),
      gift("shared", 1, 3),
      gift("shared", 1, 3),
    ],
    [gift("shared", 0, 100)],
    [gift("independent", 1, -1)],
  ]);
  const result = verify(groups, 2, { count: 2, score: 99n, total: 1 });
  assert.deepEqual(result.picks, [null, groups[1][0], groups[2][0]]);
});

test("exact budget boundaries and safe-integer spending", { timeout: TIMEOUT }, () => {
  const groups = freezeCatalog([
    [gift("a", 4, 1)],
    [gift("b", 6, 1)],
  ]);
  verify(groups, 10, { count: 2, score: 2n, total: 10 });
  verify(groups, 9, { count: 1, score: 1n, total: 4 });

  const maximum = Number.MAX_SAFE_INTEGER;
  const large = freezeCatalog([
    [gift("large", maximum - 1, 1)],
    [gift("small", 1, 1)],
  ]);
  verify(large, maximum, { count: 2, score: 2n, total: maximum });
  verify(large, maximum - 1, { count: 1, score: 1n, total: 1 });

  verify(
    freezeCatalog([
      [gift("a", maximum, 2)],
      [gift("b", maximum, 1)],
    ]),
    maximum,
    { count: 1, score: 2n, total: maximum },
  );
});

test("empty, impossible, partial, and zero-cost allocations", { timeout: TIMEOUT }, () => {
  verify(freezeCatalog([]), 0, { count: 0, score: 0n, total: 0 });
  verify(freezeCatalog([[], []]), 100, { count: 0, score: 0n, total: 0 });
  verify(
    freezeCatalog([[gift("a", 1, 10)], [gift("b", 2, 20)]]),
    0,
    { count: 0, score: 0n, total: 0 },
  );
  verify(
    freezeCatalog([[], [gift("free", 0, -5)], [gift("costly", 1, 100)]]),
    0,
    { count: 1, score: -5n, total: 0 },
  );
});

test("exact ties are repeatable and retain the first equivalent offer", {
  timeout: TIMEOUT,
}, () => {
  const groups = freezeCatalog([
    [gift("same", 1, 2), gift("same", 1, 2), gift("different", 1, 2)],
  ]);
  const first = verify(groups, 1);
  assert.strictEqual(first.picks[0], groups[0][0]);
  assert.strictEqual(verify(groups, 1).picks[0], first.picks[0]);

  const shared = freezeCatalog([
    [gift("shared", 1, 2)],
    [gift("shared", 1, 2)],
  ]);
  const baseline = verify(shared, 1);
  for (let repetition = 0; repetition < 5; repetition++) {
    const again = verify(shared, 1);
    again.picks.forEach((pick, index) => {
      assert.strictEqual(pick, baseline.picks[index]);
    });
  }
});

test("score sums preserve exact integers and select the correct representation", {
  timeout: TIMEOUT,
}, () => {
  const large = 2 ** 53;

  verify(
    freezeCatalog([[gift("a", 0, large)], [gift("b", 0, 1)]]),
    0,
    { count: 2, score: BigInt(large) + 1n, total: 0 },
  );
  verify(
    freezeCatalog([[gift("a", 0, large)], [gift("b", 0, large)]]),
    0,
    { count: 2, score: BigInt(large) * 2n, total: 0 },
  );
  verify(
    freezeCatalog([
      [gift("rounded-down", 0, 0), gift("better", 0, 1)],
      [gift("large", 0, large)],
    ]),
    0,
    { count: 2, score: BigInt(large) + 1n, total: 0 },
  );
  verify(
    freezeCatalog([[gift("positive", 0, large)], [gift("negative", 0, -large)]]),
    0,
    { count: 2, score: 0n, total: 0 },
  );
});

test("accepts exactly eight groups and sixteen distinct IDs", { timeout: TIMEOUT }, () => {
  const groups = freezeCatalog(
    Array.from({ length: 8 }, (_, index) => [
      gift(`a${index}`, 0, 1),
      gift(`b${index}`, 0, 0),
    ]),
  );
  verify(groups, 0, { count: 8, score: 8n, total: 0 });
});

test("rejects invalid containers, budgets, and offers", { timeout: TIMEOUT }, () => {
  for (const groups of [undefined, null, {}, "groups", new Array(9).fill([])]) {
    assert.throws(() => allocate(groups, 0), TypeError);
  }
  for (const group of [null, {}, "group", 1, undefined]) {
    assert.throws(() => allocate([group], 0), TypeError);
  }
  for (const budget of [
    undefined, null, "1", 1n, -1, 0.5, NaN, Infinity, -Infinity,
    Number.MAX_SAFE_INTEGER + 1,
  ]) {
    assert.throws(() => allocate([], budget), TypeError);
  }
  for (const offer of [
    null, undefined, [], "offer", 1, true, {},
    { cents: 0, score: 0 },
    gift(1, 0, 0),
    gift(null, 0, 0),
    gift("a", undefined, 0),
    gift("a", "0", 0),
    gift("a", 0n, 0),
    gift("a", -1, 0),
    gift("a", 0.5, 0),
    gift("a", NaN, 0),
    gift("a", Infinity, 0),
    gift("a", Number.MAX_SAFE_INTEGER + 1, 0),
    gift("a", 0, undefined),
    gift("a", 0, "1"),
    gift("a", 0, 1n),
    gift("a", 0, 0.5),
    gift("a", 0, NaN),
    gift("a", 0, Infinity),
    gift("a", 0, -Infinity),
    gift("unaffordable-but-invalid", 100, NaN),
  ]) {
    assert.throws(() => allocate([[offer]], 0), TypeError);
  }
});

test("distinct-ID limit includes unaffordable offers, not duplicate rows", {
  timeout: TIMEOUT,
}, () => {
  const tooMany = [
    Array.from({ length: 17 }, (_, index) => gift(`id${index}`, 1, 0)),
  ];
  assert.throws(() => allocate(tooMany, 0), RangeError);

  verify(
    freezeCatalog([Array.from({ length: 20 }, () => gift("same", 0, 1))]),
    0,
    { count: 1, score: 1n, total: 0 },
  );
});

function seededRandom(seed) {
  let state = seed >>> 0;
  return (limit) => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return Math.floor((state / 0x1_0000_0000) * limit);
  };
}

test("matches exhaustive oracle on 80 seeded small random catalogs", {
  timeout: TIMEOUT,
}, () => {
  // At most 5 groups and 3 offers each: at most 4**5 assignments per case.
  for (let seed = 1; seed <= 80; seed++) {
    const random = seededRandom(seed);
    const groups = freezeCatalog(
      Array.from({ length: random(6) }, () =>
        Array.from({ length: random(4) }, () =>
          gift(`id${random(7)}`, random(16), random(21) - 8),
        ),
      ),
    );
    const budget = random(26);

    try {
      verify(groups, budget);
    } catch (error) {
      throw new Error(
        `Oracle mismatch: seed=${seed}, budget=${budget}, groups=${JSON.stringify(groups)}`,
        { cause: error },
      );
    }
  }
});
