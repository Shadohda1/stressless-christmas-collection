const MAX_REFERENCE_LENGTH = 128;

function requireRecord(value, label) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError(`${label} must be an object.`);
  }
}

function requireCents(value, label, minimum = 0) {
  if (!Number.isSafeInteger(value) || value < minimum) {
    const range = minimum === 0 ? "nonnegative" : "positive";
    throw new RangeError(`${label} must be a ${range} safe integer in cents.`);
  }
}

function addCents(total, cents, label) {
  if (cents > Number.MAX_SAFE_INTEGER - total) {
    throw new RangeError(`${label} exceeds the maximum safe integer in cents.`);
  }
  return total + cents;
}

function forEachEntry(entries, label, visit) {
  if (!Array.isArray(entries)) {
    throw new TypeError(`${label} must be an array.`);
  }
  for (let index = 0; index < entries.length; index++) {
    if (!Object.prototype.hasOwnProperty.call(entries, index)) {
      throw new TypeError(`${label}[${index}] is missing; use a dense array.`);
    }
    visit(entries[index], `${label}[${index}]`);
  }
}

export function reconcile(input) {
  requireRecord(input, "Settlement");
  const { requested, promised = 0, provisional = 0, posted = [] } = input;

  requireCents(requested, "requested", 1);
  requireCents(promised, "promised");
  requireCents(provisional, "provisional");

  // Only posted permanent refunds count as received.
  let received = 0;
  forEachEntry(posted, "posted", (cents, label) => {
    requireCents(cents, label);
    received = addCents(received, cents, "Posted refund total");
  });

  const remaining = Math.max(0, requested - received);
  const unkept = Math.max(0, promised - received);
  const excess = Math.max(0, received - requested);

  // Neither an underpayment nor an overpayment can close the settlement.
  return {
    received,
    remaining,
    unkept,
    excess,
    closable: received === requested && unkept === 0,
  };
}

function normalizeReference(reference, label) {
  if (typeof reference !== "string") {
    throw new TypeError(`${label} must be a string.`);
  }

  const normalized = reference.trim().toLowerCase();
  if (normalized.length === 0) {
    throw new RangeError(`${label} must not be blank.`);
  }
  if (reference.length > MAX_REFERENCE_LENGTH || normalized.length > MAX_REFERENCE_LENGTH) {
    throw new RangeError(`${label} must be at most ${MAX_REFERENCE_LENGTH} characters long.`);
  }
  return normalized;
}

export function postOnce(entries, credit) {
  const result = [];
  const byReference = new Map();
  let total = 0;

  function addCredit(entry, label) {
    requireRecord(entry, label);
    const { reference, cents } = entry;
    const key = normalizeReference(reference, `${label}.reference`);
    requireCents(cents, `${label}.cents`, 1);

    // Each normalized reference contributes at most one permanent credit.
    if (byReference.has(key)) {
      if (byReference.get(key) !== cents) {
        throw new Error(`${label}.reference conflicts with an existing credit; verify the reference and amount.`);
      }
      return;
    }

    total = addCents(total, cents, "Permanent credit total");
    byReference.set(key, cents);
    result.push({ reference, cents });
  }

  forEachEntry(entries, "entries", addCredit);
  addCredit(credit, "credit");

  // For reconcile(), pass result.map(({ cents }) => cents) as posted.
  return result;
}
