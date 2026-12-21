import test from "node:test";
import assert from "node:assert/strict";
import { reconcile, postOnce } from "../public/ledger.mjs";

const MAX = Number.MAX_SAFE_INTEGER;

test("only exact permanent payment with no unkept promise closes", () => {
  const cases = [
    ["unpaid", {}, [0, 100, 0, 0, false]],
    ["provisional only", { provisional: 100 }, [0, 100, 0, 0, false]],
    ["promise only", { promised: 100 }, [0, 100, 100, 0, false]],
    ["partial", { posted: [40], promised: 100 }, [40, 60, 60, 0, false]],
    ["partial plus provisional", { posted: [40], provisional: 60 }, [40, 60, 0, 0, false]],
    ["exact", { posted: [40, 60] }, [100, 0, 0, 0, true]],
    ["kept promise", { posted: [100], promised: 100 }, [100, 0, 0, 0, true]],
    ["unkept higher promise", { posted: [100], promised: 150 }, [100, 0, 50, 0, false]],
    ["excess", { posted: [101] }, [101, 0, 0, 1, false]],
    ["higher promise paid but excess", { posted: [150], promised: 150 }, [150, 0, 0, 50, false]],
  ];

  for (const [name, fields, values] of cases) {
    const [received, remaining, unkept, excess, closable] = values;
    assert.deepEqual(reconcile({ requested: 100, ...fields }), {
      received,
      remaining,
      unkept,
      excess,
      closable,
    }, name);
  }
});

test("reconcile accepts zero credits and independent safe-integer limits", () => {
  assert.deepEqual(reconcile({
    requested: MAX,
    promised: MAX,
    provisional: MAX,
    posted: [0, MAX - 1, 1],
  }), {
    received: MAX,
    remaining: 0,
    unkept: 0,
    excess: 0,
    closable: true,
  });

  assert.equal(reconcile({ requested: 1, posted: [MAX] }).excess, MAX - 1);
});

test("reconcile rejects ambiguous records, amounts, and collections", () => {
  for (const input of [undefined, null, [], 100, "100", true]) {
    assert.throws(() => reconcile(input), TypeError);
  }

  const invalidAmounts = [
    null, "100", "", true, false, NaN, Infinity, -Infinity,
    -1, 0.5, MAX + 1, 1n, {}, [],
  ];

  assert.throws(() => reconcile({}), RangeError);
  assert.throws(() => reconcile({ requested: 0 }), RangeError);

  for (const field of ["requested", "promised", "provisional"]) {
    for (const value of invalidAmounts) {
      assert.throws(
        () => reconcile({ requested: 100, [field]: value }),
        RangeError,
        `${field}: ${String(value)}`,
      );
    }
  }

  for (const value of [undefined, ...invalidAmounts]) {
    assert.throws(
      () => reconcile({ requested: 100, posted: [value] }),
      RangeError,
    );
  }

  for (const posted of [null, {}, "100", 100, new Set([100])]) {
    assert.throws(() => reconcile({ requested: 100, posted }), TypeError);
  }
});

test("postOnce normalizes reference identity while preserving the first spelling", () => {
  const result = postOnce([
    { reference: " Refund-A ", cents: 40 },
    { reference: "refund-a", cents: 40 },
    { reference: "REFUND-B", cents: 60 },
  ], { reference: " refund-b ", cents: 60 });

  assert.deepEqual(result, [
    { reference: " Refund-A ", cents: 40 },
    { reference: "REFUND-B", cents: 60 },
  ]);
});

test("retrying a credit is idempotent and cannot turn a partial payment into closure", () => {
  const credit = { reference: "receipt-1", cents: 50 };
  const first = postOnce([], credit);
  const retried = postOnce(first, { reference: " RECEIPT-1 ", cents: 50 });

  assert.deepEqual(retried, first);
  assert.deepEqual(reconcile({
    requested: 100,
    posted: retried.map(({ cents }) => cents),
  }), {
    received: 50,
    remaining: 50,
    unkept: 0,
    excess: 0,
    closable: false,
  });

  const completed = postOnce(retried, { reference: "receipt-2", cents: 50 });
  assert.equal(reconcile({
    requested: 100,
    posted: completed.map(({ cents }) => cents),
  }).closable, true);
});

test("conflicting normalized references fail in history and in the new credit", () => {
  const first = { reference: "Refund-A", cents: 40 };
  const conflict = { reference: " refund-a ", cents: 41 };

  assert.throws(() => postOnce([first], conflict), /conflict/i);
  assert.throws(
    () => postOnce([first, conflict], { reference: "other", cents: 1 }),
    /conflict/i,
  );
});

