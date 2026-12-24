// A range as the butterfly chart shows it: the share of its weight in each bar, and the share that
// holds a missed draw.
import { BAR_COUNT, COMBOS } from '../constants.js';
import { NO_MISSED_DRAW } from './missed.js';

/** { bars: share per bar, missedDraws: share } for a weight column on a board's columns. */
export function shapeOf(weight, board) {
  const bars = new Float64Array(BAR_COUNT);
  let missed = 0;
  let total = 0;
  for (let h = 0; h < COMBOS; h++) {
    if (!(weight[h] > 0) || board.bars[h] < 0) continue;
    total += weight[h];
    bars[board.bars[h]] += weight[h];
    if (board.missed[h] < NO_MISSED_DRAW) missed += weight[h];
  }
  const share = (x) => (total > 0 ? x / total : 0);
  return { bars: Array.from(bars, share), missedDraws: share(missed) };
}
