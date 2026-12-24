// The range-level readings of the butterfly chart: which player holds more of the top and of the
// pairs, and how much of the out-of-position range is Air. Each range's share of a row is counted
// and the two are compared; nothing here looks at a single hand or at the solution.
import { BAR } from '../constants.js';

export const LEAN_NAMES = Object.freeze(['clearly OOP\'s', 'about even', 'clearly IP\'s']);
/** A difference of a sixteenth of a range in the counted rows is a clear edge (the flop's measure, used on every street). */
const CLEAR = 1 / 16;

/** The top: Two pair+ counted twice, Overpair and Top pair. */
const topOf = (bars) => 2 * bars[BAR.TWO_PAIR_PLUS] + bars[BAR.OVERPAIR] + bars[BAR.TOP_PAIR];
/** The pairs: Two pair+, Top pair and Mid pair, counted alike. */
const pairsOf = (bars) => bars[BAR.TWO_PAIR_PLUS] + bars[BAR.TOP_PAIR] + bars[BAR.MID_PAIR];

/** { edge, lean }: OOP's count less IP's, and its LEAN_NAMES index. */
function leanOf(oop, ip) {
  const edge = oop - ip;
  if (edge > CLEAR) return { edge, lean: 0 };
  return { edge, lean: edge < -CLEAR ? 2 : 1 };
}

/** { top, pairs, oopAir, rows } for the two ranges' shapes: rows is OOP's share less IP's in every bar. */
export function readingsOf(oop, ip) {
  return {
    top: leanOf(topOf(oop.bars), topOf(ip.bars)),
    pairs: leanOf(pairsOf(oop.bars), pairsOf(ip.bars)),
    oopAir: oop.bars[BAR.AIR],
    rows: oop.bars.map((share, bar) => share - ip.bars[bar])
  };
}
