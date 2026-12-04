// A small seeded generator. Every system, every site line and every screenshot is the same for a
// seed, so a shot can be re-rendered byte for byte and a survey can be replayed.

export function hashSeed(seed) {
  // FNV-1a over the seed's text, so "7" and 7 and "cover" all land somewhere sensible.
  const text = String(seed);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function makeRng(seed) {
  let a = hashSeed(seed) || 1;
  const next = () => {
    // xorshift32: short, stable, good enough for planet phases and site lines.
    a ^= a << 13;
    a >>>= 0;
    a ^= a >>> 17;
    a ^= a << 5;
    a >>>= 0;
    return a / 0x100000000;
  };
  return {
    next,
    range: (lo, hi) => lo + (hi - lo) * next(),
    int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
    pick: (list) => list[Math.floor(next() * list.length) % list.length],
    chance: (p) => next() < p,
  };
}
