// The swap test: is a hand needed for the action it takes, or could other hands take it over? The
// hand is held to its next-best action in the lab run and the rest is solved around it; then the
// same for all its twins (the hands that look the same at the table). Where the held hands' value
// does not fall and other hands take up the action given up, they are interchangeable with those
// hands. Internal: numbers only.
import { COMBOS } from '../constants.js';
import { FACTS } from '../features/facts.js';
import { sceneAt } from '../pipeline.js';
import { lockRows, rowsAsPlayed, rowsOn, unlockNode } from '../solve/lock.js';
import { rangeValue } from '../solve/node.js';
import { labOf, resolve } from '../solve/session.js';
import { argmaxRow } from '../util/arrays.js';

/** Other hands must take up this share of the action given up for the twins to count as replaced. */
const REPLACED = 0.5;
/** A taker took up at least this share of what was given up. */
const TAKER_SHARE = 0.02;
const TAKERS_KEPT = 12;
/** A swap is called free only where the noise on its cost is at most this (% of pot); wider, it is unclear. */
const FREE_WITHIN = 0.5;
/** The noise on a cost is this many times the movement a lock that changes nothing produced. */
const NOISE_FACTOR = 2;
/** The hand's second action is the one it is held to if it plays it at least this much. */
const PLAYED = 0.05;
/**
 * What a trial shows. FREE: other hands take the action over and the held hands lose nothing.
 * COSTLY: other hands take it over, but the held hands lose value. NEEDED: nobody takes it over
 * and the held hands lose value. UNCLEAR: none of these beyond the solve's noise.
 */
export const SWAP = Object.freeze({ FREE: 0, COSTLY: 1, NEEDED: 2, UNCLEAR: 3 });

/** The acting hands that match `hand` on every fact. */
export function twinsOf(scene, hand) {
  const columns = FACTS.map((item) => item.column(scene));
  const reach = scene.view.reach[scene.view.player];
  const twins = [];
  for (let h = 0; h < COMBOS; h++) if (reach[h] > 0 && columns.every((c) => c[h] === c[hand])) twins.push(h);
  return twins;
}

/** The best of a hand's actions other than `action` by a column (its play or its values). */
function bestOther(column, view, hand, action) {
  let best = -1;
  for (let k = 0; k < view.n; k++) {
    if (k === action) continue;
    if (best < 0 || column[hand * view.n + k] > column[hand * view.n + best]) best = k;
  }
  return best;
}

/** The action the hand is held to: its second most played if it plays one, else its next most valuable. */
function otherAction(view, hand, action) {
  const played = bestOther(view.probs, view, hand, action);
  return view.probs[hand * view.n + played] >= PLAYED ? played : bestOther(view.values, view, hand, action);
}

/** A hand's value in % of pot: its play's mix of its action values. */
function valueOfHand(view, h) {
  let sum = 0;
  for (let k = 0; k < view.n; k++) if (view.probs[h * view.n + k] > 0) sum += view.probs[h * view.n + k] * view.values[h * view.n + k];
  return sum;
}

/** The weighted mean change in value of `ids` from one view to the next. */
function valueChange(before, after, ids) {
  const reach = before.reach[before.player];
  let mass = 0;
  let sum = 0;
  for (const h of ids) {
    mass += reach[h];
    sum += reach[h] * (valueOfHand(after, h) - valueOfHand(before, h));
  }
  return mass > 0 ? sum / mass : 0;
}

/** Each hand's change in weight on `action`: reach × (share after − share before). */
function shifts(before, after, action) {
  const reach = before.reach[before.player];
  const shift = new Float64Array(COMBOS);
  for (let h = 0; h < COMBOS; h++) shift[h] = reach[h] * (after.probs[h * after.n + action] - before.probs[h * before.n + action]);
  return shift;
}

