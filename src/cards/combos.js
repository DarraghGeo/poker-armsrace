// Cards and combos, in poker-flopsolve's numbering: card = rank × 4 + suit (suits s h d c, 2s = 0);
// combo = lo + hi(hi − 1)/2. Tables are built once at load.
import { COMBO_CARDS, comboIndex, formatCombo, parseCards } from 'poker-flopsolve';
import { CARDS, COMBOS } from '../constants.js';

export const rankOf = (card) => card >> 2;
export const suitOf = (card) => card & 3;
/** A combo's two cards: the lower-numbered, then the higher. */
export const cardA = (combo) => COMBO_CARDS[2 * combo];
export const cardB = (combo) => COMBO_CARDS[2 * combo + 1];

/** Every combo's name ('AhKd'), by id. */
export const COMBO_NAMES = Object.freeze(Array.from({ length: COMBOS }, (_, i) => formatCombo(i)));

/** A combo's id from its name, in either card order. */
export function comboOf(name) {
  const cards = parseCards(name);
  if (cards.length !== 2 || cards[0] === cards[1]) throw new RangeError(`not a two-card hand: ${name}`);
  return comboIndex(cards[0], cards[1]);
}

/** Card numbers from 'Ks7d2c'. */
export const cardsOf = (text) => Uint8Array.from(parseCards(text));

/** 1 for each card in `cards`, by card number. */
export function cardMask(cards) {
  const mask = new Uint8Array(CARDS);
  for (let i = 0; i < cards.length; i++) mask[cards[i]] = 1;
  return mask;
}

/** The combos that hold no card of `cards`, ascending. */
export function liveCombos(cards) {
  const dead = cardMask(cards);
  const live = [];
  for (let h = 0; h < COMBOS; h++) if (!dead[cardA(h)] && !dead[cardB(h)]) live.push(h);
  return Uint16Array.from(live);
}

/** Whether two combos share a card. */
export function sharesCard(x, y) {
  const a = cardA(x);
  const b = cardB(x);
  return a === cardA(y) || a === cardB(y) || b === cardA(y) || b === cardB(y);
}

/** A hand's name without its suits: "QTo", "QTs" or "88". Suits alone do not make a different hand. */
export function shapeOf(name) {
  const [r1, s1, r2, s2] = name;
  if (r1 === r2) return r1 + r2;
  return `${r1}${r2}${s1 === s2 ? 's' : 'o'}`;
}

const RANK_CHARS = '23456789TJQKA';
const SUIT_CHARS = 'shdc';
/** A card's name ('Ad'). */
export const cardName = (card) => RANK_CHARS[rankOf(card)] + SUIT_CHARS[suitOf(card)];
