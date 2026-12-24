// How well a fact sorts a group of hands by their play: the share of the play's weighted spread,
// summed over every action, that grouping the hands by the fact's value accounts for. Internal.

/** One target's weighted sum and sum of squares over ids. */
function moments(ids, weight, target) {
  let sum = 0;
  let squares = 0;
  for (const h of ids) {
    sum += weight[h] * target[h];
    squares += weight[h] * target[h] * target[h];
  }
  return { sum, squares };
}

function massOf(ids, weight) {
  let mass = 0;
  for (const h of ids) mass += weight[h];
  return mass;
}

/**
 * { mass, variance, mean } of a group. data: { weight, targets, lead }: one column per action, and
 * the action whose mean is reported. The variance is summed over the targets.
 */
export function spreadOf(ids, data) {
  const mass = massOf(ids, data.weight);
  if (!(mass > 0)) return { mass: 0, variance: 0, mean: 0 };
  let variance = 0;
  let mean = 0;
  for (let k = 0; k < data.targets.length; k++) {
    const { sum, squares } = moments(ids, data.weight, data.targets[k]);
    variance += Math.max(0, squares / mass - (sum / mass) ** 2);
    if (k === data.lead) mean = sum / mass;
  }
  return { mass, variance, mean };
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

/** { share, means, whole }: the share of the play's spread the column accounts for (0 to 1), and each value's spread. */
export function sortingOf(ids, column, data) {
  const whole = spreadOf(ids, data);
  const means = new Map();
  let within = 0;
  for (const [value, members] of groupsOf(ids, column)) {
    const part = spreadOf(members, data);
    means.set(value, part);
    within += part.mass * part.variance;
  }
  const share = whole.variance > 0 ? 1 - within / (whole.mass * whole.variance) : 0;
  return { share, means, whole };
}
