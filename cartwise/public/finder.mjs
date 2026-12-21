function search(query, items, kinds) {
  const empty = { devices: false, books: false, ids: [] };
  const clean = value => String(value ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’]s\b/g, "")
    .replace(/\b(smart|cell|mobile)-?phones?\b/g, "$1 phone")
    .replace(/\btele-?phones?\b/g, "phone")
    .replace(/\b(smart|gps)-?watch(?:es)?\b/g, "$1 watch")
    .replace(/\be-?books?\b/g, "e book")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  const word = token => {
    if (token.length <= 3 || !token.endsWith("s") || token.endsWith("ss")) return token;
    if (/ies$/.test(token)) return token.slice(0, -3) + "y";
    return /(?:ch|sh|x|z)es$/.test(token) ? token.slice(0, -2) : token.slice(0, -1);
  };
  if (typeof query !== "string" || query.length > 100 || !Array.isArray(items)) return empty;
  const text = clean(query);
  if (!text) return empty;
  const noise = new Set("a an the and or about for with of to in on my me i it set sets number numbers product products please find show search want wants need needs get buy looking".split(" "));
  const terms = text.split(" ").filter(term => !noise.has(term)).map(word);
  if (!terms.length) return empty;
  if (/\bphones?\b/.test(text)) kinds.add("phone");
  if (/\b(?:watch(?:es)?|wearables?)\b/.test(text)) kinds.add("watch");
  const devices = kinds.size > 0;
  let books = /\b(?:e book|books?|read(?:ing|ings|er|ers|s)?)\b/.test(text);
  const compound = /\b(?:headphones?|earphones?|microphones?|watchmakers?|notebooks?|phonebooks?|bookcases?)\b/.test(text);
  if (compound && !devices && !books) return empty;
  const ids = [], seen = new Set();
  for (const item of items) {
    if (!item || typeof item.id !== "string" || !item.id || seen.has(item.id)) continue;
    const fields = [item.id, item.brand, item.name,item.kind, ...(Array.isArray(item.tags) ? item.tags : [])];
    const itemTerms = new Set(fields.flatMap(field => clean(field).split(" ").map(word)));
    if (!terms.every(term => itemTerms.has(term))) continue;
    seen.add(item.id);
    if (item.kind === "phone" || item.kind === "watch") {
      kinds.add(item.kind);
    } else if (item.kind === "book") {
      books = true;
    } else {
      ids.push(item.id);
    }
  }
  return { devices: kinds.size > 0, books, ids };
}

export function findProducts(query, items) {
  return search(query, items, new Set());
}

// A mixed search should leave both device types available.
export function deviceKind(query, items) {
  const kinds = new Set();
  search(query, items, kinds);
  return kinds.size === 1 ? [...kinds][0] : "";
}
