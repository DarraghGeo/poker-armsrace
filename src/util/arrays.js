// Small typed-array helpers shared by the stages. All loops are flat and allocation-free where possible.

/** Σ weight[i] × value[i] / Σ weight[i], skipping non-finite values; NaN where nothing counts. */
export function weightedMean(weight, value) {
  let sum = 0;
  let mass = 0;
  for (let i = 0; i < weight.length; i++) {
    if (!(weight[i] > 0) || !Number.isFinite(value[i])) continue;
    sum += weight[i] * value[i];
    mass += weight[i];
  }
  return mass > 0 ? sum / mass : NaN;
}

/** The index of a row's largest entry: row `row` of a `width`-wide table. */
export function argmaxRow(table, row, width) {
  const base = row * width;
  let best = 0;
  for (let k = 1; k < width; k++) if (table[base + k] > table[base + best]) best = k;
  return best;
}

/** A small cache that forgets its oldest entry once full. */
export function boundedCache(limit) {
  const map = new Map();
  return (key, make) => {
    if (map.has(key)) return map.get(key);
    if (map.size >= limit) map.delete(map.keys().next().value);
    const value = make();
    map.set(key, value);
    return value;
  };
}
