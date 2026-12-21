const validCents = n => Number.isInteger(n) && n >= 0 && n <= 9999999;

function extras(items) {
  try {
    if (!Array.isArray(items)) return null;
    const length = items.length;
    if (!Number.isInteger(length) || length < 0 || length > 60) return null;
    const names = new Set();
    let bought = 0, planned = 0;
    for (let i = 0; i < length; i++) {
      if (!Object.hasOwn(items, i)) return null;
      const item = items[i];
      if (!item || typeof item !== "object" || Array.isArray(item)) return null;
      const keys = Reflect.ownKeys(item);
      if (keys.length !== 3 || !["name", "cents", "bought"].every(k => keys.includes(k))) return null;
      const { name, cents, bought: purchased } = item;
      if (typeof name !== "string" || !name.length || name.length > 100 ||
          name !== name.trim() || /[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(name) ||
          !validCents(cents) || typeof purchased !== "boolean") return null;
      const key = name.normalize("NFC").replace(/\s+/gu, " ");
      const normalized = key.toLowerCase();
      if (names.has(normalized)) return null;
      names.add(normalized);
      if (purchased) bought += cents;
      else planned += cents;
    }
    return { bought, planned };
  } catch {
    return null;
  }
}

export function validExtras(items) {
  return extras(items) !== null;
}

export function spending(items, savedGiftCents, budgetCents) {
  const sums = extras(items);
  if (!sums || !(Number.isSafeInteger(savedGiftCents) && savedGiftCents >= 0 && savedGiftCents <= 8 * 9999999) || !validCents(budgetCents)) {
    throw new TypeError("Invalid spending data");
  }
  const { bought, planned } = sums;
  const total = savedGiftCents + bought + planned;
  return { bought, planned, total, remaining: budgetCents - total };
}