/** { givenUp, takenUp, takers }: what the held hands gave up, what the other hands took up in all (net), and who took most. */
function replacement(shift, twins) {
  const held = new Set(twins);
  let givenUp = 0;
  let takenUp = 0;
  for (let h = 0; h < COMBOS; h++) {
    if (held.has(h)) givenUp -= shift[h];
    else takenUp += shift[h];
  }
  const takers = [];
  for (let h = 0; h < COMBOS; h++) if (!held.has(h) && shift[h] >= TAKER_SHARE * givenUp && shift[h] > 0) takers.push(h);
  takers.sort((x, y) => shift[y] - shift[x]);
  return { givenUp, takenUp, takers: takers.slice(0, TAKERS_KEPT) };
}

function verdictOf(cost, noise, moved) {
  const replaced = moved.givenUp > 0 && moved.takenUp >= REPLACED * moved.givenUp;
  if (cost < -noise) return replaced ? SWAP.COSTLY : SWAP.NEEDED;
  return replaced && noise <= FREE_WITHIN ? SWAP.FREE : SWAP.UNCLEAR;
}

/** The lab's state as read now: the node's scene and the acting range's worth. */
function readingAt(lab, node) {
  const scene = sceneAt(lab, node);
  return { scene, range: rangeValue(lab, scene.view.player) };
}

/** The node as the lab plays it with no lock, read once and kept. */
export function baselineAt(lab, node) {
  if (lab.baselines.has(node)) return lab.baselines.get(node);
  if (lab.unsettled) resolve(lab).unsettled = false;
  lab.baselines.set(node, readingAt(lab, node));
  return lab.baselines.get(node);
}

/** Holds `held` to `rows`, solves around them by the lab's recipe, reads the lab and lifts the lock. */
export function heldReading(lab, plan, held, rows) {
  lockRows(lab.run, plan.node, held, rows);
  const reading = readingAt(resolve(lab), plan.node);
  unlockNode(lab.run, plan.node);
  lab.unsettled = true;
  return reading;
}

/** What one unit of the range's worth at the root is per held hand, in % of the pot at the node. */
export function perHeld(base, held) {
  const { view } = base.scene;
  let weight = 0;
  for (const h of held) weight += view.reach[view.player][h];
  return (base.range.mass / weight) * (base.range.pot / view.pot);
}

/**
 * One trial: { held, cost, noise, ownCost, givenUp, takenUp, takers, verdict }. Two re-solves by
 * the same recipe: a control with the held hands locked to the play they already have, which shows
 * how far this solve moves when nothing is changed, and one with them locked to the other action.
 * The cost is the range's loss between the two per held hand; the noise comes from the control.
 */
function trial(lab, plan, held) {
  const { base } = plan;
  const control = heldReading(lab, plan, held, rowsAsPlayed(base.scene.view, held));
  const after = heldReading(lab, plan, held, rowsOn(held, base.scene.view.n, plan.to));
  const scale = perHeld(base, held);
  const cost = (after.range.value - control.range.value) * scale;
  const noise = Math.max(base.scene.floor, NOISE_FACTOR * Math.abs(control.range.value - base.range.value) * scale);
  const moved = replacement(shifts(control.scene.view, after.scene.view, plan.action), held);
  const ownCost = valueChange(control.scene.view, after.scene.view, held);
  return { held, cost, noise, ownCost, ...moved, verdict: verdictOf(cost, noise, moved) };
}

/**
 * The swap test for a hand at a node, in two trials: the hand alone held to its other action, then
 * all its twins. Returns { scene, action, to, alone, twins }. A trial's cost is what the range loses
 * per held hand (% of the pot at the node), `ownCost` the held hands' own change in value, and its
 * verdict a SWAP. `twins` is null where the hand has none. Every re-solve is made by the session's
 * own recipe; `iterations` overrides its count.
 */
export function swapOf(session, node, hand, iterations) {
  const lab = labOf(session, iterations);
  const base = baselineAt(lab, node);
  const { view } = base.scene;
  const action = argmaxRow(view.probs, hand, view.n);
  const plan = { node, base, action, to: otherAction(view, hand, action) };
  const group = twinsOf(base.scene, hand);
  const alone = trial(lab, plan, [hand]);
  const twins = group.length > 1 ? trial(lab, plan, group) : null;
  return { scene: base.scene, action, to: plan.to, alone, twins };
}
