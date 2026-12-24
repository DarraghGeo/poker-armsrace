// What a hand's cards take out of the other range: how much of their strongest quarter and of their
// weakest half (by equity) it blocks, read as thirds of the acting range. The share blocked is
// poker-rangeman's blockedShare.
import { blockedShare } from 'poker-rangeman/core';
import { COMBOS } from '../constants.js';
import { RANGEMAN_ID } from '../cards/rangeman.js';
import { NO_FACT } from './kicker.js';
import { NO_MISSED_DRAW } from './missed.js';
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

/** Their missed draws need at least this share of their range for blocking them to be a fact. */
const MISSED_WORTH = 0.03;

/** Their weights on hands holding a missed draw (poker-rangeman's order), and the share of their range that is. */
function missedSlice(their, missed) {
  const out = new Float64Array(COMBOS);
  let held = 0;
  let total = 0;
  for (let h = 0; h < COMBOS; h++) {
    total += their[h];
    if (!(their[h] > 0) || missed[h] >= NO_MISSED_DRAW) continue;
    out[RANGEMAN_ID[h]] = their[h];
    held += their[h];
  }
  return { slice: out, share: total > 0 ? held / total : 0 };
}

/** Every acting hand's third by how much of their missed draws it blocks; NO_FACT where they hold too few. */
function missedBlocks(side, missed) {
  const { slice, share } = missedSlice(side.their, missed);
  if (share < MISSED_WORTH) return new Uint8Array(COMBOS).fill(NO_FACT);
  return thirdsOf(side.own, blockedOf(slice));
}

/**
 * { strong, weak, missed }: every acting hand's third (index into BLOCK_NAMES) by how much it blocks
 * of their strongest quarter, their weakest half and their missed draws. side: { own, their }
 * weights; their: { equity, missed } columns for their hands.
 */
export function blockersOf(side, their) {
  const strong = sliceWeights(ranked(side.their, their.equity, true), side.their, STRONG_SHARE);
  const weak = sliceWeights(ranked(side.their, their.equity, false), side.their, WEAK_SHARE);
  return { strong: thirdsOf(side.own, blockedOf(strong)), weak: thirdsOf(side.own, blockedOf(weak)), missed: missedBlocks(side, their.missed) };
}
