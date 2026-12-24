// A hand's edge for an action: that action's value less the best of its other actions, in % of the
// pot. Positive means the hand wants the action; near zero means it does not care. Internal.
import { COMBOS } from '../constants.js';

function edgeOfHand(values, base, n, action) {
  let rest = -Infinity;
  for (let k = 0; k < n; k++) if (k !== action && values[base + k] > rest) rest = values[base + k];
  return values[base + action] - rest;
}

/** Every hand's edge for `action` at a node; NaN where the hand is absent. */
export function edgesOf(view, action) {
  const edge = new Float32Array(COMBOS);
  for (let h = 0; h < COMBOS; h++) edge[h] = edgeOfHand(view.values, h * view.n, view.n, action);
  return edge;
}
