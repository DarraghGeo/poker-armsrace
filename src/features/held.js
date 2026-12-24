// What a hand's own cards are against the board: overcards, draws, backdoors, and a card of the
// suit on a flush board. Draws and backdoors are poker-extval's flags, read into one value each.
import { BAR, COMBOS } from '../constants.js';
import { cardA, cardB, liveCombos, rankOf, suitOf } from '../cards/combos.js';
import { FLAGS, has } from './flags.js';
import { NO_FACT } from './kicker.js';

export const OVERCARD_NAMES = Object.freeze(['no overcard', 'one overcard', 'two overcards']);
export const DRAW_NAMES = Object.freeze(['flush draw and straight draw', 'nut flush draw', 'flush draw', 'open-ended straight draw', 'gutshot', 'no draw']);
export const BACKDOOR_NAMES = Object.freeze(['both backdoors', 'backdoor flush draw', 'backdoor straight draw', 'no backdoor']);
export const HIGH_CARD_NAMES = Object.freeze(['ace high', 'king high', 'queen high or lower']);
export const SUIT_CARD_NAMES = Object.freeze(['nut card of the suit', 'a card of the suit', 'no card of the suit']);

/** The first flag of `order` a combo has, as its index; `order.length` where it has none. */
function firstFlag(flags, h, order) {
  for (let i = 0; i < order.length; i++) if (has(flags, h, order[i])) return i;
  return order.length;
}

/** A column by combo for the live combos of a board, from `valueOf(h)`; NO_FACT for dead combos. */
function column(cards, valueOf) {
  const out = new Uint8Array(COMBOS).fill(NO_FACT);
  for (const h of liveCombos(cards)) out[h] = valueOf(h);
  return out;
}

export function overcardsOf(cards) {
  const top = Math.max(...Array.from(cards, rankOf));
  return column(cards, (h) => (rankOf(cardA(h)) > top) + (rankOf(cardB(h)) > top));
}

const DRAW_ORDER = [FLAGS.isComboDraw, FLAGS.isNutFlushDraw, FLAGS.isFlushDraw, FLAGS.isOpenEndedStraightDraw, FLAGS.isDoubleGutshot, FLAGS.isInsideStraightDraw];
/** firstFlag's index over DRAW_ORDER as an index into DRAW_NAMES (a double gutshot counts as open-ended). */
const DRAW_VALUE = [0, 1, 2, 3, 3, 4, 5];

/** Draws, before the river only. */
export function drawsOf(cards, flags) {
  if (cards.length === 5) return new Uint8Array(COMBOS).fill(NO_FACT);
  return column(cards, (h) => DRAW_VALUE[firstFlag(flags, h, DRAW_ORDER)]);
}

const BACKDOOR_ORDER = [FLAGS.isBackdoorComboDraw, FLAGS.isBackdoorFlushDraw, FLAGS.isBackdoorStraightDraw];

/** Backdoors, on the flop only. */
export function backdoorsOf(cards, flags) {
  if (cards.length !== 3) return new Uint8Array(COMBOS).fill(NO_FACT);
  return column(cards, (h) => firstFlag(flags, h, BACKDOOR_ORDER));
}

/** The suit with three or more board cards, or -1. */
function flushSuit(cards) {
  const count = [0, 0, 0, 0];
  for (const c of cards) count[suitOf(c)]++;
  return count.findIndex((n) => n >= 3);
}

/** The highest rank of `suit` not on the board. */
function nutRank(cards, suit) {
  const taken = new Set(Array.from(cards).filter((c) => suitOf(c) === suit).map(rankOf));
  let rank = 12;
  while (taken.has(rank)) rank--;
  return rank;
}

function suitCardOf(a, b, suit, nut) {
  const holdsA = suitOf(a) === suit;
  const holdsB = suitOf(b) === suit;
  if (!holdsA && !holdsB) return 2;
  const isNut = (holdsA && rankOf(a) === nut) || (holdsB && rankOf(b) === nut);
  return isNut ? 0 : 1;
}

/** A card of the suit, on boards with three or more of one suit. */
export function suitCardsOf(cards) {
  const suit = flushSuit(cards);
  if (suit < 0) return new Uint8Array(COMBOS).fill(NO_FACT);
  const nut = nutRank(cards, suit);
  return column(cards, (h) => suitCardOf(cardA(h), cardB(h), suit, nut));
}

const ACE = 12;

/** 0 ace high, 1 king high, 2 lower, by the hand's higher card. */
const highCardOf = (a, b) => Math.min(2, ACE - Math.max(rankOf(a), rankOf(b)));

/** The high card of hands in the Air bar; NO_FACT for the rest. */
export function highCardsOf(cards, bars) {
  return column(cards, (h) => (bars[h] === BAR.AIR ? highCardOf(cardA(h), cardB(h)) : NO_FACT));
}

/** The made-hand kind (a class index) of hands above the Air bar; NO_FACT for Air, whose draws and high card say it. */
export function kindsOf(cards, kinds) {
  return column(cards, (h) => (kinds.bars[h] === BAR.AIR ? NO_FACT : kinds.classes[h]));
}
