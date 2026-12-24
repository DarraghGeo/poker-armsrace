// Each combo's bar on a board. A bar is read from the hand's own cards against the board's ranks:
// - a hand that makes trips or better beyond what the board gives everyone is Two pair+;
// - two pair is Two pair+ on an unpaired board; on a paired board it plays as the pair it holds;
// - a held pair goes by where it sits among the board's ranks; two held pairs go by the higher;
// - everything else is Air.
import { evaluateCards, categoryOf } from 'poker-flopsolve';
import { BAR, CATEGORY, COMBOS, NO_BAR } from '../constants.js';
import { cardA, cardB, liveCombos, rankOf } from '../cards/combos.js';

/** The board's distinct ranks, highest first. */
function distinctRanks(cards) {
  return [...new Set(Array.from(cards, rankOf))].sort((x, y) => y - x);
}

/** The category a board under five cards gives everyone, by how many of its cards repeat a rank. */
const SHARED_CATEGORY = [CATEGORY.HIGH_CARD, CATEGORY.PAIR, CATEGORY.TRIPS, CATEGORY.QUADS];

/** What the board alone makes: { category, value }. Under five cards no straight or flush is shared (value -1). */
function boardStrength(cards, ranks) {
  if (cards.length < 5) return { category: SHARED_CATEGORY[cards.length - ranks.length], value: -1 };
  const value = evaluateCards(cards);
  return { category: categoryOf(value), value };
}

/** Whether a hand's made hand is its own: a higher category than the board's, or a better straight or higher. */
function beyondBoard(value, category, own) {
  if (category > own.category) return true;
  return category >= CATEGORY.STRAIGHT && value > own.value;
}

function pocketBar(rank, ranks) {
  let above = 0;
  while (above < ranks.length && ranks[above] > rank) above++;
  if (above === 0) return BAR.OVERPAIR;
  if (above === ranks.length) return BAR.LOW_PAIR;
  return above <= 2 ? BAR.MID_PAIR : BAR.LOW_PAIR;
}

function pairedRankBar(index, count) {
  if (index === 0) return BAR.TOP_PAIR;
  if (index === count - 1) return BAR.LOW_PAIR;
  return index <= 2 ? BAR.MID_PAIR : BAR.LOW_PAIR;
}

/** The bar of the pair a hand holds, or Air. */
function pairBar(ra, rb, ranks) {
  if (ra === rb) return pocketBar(ra, ranks);
  const index = ranks.findIndex((r) => r === ra || r === rb);
  return index < 0 ? BAR.AIR : pairedRankBar(index, ranks.length);
}

function barOfCombo(ctx, a, b) {
  ctx.seven[ctx.size] = a;
  ctx.seven[ctx.size + 1] = b;
  const value = evaluateCards(ctx.seven);
  const category = categoryOf(value);
  if (category >= CATEGORY.TRIPS && beyondBoard(value, category, ctx.own)) return BAR.TWO_PAIR_PLUS;
  if (category === CATEGORY.TWO_PAIR && !ctx.paired) return BAR.TWO_PAIR_PLUS;
  return pairBar(rankOf(a), rankOf(b), ctx.ranks);
}

function boardContext(cards) {
  const ranks = distinctRanks(cards);
  const seven = new Uint8Array(cards.length + 2);
  seven.set(cards);
  return { ranks, seven, size: cards.length, paired: ranks.length < cards.length, own: boardStrength(cards, ranks) };
}

/** Every combo's bar on the board (card numbers): an Int8Array by combo id, NO_BAR for a dead combo. */
export function barsOf(cards) {
  const bars = new Int8Array(COMBOS).fill(NO_BAR);
  const ctx = boardContext(cards);
  for (const h of liveCombos(cards)) bars[h] = barOfCombo(ctx, cardA(h), cardB(h));
  return bars;
}
