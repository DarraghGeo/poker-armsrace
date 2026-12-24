// How firmly the solve fixes each hand's play. A hand's gap for an action is its best action's value
// less that action's value. Gaps under the solve's own error mean the hand does not care, and its
// frequencies are the solver's pick, not something to explain. Internal: never shown to a reader.
import { COMBOS, STANDING } from '../constants.js';

/**
 * At an exact solution an action a hand plays has no gap, so the gaps on played actions measure the
 * solve's error. The floor is FLOOR_FACTOR times their QUANTILE (by weight), and never below
 * MIN_FLOOR (% of pot). An action counts as played from PLAYED of the hand's play.
 */
const FLOOR_FACTOR = 1.5;
const QUANTILE = 0.9;
const PLAYED = 0.05;
const MIN_FLOOR = 0.05;
/** A gap this many floors wide is clear. */
const CLEAR = 2;

function bestOf(values, base, n) {
  let best = -Infinity;
  for (let k = 0; k < n; k++) if (values[base + k] > best) best = values[base + k];
  return best;
}

/** Every hand's gap per action (COMBOS × actions, % of pot); NaN where the hand is absent. */
export function gapsOf(view) {
  const gaps = new Float32Array(view.values.length);
  for (let h = 0; h < COMBOS; h++) {
    const base = h * view.n;
    const best = bestOf(view.values, base, view.n);
    for (let k = 0; k < view.n; k++) gaps[base + k] = best - view.values[base + k];
  }
  return gaps;
}

/** Every hand's regret: what its own mix gives up against its best action (% of pot). */
export function regretOf(view, gaps) {
  const regret = new Float32Array(COMBOS);
  for (let h = 0; h < COMBOS; h++) {
    let lost = 0;
    for (let k = 0; k < view.n; k++) lost += view.probs[h * view.n + k] * gaps[h * view.n + k];
    regret[h] = lost;
  }
  return regret;
}

/** Every played action's { gap, weight } at the node. */
function playedGaps(view, gaps) {
  const reach = view.reach[view.player];
  const played = [];
  for (let i = 0; i < gaps.length; i++) {
    const weight = reach[(i / view.n) | 0] * view.probs[i];
    if (view.probs[i] >= PLAYED && weight > 0 && Number.isFinite(gaps[i])) played.push({ gap: gaps[i], weight });
  }
  return played;
}

/** The gap below which `share` of the weight lies. */
function quantileOf(items, share) {
  items.sort((x, y) => x.gap - y.gap);
  let total = 0;
  for (const item of items) total += item.weight;
  let seen = 0;
  for (const item of items) {
    seen += item.weight;
    if (seen >= share * total) return item.gap;
  }
  return 0;
}

/** The node's noise floor in % of pot: gaps below it cannot be told from zero. */
export function noiseFloor(view, gaps) {
  return Math.max(MIN_FLOOR, FLOOR_FACTOR * quantileOf(playedGaps(view, gaps), QUANTILE));
}

/** The smallest gap among a hand's other actions, taking its best action out. */
function runnerUpGap(gaps, base, n) {
  let zero = false;
  let next = Infinity;
  for (let k = 0; k < n; k++) {
    const g = gaps[base + k];
    if (g === 0 && !zero) zero = true;
    else if (g < next) next = g;
  }
  return next;
}

function standingOfHand(gaps, base, n, floor) {
  if (!Number.isFinite(gaps[base])) return STANDING.ABSENT;
  const next = runnerUpGap(gaps, base, n);
  if (next >= CLEAR * floor) return STANDING.FORCED;
  if (next <= floor) return STANDING.INDIFFERENT;
  return STANDING.UNRESOLVED;
}

/** Every hand's standing at the node, by STANDING. */
export function standingsOf(view, gaps, floor) {
  const standing = new Uint8Array(COMBOS);
  for (let h = 0; h < COMBOS; h++) standing[h] = standingOfHand(gaps, h * view.n, view.n, floor);
  return standing;
}
