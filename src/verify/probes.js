// Probes: the hands one change of a card away from a hand (the same ranks in other suits, or one
// card at another rank). Those the acting range does not hold are added to it at a very small
// weight and the spot is solved again by the same recipe, so each can be read as the solve would
// play it. A probe is the hand with one thing about it changed: how it plays shows what that thing does.
import { cardA, cardB, rankOf, suitOf } from '../cards/combos.js';
import { sceneAt } from '../pipeline.js';
import { rootRange, withVariant } from '../solve/variant.js';

/** A probe's weight, as a share of the range's heaviest hand: enough to be solved, too little to move the solve. */
const PROBE = 0.01;
const RANKS = 13;
const SUITS = 4;

const idOf = (a, b) => Math.min(a, b) + Math.max(a, b) * (Math.max(a, b) - 1) / 2;
const cardOf = (rank, suit) => rank * SUITS + suit;

/** The same two ranks in every pair of suits. */
function reSuited(a, b) {
  const out = [];
  for (let s = 0; s < SUITS; s++) for (let t = 0; t < SUITS; t++) out.push([cardOf(rankOf(a), s), cardOf(rankOf(b), t)]);
  return out;
}

/** One card kept, the other at every rank in its own suit. */
function reRanked(kept, moved) {
  return Array.from({ length: RANKS }, (_, rank) => [kept, cardOf(rank, suitOf(moved))]);
}

/** The combo ids one change away from `hand` that the board leaves possible. */
export function neighboursOf(hand, cards) {
  const [a, b] = [cardA(hand), cardB(hand)];
  const dead = new Set(cards);
  const ids = new Set();
  for (const [x, y] of [...reSuited(a, b), ...reRanked(a, b), ...reRanked(b, a)]) {
    if (x !== y && !dead.has(x) && !dead.has(y)) ids.add(idOf(x, y));
  }
  ids.delete(hand);
  return [...ids];
}

/** The acting range with every missing neighbour added as a probe; null where none is missing. */
function withMissing(session, player, ids) {
  const weights = rootRange(session, player);
  const missing = ids.filter((h) => !(weights[h] > 0));
  if (!missing.length) return null;
  const probe = PROBE * weights.reduce((a, b) => Math.max(a, b), 0);
  for (const h of missing) weights[h] = probe;
  return weights;
}

/**
 * Hands `read(on, ids)` the session to read the hand's neighbours from (the session itself, or a
 * variant holding the missing ones as probes) and the neighbours that reach the node there.
 */
export function withProbes(session, node, hand, read) {
  const { player } = sceneAt(session, node).view;
  const ids = neighboursOf(hand, session.cards);
  const reaching = (on) => ids.filter((h) => sceneAt(on, node).view.reach[player][h] > 0);
  const weights = withMissing(session, player, ids);
  if (!weights) return read(session, reaching(session));
  return withVariant(session, [{ player, weights }], (variant) => read(variant, reaching(variant)));
}
