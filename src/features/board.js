// Everything about a board that does not depend on the ranges, computed once per board and kept.
// A research run over many spots on the same board pays for it once.
import { boundedCache } from '../util/arrays.js';
import { barsOf } from './bars.js';
import { flagsOf } from './flags.js';

const BOARDS_KEPT = 64;
const cached = boundedCache(BOARDS_KEPT);

/** { bars, flags } for a board's cards. */
export function boardFeatures(cards) {
  return cached(cards.join(','), () => ({ bars: barsOf(cards), flags: flagsOf(cards) }));
}
