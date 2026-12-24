// Each combo's bar on a board, as the butterfly chart draws it. The hand classes are poker-rangeman's
// (Board.handClasses, strongest first); each bar takes a run of them. Two pair on a paired board
// plays as the pair the hand holds, read from poker-extval's pair flags.
import { Board } from 'poker-rangeman/core';
import { formatCard } from 'poker-flopsolve';
import { BAR, COMBOS, NO_BAR } from '../constants.js';
import { cardA, cardB, comboOf, rankOf } from '../cards/combos.js';
import { RANGEMAN_ID, fullRange } from '../cards/rangeman.js';

const { TWO_PAIR_PLUS: TOP, OVERPAIR, TOP_PAIR, MID_PAIR, LOW_PAIR, AIR } = BAR;

/** The bar each poker-rangeman hand class belongs to. */
export const BAR_OF_CLASS = Object.freeze({
  straightFlush: TOP, quads: TOP, fullHouse: TOP, flush: TOP, straight: TOP, set: TOP, trips: TOP, twoPair: TOP,
  overpair: OVERPAIR,
  topPair: TOP_PAIR,
  pocketPair12: MID_PAIR, secondPair: MID_PAIR, pocketPair23: MID_PAIR, thirdPair: MID_PAIR,
  pocketPair34: LOW_PAIR, fourthPair: LOW_PAIR, pocketPair45: LOW_PAIR, bottomPair: LOW_PAIR, underpair: LOW_PAIR,
  flushDraw: AIR, oesd: AIR, gutshot: AIR, aceHigh: AIR, kingHigh: AIR, air: AIR
});

/** On a paired board, the bar of the pair a two-pair hand holds, by poker-extval's flag for it. */
const HELD_PAIR_BARS = [['isOverPair', OVERPAIR], ['isTopPair', TOP_PAIR], ['isMiddlePair', MID_PAIR], ['isBottomPair', LOW_PAIR], ['isUnderPair', LOW_PAIR]];

/** Two pair on a paired board: the held pair's bar; two held pairs go by the higher card. */
function heldPairBar(ctx, h) {
  for (const [flag, bar] of HELD_PAIR_BARS) if (ctx.board.has(RANGEMAN_ID[h], flag)) return bar;
  const higher = Math.max(rankOf(cardA(h)), rankOf(cardB(h)));
  return higher === ctx.topRank ? TOP_PAIR : MID_PAIR;
}

function barOfClass(ctx, name, h) {
  if (name === 'twoPair' && ctx.paired) return heldPairBar(ctx, h);
  return BAR_OF_CLASS[name] ?? AIR;
}

function boardContext(cards) {
  const ranks = Array.from(cards, rankOf);
  const board = Board.fromSync(Array.from(cards, formatCard));
  return { board, topRank: Math.max(...ranks), paired: new Set(ranks).size < ranks.length };
}

/** Every combo's bar on the board (card numbers): an Int8Array by combo id, NO_BAR for a dead combo. */
export function barsOf(cards) {
  const bars = new Int8Array(COMBOS).fill(NO_BAR);
  const ctx = boardContext(cards);
  const { classes } = ctx.board.handClasses(fullRange());
  for (const name of Object.keys(classes)) {
    for (const hand of classes[name].combos) {
      const h = comboOf(hand);
      bars[h] = barOfClass(ctx, name, h);
    }
  }
  return bars;
}
