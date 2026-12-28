/** Small seeded generator (mulberry32), so a seed always gives the same incident. */
export function createRandom(seed) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    between: (min, max) => min + next() * (max - min),
    chance: (probability) => next() < probability,
    /** Picks an item; `weightOf` must return a non-negative number. */
    weighted(items, weightOf) {
      const total = items.reduce((sum, item) => sum + weightOf(item), 0);
      let remaining = next() * total;
      for (const item of items) {
        remaining -= weightOf(item);
        if (remaining < 0) return item;
      }
      return items[items.length - 1];
    },
  };
}
