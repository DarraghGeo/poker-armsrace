// Why two hands play differently. On the river two hands can differ in only two ways: which of the
// other range's hands each beats, and which each makes less likely by the cards it holds. Each way
// is taken out in turn (the hands that tell the two apart that way are removed from the other range,
// and the spot is solved again by the same recipe) to see whether the two hands then play alike.
// Hands that tell them apart both ways at once are removed separately, and a control removes as
// much of hands that tell them apart in no way. Internal.
import { evaluateCards } from 'poker-flopsolve';
import { COMBOS } from '../constants.js';
import { cardA, cardB, sharesCard } from '../cards/combos.js';
import { playDistance } from '../explain/compare.js';
import { sceneAt } from '../pipeline.js';
import { rootRange, withVariant } from '../solve/variant.js';

/** Every hand's strength with the board as it stands (higher is ahead; on the river, wins); -1 where it holds a board card. */
export function strengthsOf(cards) {
  const dead = new Set(cards);
  const out = new Int32Array(COMBOS).fill(-1);
  for (let h = 0; h < COMBOS; h++) {
    if (dead.has(cardA(h)) || dead.has(cardB(h))) continue;
    out[h] = evaluateCards([...cards, cardA(h), cardB(h)]);
  }
  return out;
}

/** How their hand `o` tells x and y apart: 0 not at all, 1 by strength only, 2 by cards only, 3 by both. */
function tellOf(rank, plan, o) {
  const strength = Math.sign(rank[plan.x] - rank[o]) !== Math.sign(rank[plan.y] - rank[o]);
  const cards = sharesCard(plan.x, o) !== sharesCard(plan.y, o);
  return (strength ? 1 : 0) + (cards ? 2 : 0);
}

const total = (weights) => weights.reduce((a, b) => a + b, 0);

/**
 * Their range with the hands `drop(o)` picks removed: { removed, distance } after solving again.
 * A removal that takes nothing, or the whole range, cannot be solved and leaves the distance as it was.
 */
function without(session, plan, drop) {
  const before = rootRange(session, plan.other);
  const weights = before.map((w, o) => (drop(o) ? 0 : w));
  const removed = 1 - total(weights) / total(before);
  if (removed === 0 || removed === 1) return { removed, distance: plan.distance };
  const distance = withVariant(session, [{ player: plan.other, weights }], (variant) => playDistance(sceneAt(variant, plan.node).view, plan.x, plan.y));
  return { removed, distance };
}

/** Picks hands that tell the two apart in no way, spread evenly, up to `share` of their range. */
function controlPick(session, plan, tells, share) {
  const before = rootRange(session, plan.other);
  const goal = share * total(before);
  const picked = new Set();
  let weight = 0;
  for (let step = 7, o = 0; weight < goal && picked.size < COMBOS; o = (o + step) % COMBOS) {
    if (picked.has(o) || tells[o] !== 0 || !(before[o] > 0)) { picked.add(o); continue; }
    picked.add(o);
    weight += before[o];
  }
  return (o) => picked.has(o) && tells[o] === 0 && before[o] > 0;
}

/**
 * { distance, strength, cards, both, control } for two hands at a river node: how far apart they
 * play, then { removed, distance } with each kind of telling hand removed from the other range:
 * those that tell the two apart by strength only, by cards only, and by both at once. `control`
 * removes as much of hands that tell them apart in no way, to show what any removal of that size
 * does. Null before the river, where a hand's strength is not settled.
 */
export function apartOf(session, node, x, y) {
  if (session.cards.length !== 5) return null;
  const { view } = sceneAt(session, node);
  const plan = { node, x, y, other: 1 - view.player, distance: playDistance(view, x, y) };
  const rank = strengthsOf(session.cards);
  const tells = Uint8Array.from({ length: COMBOS }, (_, o) => (rank[o] < 0 ? 0 : tellOf(rank, plan, o)));
  const tests = { strength: without(session, plan, (o) => tells[o] === 1), cards: without(session, plan, (o) => tells[o] === 2), both: without(session, plan, (o) => tells[o] === 3) };
  const largest = Math.max(tests.strength.removed, tests.cards.removed, tests.both.removed);
  return { distance: plan.distance, ...tests, control: without(session, plan, controlPick(session, plan, tells, largest)) };
}
