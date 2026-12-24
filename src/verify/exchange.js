// The exchange test: could two hands trade plays? In the lab run both are held to the play they
// have (a control), then each to the other's play, and the rest is solved around them by the same
// recipe. Where the acting range loses nothing beyond the control's own movement, the solve does
// not need these two hands in particular for the plays they have.
import { lockRows, rowsAsPlayed } from '../solve/lock.js';
import { labOf } from '../solve/session.js';
import { baselineAt, heldReading, perHeld } from './swap.js';

/** The noise on a cost is this many times the movement a lock that changes nothing produced. */
const NOISE_FACTOR = 2;
/** A trade is called free only where the noise on its cost is at most this (% of pot). */
const FREE_WITHIN = 0.5;

export const EXCHANGE = Object.freeze({ FREE: 0, COSTLY: 1, UNCLEAR: 2 });

function verdictOf(cost, noise) {
  if (cost < -noise) return EXCHANGE.COSTLY;
  return noise <= FREE_WITHIN ? EXCHANGE.FREE : EXCHANGE.UNCLEAR;
}

/** { cost, noise, verdict } for hands x and y trading plays at a node; cost in % of the pot per held hand. */
export function exchangeOf(session, node, x, y) {
  if (typeof lockRows !== 'function' || typeof session.run.lock !== 'function') return null;
  const lab = labOf(session);
  const base = baselineAt(lab, node);
  const { view } = base.scene;
  const plan = { node, base };
  const control = heldReading(lab, plan, [x, y], rowsAsPlayed(view, [x, y]));
  const traded = heldReading(lab, plan, [x, y], rowsAsPlayed(view, [y, x]));
  const scale = perHeld(base, [x, y]);
  const cost = (traded.range.value - control.range.value) * scale;
  const noise = Math.max(base.scene.floor, NOISE_FACTOR * Math.abs(control.range.value - base.range.value) * scale);
  return { cost, noise, verdict: verdictOf(cost, noise) };
}
