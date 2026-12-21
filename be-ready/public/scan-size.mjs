export function screenshotSize(width, height) {
  if (!Number.isInteger(width) || !Number.isInteger(height) ||
      width < 120 || height < 120 || width > 8192 || height > 8192 ||
      width * height > 16_000_000) {
    throw new Error("Use a screenshot with whole-pixel dimensions from 120 to 8192 on each side and no more than 16 megapixels.");
  }

  const scale = Math.min(
    Math.max(1, 1600 / width),
    2,
    4096 / Math.max(width, height),
    Math.sqrt(4_000_000 / (width * height))
  );
  const sizeAt = s => ({ width: Math.round(width * s), height: Math.round(height * s) });
  const fits = size => Math.max(size.width, size.height) <= 4096 &&
    size.width * size.height <= 4_000_000;

  const target = sizeAt(scale);
  if (fits(target)) return target;

  // Rounding can exceed the pixel budget; back off using one shared scale.
  let low = scale / 2;
  let high = scale;
  for (let i = 0; i < 40; i++) {
    const mid = (low + high) / 2;
    if (fits(sizeAt(mid))) low = mid;
    else high = mid;
  }
  return sizeAt(low);
}

export function normalizeScan(text) {
  if (typeof text !== "string") {
    throw new Error("The scan must contain text.");
  }

  // Normalize spacing without joining lines or changing any other content.
  const normalized = text
    .replace(/\r\n|[\r\u0085\u2028\u2029]/g, "\n")
    .split("\n")
    .map(line => line.replace(/[\t\p{Zs}]+/gu, " ").replace(/^ +| +$/g, ""))
    .join("\n")
    .replace(/^\n+|\n+$/g, "");

  if (!normalized) throw new Error("No text was found in the screenshot.");
  return normalized;
}
