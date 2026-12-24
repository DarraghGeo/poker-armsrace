// The kicker of a hand that pairs a board card: top (no better kicker is possible on this board),
// good (one or two are) or weak (three or more).
import { COMBOS } from '../constants.js';
import { cardA, cardB, liveCombos, rankOf } from '../cards/combos.js';

export const KICKER_NAMES = Object.freeze(['top kicker', 'good kicker', 'weak kicker']);
export const NO_FACT = 255;
const ACE = 12;
/** A kicker with at most this many better ones possible is good. */
const GOOD_UP_TO = 2;

/** How many ranks above `kicker` could be a kicker: not the paired rank, not a board rank. */
function betterKickers(kicker, onBoard) {
  let better = 0;
  for (let r = kicker + 1; r <= ACE; r++) if (!onBoard[r]) better++;
  return better;
}

function kickerOf(ra, rb, onBoard) {
  if (ra === rb || onBoard[ra] === onBoard[rb]) return NO_FACT;
  const better = betterKickers(onBoard[ra] ? rb : ra, onBoard);
  if (better === 0) return 0;
  return better <= GOOD_UP_TO ? 1 : 2;
}

/** Every combo's kicker (index into KICKER_NAMES) where exactly one of its cards pairs the board; NO_FACT elsewhere. */
export function kickersOf(cards) {
  const onBoard = new Uint8Array(13);
  for (const c of cards) onBoard[rankOf(c)] = 1;
  const out = new Uint8Array(COMBOS).fill(NO_FACT);
  for (const h of liveCombos(cards)) out[h] = kickerOf(rankOf(cardA(h)), rankOf(cardB(h)), onBoard);
  return out;
}
