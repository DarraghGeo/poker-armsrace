// Everything about a board that does not depend on the ranges, computed once per board and kept.
// A research run over many spots on the same board pays for it once.
import { boundedCache } from '../util/arrays.js';
import { classify } from './bars.js';
import { flagsOf } from './flags.js';
import { backdoorsOf, drawsOf, overcardsOf, suitCardsOf } from './held.js';
import { kickersOf } from './kicker.js';

const BOARDS_KEPT = 64;
const cached = boundedCache(BOARDS_KEPT);

function build(cards) {
  const flags = flagsOf(cards);
  return {
    ...classify(cards), flags,
    kicker: kickersOf(cards), overcards: overcardsOf(cards),
    draw: drawsOf(cards, flags), backdoors: backdoorsOf(cards, flags), suitCard: suitCardsOf(cards)
  };
}

/** The board's columns by combo: bars, classes, flags, kicker, overcards, draw, backdoors, suitCard. */
export const boardFeatures = (cards) => cached(cards.join(','), () => build(cards));
