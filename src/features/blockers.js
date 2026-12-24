// What a hand's cards take out of the other range: how much of their strongest quarter and of their
// weakest half (by equity) it blocks, read as thirds of the acting range. The share blocked is
// poker-rangeman's blockedShare.
import { blockedShare } from 'poker-rangeman/core';
import { COMBOS } from '../constants.js';
import { RANGEMAN_ID } from '../cards/rangeman.js';
import { thirdsOf } from './place.js';

export const BLOCK_NAMES = Object.freeze(['blocks', 'neutral', 'does not block']);
const STRONG_SHARE = 0.25;
const WEAK_SHARE = 0.5;

/** Their hands sorted by equity, strongest first (or weakest first). */
function ranked(weight, equity, strongestFirst) {
  const ids = [];
  for (let h = 0; h < COMBOS; h++) if (weight[h] > 0 && Number.isFinite(equity[h])) ids.push(h);
  const sign = strongestFirst ? -1 : 1;
  return ids.sort((x, y) => sign * (equity[x] - equity[y]));
}

/** The weights (in poker-rangeman's order) of the first `share` of a ranked list, by weight. */
function sliceWeights(ids, weight, share) {
  let total = 0;
  for (const h of ids) total += weight[h];
  const out = new Float64Array(COMBOS);
  let seen = 0;
  for (const h of ids) {
    if (seen >= share * total) break;
    out[RANGEMAN_ID[h]] = weight[h];
    seen += weight[h];
  }
  return out;
}

/** Each combo's blocked share of a slice, by this package's ids. */
function blockedOf(slice) {
  const shares = blockedShare(RANGEMAN_ID, slice);
  return Float64Array.from(shares);
}

/**
 * { strong, weak }: every acting hand's third (index into BLOCK_NAMES) by how much of their strongest
 * quarter and weakest half it blocks. side: { own, their } weights; `theirEquity` is their equity per hand.
 */
export function blockersOf(side, theirEquity) {
  const strong = sliceWeights(ranked(side.their, theirEquity, true), side.their, STRONG_SHARE);
  const weak = sliceWeights(ranked(side.their, theirEquity, false), side.their, WEAK_SHARE);
  return { strong: thirdsOf(side.own, blockedOf(strong)), weak: thirdsOf(side.own, blockedOf(weak)) };
}
