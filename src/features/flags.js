// poker-extval's flags for every combo on a board, as flat columns by combo id. One call classifies
// the whole deck; the rest of the package reads flags with has().
import { FLAGS, board as evalBoard, hasFlag } from 'poker-extval';
import { formatCard } from 'poker-flopsolve';
import { COMBOS } from '../constants.js';
import { COMBO_NAMES, liveCombos } from '../cards/combos.js';

export { FLAGS };

/** The board's cards as poker-extval takes them: ['Ks', '7d', '2c']. */
const cardNames = (cards) => Array.from(cards, formatCard);

/** { lo, hi, score }: Int32Arrays by combo id; zero for dead combos. `score` orders hands by made strength. */
export function flagsOf(cards) {
  const live = liveCombos(cards);
  const found = evalBoard(cardNames(cards)).classifyAll(Array.from(live, (h) => COMBO_NAMES[h]));
  const out = { lo: new Int32Array(COMBOS), hi: new Int32Array(COMBOS), score: new Int32Array(COMBOS) };
  for (let i = 0; i < live.length; i++) {
    out.lo[live[i]] = found.lo[i];
    out.hi[live[i]] = found.hi[i];
    out.score[live[i]] = found.score[i];
  }
  return out;
}

/** Whether combo `h` has a flag (one of FLAGS). */
export const has = (flags, h, flag) => hasFlag(flags.lo[h], flags.hi[h], flag);
