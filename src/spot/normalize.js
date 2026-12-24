// The input spot, checked once and frozen, so no later stage has to validate.
import { cardsOf } from '../cards/combos.js';

/** The betting options passed through to the solver untouched. */
const BETTING_KEYS = ['betSizes', 'raiseSizes', 'maxRaises', 'allowAllIn', 'allInThreshold', 'noDonk'];

function fail(message) {
  throw new TypeError(`spot: ${message}`);
}

function boardCards(board) {
  if (typeof board !== 'string') fail('board must be text like "Ks7d2c"');
  const cards = cardsOf(board);
  if (cards.length < 3 || cards.length > 5) fail('board must have 3 to 5 cards');
  if (new Set(cards).size !== cards.length) fail('board repeats a card');
  return cards;
}

function positive(value, name) {
  if (!(value > 0) || !Number.isFinite(value)) fail(`${name} must be a positive number`);
  return value;
}

function range(value, name) {
  if (typeof value === 'string' && value.length > 0) return value;
  if (value instanceof Float64Array && value.length === 1326) return value;
  return fail(`${name} must be range notation or a Float64Array(1326)`);
}

function bettingOf(input) {
  const betting = {};
  for (const key of BETTING_KEYS) if (input[key] !== undefined) betting[key] = input[key];
  return Object.freeze(betting);
}

/** { board, cards, pot, stack, oop, ip, betting }, frozen. Throws a TypeError on a bad spot. */
export function normalizeSpot(input) {
  if (!input || typeof input !== 'object') fail('expected an object');
  return Object.freeze({
    board: input.board,
    cards: boardCards(input.board),
    pot: positive(input.pot, 'pot'),
    stack: positive(input.stack, 'stack'),
    oop: range(input.oop, 'oop'),
    ip: range(input.ip, 'ip'),
    betting: bettingOf(input.betting ?? input)
  });
}

/** The spot as poker-flopsolve's defineSpot takes it. */
export const solverConfig = (spot) => ({ board: spot.board, pot: spot.pot, stack: spot.stack, oop: spot.oop, ip: spot.ip, ...spot.betting });
