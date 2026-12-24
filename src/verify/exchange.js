// The exchange test: could two hands trade plays? Two checks. First, in the solve as given: what
// each hand would lose by taking the other's play against the answer the solve already gives.
// That is read from the hands' action values, so it carries no re-solve noise. Where neither
// loses beyond the solve's own slack, the second check runs in the lab: both hands are held to the
// play they have (a control), then to each other's, and the rest is solved around them by the same
// recipe, to see whether the range loses once everyone adapts.
import { rowsAsPlayed } from '../solve/lock.js';
import { labOf } from '../solve/session.js';
import { baselineAt, heldReading, perHeld } from './swap.js';

/** The noise on a re-solved cost is this many times the movement a lock that changes nothing produced. */
const NOISE_FACTOR = 2;

export const EXCHANGE = Object.freeze({ FREE: 0, COSTLY_NOW: 1, COSTLY_SOLVED: 2 });

/** What hand `h` loses, in % of the pot, by playing as `as` does against the solve's answer; 0 or more. */
function lossPlayingAs(view, h, as) {
  let own = 0;
  let other = 0;
  for (let k = 0; k < view.n; k++) {
    const value = view.values[h * view.n + k];
    if (view.probs[h * view.n + k] > 0) own += view.probs[h * view.n + k] * value;
    if (view.probs[as * view.n + k] > 0) other += view.probs[as * view.n + k] * value;
  }
  return Math.max(0, own - other);
}

/** The lab check: { cost, noise } for the two hands trading plays, cost in % of the pot per held hand. */
function solvedCost(session, node, pair) {
  const lab = labOf(session);
  const base = baselineAt(lab, node);
  const { view } = base.scene;
  const plan = { node, base };
  const control = heldReading(lab, plan, pair, rowsAsPlayed(view, pair));
  const traded = heldReading(lab, plan, pair, rowsAsPlayed(view, [pair[1], pair[0]]));
  const scale = perHeld(base, pair);
  return { cost: (traded.range.value - control.range.value) * scale, noise: Math.max(base.scene.floor, NOISE_FACTOR * Math.abs(control.range.value - base.range.value) * scale) };
}

/**
 * { verdict, lossHand, lossOther, slack, solved } for hands x and y at a node. COSTLY_NOW: one of
 * them loses more than the solve's slack by taking the other's play as things stand. COSTLY_SOLVED:
 * neither does, but the range loses beyond the control's movement once the spot is solved around
 * the trade. FREE: neither.
 */
export function exchangeOf(session, scene, x, y) {
  const { view } = scene;
  const now = { lossHand: lossPlayingAs(view, x, y), lossOther: lossPlayingAs(view, y, x), slack: scene.floor };
  if (Math.max(now.lossHand, now.lossOther) > now.slack) return { ...now, verdict: EXCHANGE.COSTLY_NOW, solved: null };
  const solved = typeof session.run.lock === 'function' ? solvedCost(session, scene.node, [x, y]) : null;
  const costly = solved !== null && solved.cost < -solved.noise;
  return { ...now, verdict: costly ? EXCHANGE.COSTLY_SOLVED : EXCHANGE.FREE, solved };
}
