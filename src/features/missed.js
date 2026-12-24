// Draws that have missed, read from the cards as they lie now: on a five-card board, a hand holding
// two of a suit with two on the board, or four to a straight that the board alone does not give.
// No history is used: the same cards read the same whatever order they fell in.
import { COMBOS } from '../constants.js';
import { cardA, cardB, liveCombos, rankOf, suitOf } from '../cards/combos.js';
import { CLASS_NAMES } from './bars.js';
import { NO_FACT } from './kicker.js';

export const MISSED_NAMES = Object.freeze(['missed flush draw and straight draw', 'missed flush draw', 'missed straight draw', 'no missed draw']);
export const NO_MISSED_DRAW = 3;
const MADE_UP_TO = CLASS_NAMES.indexOf('straight');
/** The ten five-rank runs as rank masks, the wheel first (ace is bit 12). */
const RUNS = [0b1000000001111, ...Array.from({ length: 9 }, (_, low) => 0b11111 << low)];

const bits = (mask) => {
  let count = 0;
  for (let m = mask; m; m &= m - 1) count++;
  return count;
};

function missedFlush(a, b, suitCount) {
  return suitOf(a) === suitOf(b) && suitCount[suitOf(a)] === 2;
}

/** Whether the hand's ranks make four of some run that the board's ranks alone do not. */
function missedStraight(a, b, boardMask) {
  const all = boardMask | (1 << rankOf(a)) | (1 << rankOf(b));
  return RUNS.some((run) => bits(all & run) === 4 && bits(boardMask & run) < 4);
}

function missedOf(ctx, h) {
  if (ctx.classes[h] <= MADE_UP_TO) return NO_MISSED_DRAW;
  const flush = missedFlush(cardA(h), cardB(h), ctx.suitCount);
  const straight = missedStraight(cardA(h), cardB(h), ctx.boardMask);
  if (flush && straight) return 0;
  if (flush) return 1;
  return straight ? 2 : NO_MISSED_DRAW;
}

function boardContext(cards, classes) {
  const suitCount = [0, 0, 0, 0];
  let boardMask = 0;
  for (const c of cards) {
    suitCount[suitOf(c)]++;
    boardMask |= 1 << rankOf(c);
  }
  return { suitCount, boardMask, classes };
}

/** Every combo's missed draw (index into MISSED_NAMES) on a five-card board; NO_FACT on shorter boards. */
export function missedDrawsOf(cards, classes) {
  const out = new Uint8Array(COMBOS).fill(NO_FACT);
  if (cards.length !== 5) return out;
  const ctx = boardContext(cards, classes);
  for (const h of liveCombos(cards)) out[h] = missedOf(ctx, h);
  return out;
}
