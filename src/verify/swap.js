// The swap test: is a hand needed for the action it takes, or could other hands take it over? The
// hand is held to its next-best action in the lab run and the rest is solved around it; then the
// same for all its twins (the hands that look the same at the table). Where the held hands' value
// does not fall and other hands take up the action given up, they are interchangeable with those
// hands. Internal: numbers only.
import { COMBOS } from '../constants.js';
import { FACTS } from '../features/facts.js';
import { sceneAt } from '../pipeline.js';
import { lockHands, unlockNode } from '../solve/lock.js';
import { LAB_STOP, labOf, settle } from '../solve/session.js';
import { argmaxRow } from '../util/arrays.js';

/** Other hands must take up this share of the action given up for the twins to count as replaced. */
const REPLACED = 0.5;
/** A taker took up at least this share of what was given up. */
const TAKER_SHARE = 0.02;
const TAKERS_KEPT = 12;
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

function verdictOf(cost, floor, moved) {
  const replaced = moved.givenUp > 0 && moved.takenUp >= REPLACED * moved.givenUp;
  if (replaced) return cost >= -floor ? SWAP.FREE : SWAP.COSTLY;
  return cost < -2 * floor ? SWAP.NEEDED : SWAP.UNCLEAR;
}

/** The node as the lab plays it with no lock, read once and kept. */
function baselineAt(lab, node, stop) {
  if (lab.baselines.has(node)) return lab.baselines.get(node);
  if (lab.unsettled) settle(lab, stop).unsettled = false;
  lab.baselines.set(node, sceneAt(lab, node));
  return lab.baselines.get(node);
}

/** Holds `held` to the plan's other action, solves around them, reads the node and lifts the lock. */
function lockedView(lab, plan, held) {
  lockHands(lab.run, plan.node, held, plan.to);
  const after = sceneAt(settle(lab, plan.stop), plan.node).view;
  unlockNode(lab.run, plan.node);
  lab.unsettled = true;
  return after;
}

/** One trial: { held, cost, givenUp, takenUp, takers, verdict } for holding `held` to the other action. */
function trial(lab, plan, held) {
  const before = plan.scene.view;
  const after = lockedView(lab, plan, held);
  const moved = replacement(shifts(before, after, plan.action), held);
  const cost = valueChange(before, after, held);
  return { held, cost, ...moved, verdict: verdictOf(cost, plan.scene.floor, moved) };
}

/**
 * The swap test for a hand at a node, in two trials: the hand alone held to its next-best action,
 * then all its twins. Returns { scene, action, to, floor, alone, twins }; a trial's cost is the held
 * hands' change in value (% of pot) and its verdict a SWAP. `twins` is null where the hand has none.
 */
export function swapOf(session, node, hand, labStop) {
  const stop = { ...LAB_STOP, ...labStop };
  const lab = labOf(session, stop);
  const scene = baselineAt(lab, node, stop);
  const action = argmaxRow(scene.view.probs, hand, scene.view.n);
  const plan = { node, scene, action, to: otherAction(scene.view, hand, action), stop };
  const group = twinsOf(scene, hand);
  const alone = trial(lab, plan, [hand]);
  const twins = group.length > 1 ? trial(lab, plan, group) : null;
  return { scene, action, to: plan.to, floor: scene.floor, alone, twins };
}