test("postOnce rejects ambiguous entries, references, and positive amounts", () => {
  const valid = { reference: "receipt", cents: 1 };

  for (const entries of [undefined, null, {}, "receipt", new Set()]) {
    assert.throws(() => postOnce(entries, valid), TypeError);
  }

  for (const entry of [undefined, null, [], "receipt", 1, true]) {
    assert.throws(() => postOnce([], entry), TypeError);
    assert.throws(() => postOnce([entry], valid), TypeError);
  }

  for (const reference of [undefined, null, 1, true, {}, []]) {
    assert.throws(() => postOnce([], { reference, cents: 1 }), TypeError);
  }

  for (const reference of ["", " \t\n ", "a".repeat(129), ` ${"a".repeat(128)}`, "İ".repeat(65)]) {
    assert.throws(() => postOnce([], { reference, cents: 1 }), RangeError);
  }

  assert.equal(
    postOnce([], { reference: "a".repeat(128), cents: 1 }).length,
    1,
  );

  for (const cents of [
    undefined, null, "1", true, false, 0, -1, 0.5,
    NaN, Infinity, -Infinity, MAX + 1, 1n, {}, [],
  ]) {
    const invalid = { reference: "receipt", cents };
    assert.throws(() => postOnce([], invalid), RangeError);
    assert.throws(() => postOnce([invalid], valid), RangeError);
    assert.throws(() => postOnce([valid], invalid), RangeError);
  }
});

test("both APIs reject sparse arrays, including inherited array elements", () => {
  const sparsePosted = [1, , 2];
  const sparseEntries = [{ reference: "a", cents: 1 }, ,];

  assert.throws(() => reconcile({ requested: 3, posted: sparsePosted }), TypeError);
  assert.throws(
    () => postOnce(sparseEntries, { reference: "b", cents: 1 }),
    TypeError,
  );

  const inheritedPosted = new Array(1);
  Object.setPrototypeOf(inheritedPosted, { 0: 1 });
  assert.throws(
    () => reconcile({ requested: 1, posted: inheritedPosted }),
    TypeError,
  );

  const inheritedEntries = new Array(1);
  Object.setPrototypeOf(inheritedEntries, {
    0: { reference: "a", cents: 1 },
  });
  assert.throws(
    () => postOnce(inheritedEntries, { reference: "b", cents: 1 }),
    TypeError,
  );
});

test("totals reject safe-integer overflow but duplicate references add nothing", () => {
  assert.throws(
    () => reconcile({ requested: MAX, posted: [MAX, 1] }),
    RangeError,
  );

  const full = { reference: "full", cents: MAX };
  const extra = { reference: "extra", cents: 1 };

  assert.deepEqual(postOnce([full], { reference: " FULL ", cents: MAX }), [full]);
  assert.throws(() => postOnce([full], extra), RangeError);
  assert.throws(() => postOnce([full, extra], full), RangeError);
  assert.deepEqual(
    postOnce([{ reference: "almost", cents: MAX - 1 }], extra),
    [{ reference: "almost", cents: MAX - 1 }, extra],
  );
});

test("successful and failed operations do not mutate inputs or alias output records", () => {
  const original = Object.freeze({ reference: " Original ", cents: 40 });
  const entries = Object.freeze([original]);
  const credit = Object.freeze({ reference: "new", cents: 60 });
  const settlement = Object.freeze({
    requested: 100,
    promised: 100,
    provisional: 20,
    posted: Object.freeze([40, 60]),
  });

  assert.equal(reconcile(settlement).closable, true);
  const result = postOnce(entries, credit);

  assert.notStrictEqual(result, entries);
  assert.notStrictEqual(result[0], original);
  assert.notStrictEqual(result[1], credit);

  result[0].cents = 999;
  result[1].reference = "changed";
  result.push({ reference: "another", cents: 1 });

  assert.throws(
    () => postOnce(entries, Object.freeze({ reference: "original", cents: 41 })),
    /conflict/i,
  );

  assert.deepEqual(entries, [{ reference: " Original ", cents: 40 }]);
  assert.deepEqual(credit, { reference: "new", cents: 60 });
  assert.deepEqual(settlement, {
    requested: 100,
    promised: 100,
    provisional: 20,
    posted: [40, 60],
  });
});
