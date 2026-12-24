// Everything about a board that does not depend on the ranges, computed once per board and kept.
// A research run over many spots on the same board pays for it once.
import { boundedCache } from '../util/arrays.js';
import { classify } from './bars.js';
import { flagsOf } from './flags.js';
import { backdoorsOf, drawsOf, highCardsOf, kindsOf, overcardsOf, suitCardsOf } from './held.js';
import { kickersOf } from './kicker.js';
import { missedDrawsOf } from './missed.js';

const BOARDS_KEPT = 64;
const cached = boundedCache(BOARDS_KEPT);

function build(cards) {
  const flags = flagsOf(cards);
  const kinds = classify(cards);
  return {
    ...kinds, flags, missed: missedDrawsOf(cards, kinds.classes),
    kind: kindsOf(cards, kinds), highCard: highCardsOf(cards, kinds.bars),
    kicker: kickersOf(cards), overcards: overcardsOf(cards),
    draw: drawsOf(cards, flags), backdoors: backdoorsOf(cards, flags), suitCard: suitCardsOf(cards)
  };
}

/** The board's columns by combo: bars, classes, kind, highCard, flags, kicker, overcards, draw, backdoors, suitCard, missed. */
export const boardFeatures = (cards) => cached(cards.join(','), () => build(cards));
