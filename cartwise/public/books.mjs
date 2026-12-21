const MAX_RESULTS = 40;
const MAX_CENTS = 9999999;
const MAX_PRICE_DOLLARS = 99999.99;
const MAX_TITLE_LENGTH = 200;
const MAX_AUTHOR_LENGTH = 200;
const BOOK_URL_BASE = 'https://books.apple.com/us/book/id';
const CONTROL_CHARACTERS = /[\u0000-\u001F\u007F-\u009F\u2028\u2029]/;

function isPlainObject(value) {
  if (value === null || typeof value !== 'object') return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function ownData(object, key) {
  const descriptor = Object.getOwnPropertyDescriptor(object, key);
  return descriptor !== undefined && 'value' in descriptor ? descriptor.value : undefined;
}

function priceToCents(price) {
  if (typeof price !== 'number' || !Number.isFinite(price) || price < 0) {
    return undefined;
  }

  if (price > MAX_PRICE_DOLLARS) return null;

  const scaled = Math.round(price * 100);
  if (scaled / 100 !== price) return undefined;
  return scaled === 0 ? 0 : scaled;
}

function cleanName(value, maxLength) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.length === 0 || CONTROL_CHARACTERS.test(value) || /[<>\u202a-\u202e\u2066-\u2069]/.test(value)) return null;
  return trimmed.length <= maxLength ? trimmed : null;
}

export function selectBooks(response, cents, count = 5) {
  if (!Number.isInteger(count) || count < 1 || count > 40) throw new RangeError('Invalid offer count');
  if (!Number.isInteger(cents)) {
    throw new TypeError('cents must be an integer');
  }
  if (cents < 0 || cents > MAX_CENTS) {
    throw new RangeError('cents must be between 0 and 9999999');
  }
  if (!isPlainObject(response)) {
    throw new TypeError('response must be a plain Search API object');
  }

  const results = ownData(response, 'results');
  if (!Array.isArray(results)) {
    throw new TypeError('response.results must be an array');
  }
  if (results.length > MAX_RESULTS) {
    throw new RangeError('response.results must contain at most 40 records');
  }

  const offers = new Map();

  for (let index = 0; index < results.length; index += 1) {
    const descriptor = Object.getOwnPropertyDescriptor(results, index);
    if (descriptor === undefined || !('value' in descriptor)) continue;

    const record = descriptor.value;
    if (!isPlainObject(record)) continue;
    if (ownData(record, 'kind') !== 'ebook') continue;

    const id = ownData(record, 'trackId');
    if (!Number.isSafeInteger(id) || id <= 0) continue;

    const existing = offers.get(id);
    if (existing !== undefined && existing.conflict) continue;

    if (ownData(record, 'currency') !== 'USD') continue;
    // The US eBook response may omit music-specific explicitness metadata.
    // Neither its absence nor the upstream filter establishes age suitability.
    if (![undefined,'cleaned','notExplicit'].includes(ownData(record, 'trackExplicitness'))) continue;

    const price = ownData(record, 'price');
    const offerCents = priceToCents(price);
    if (offerCents === undefined) continue;

    const title = cleanName(ownData(record, 'trackName'), MAX_TITLE_LENGTH);
    if (title === null) continue;
    const author = cleanName(ownData(record, 'artistName'), MAX_AUTHOR_LENGTH);
    if (author === null) continue;

    if (existing === undefined) {
      offers.set(id, {
        id,
        title,
        author,
        cents: offerCents,
        price,
        conflict: false,
      });
    } else if (existing.price !== price) {
      existing.conflict = true;
    }
  }

  const selected = [];
  for (const offer of offers.values()) {
    if (offer.conflict || offer.cents === null || offer.cents > cents) continue;
    selected.push({
      id: offer.id,
      title: offer.title,
      author: offer.author,
      cents: offer.cents,
      url: BOOK_URL_BASE + offer.id,
    });
    if (selected.length === count) break;
  }

  return selected;
}
