// How well a fact sorts a group of hands by a target (a hand's edge for an action): the share of the
// target's weighted spread that grouping the hands by the fact's value accounts for. Internal.

/** Weighted mean and spread (variance) of target over ids. */
export function spreadOf(ids, weight, target) {
  let mass = 0;
  let sum = 0;
  let squares = 0;
  for (const h of ids) {
    mass += weight[h];
    sum += weight[h] * target[h];
    squares += weight[h] * target[h] * target[h];
  }
  const mean = mass > 0 ? sum / mass : 0;
  return { mass, mean, variance: mass > 0 ? Math.max(0, squares / mass - mean * mean) : 0 };
}

/** The ids of each value of a column. */
function groupsOf(ids, column) {
  const groups = new Map();
  for (const h of ids) {
    if (!groups.has(column[h])) groups.set(column[h], []);
    groups.get(column[h]).push(h);
  }
  return groups;
}

/**
 * { share, means }: the share of the target's spread the column accounts for (0 to 1), and each
 * value's { mean, mass }. data: { weight, target }.
 */
export function sortingOf(ids, column, data) {
  const whole = spreadOf(ids, data.weight, data.target);
  const means = new Map();
  let within = 0;
  for (const [value, members] of groupsOf(ids, column)) {
    const part = spreadOf(members, data.weight, data.target);
    means.set(value, part);
    within += part.mass * part.variance;
  }
  const share = whole.variance > 0 ? 1 - within / (whole.mass * whole.variance) : 0;
  return { share, means, whole };
}
