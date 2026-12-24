// Shared constants. Every per-hand column in this package is indexed by poker-flopsolve's combo id.

/** Two-card hands in a deck. */
export const COMBOS = 1326;
export const CARDS = 52;

/** The six bars of the chart, strongest first. */
export const BAR = Object.freeze({ TWO_PAIR_PLUS: 0, OVERPAIR: 1, TOP_PAIR: 2, MID_PAIR: 3, LOW_PAIR: 4, AIR: 5 });
export const BAR_NAMES = Object.freeze(['Two pair+', 'Overpair', 'Top pair', 'Mid pair', 'Low pair', 'Air']);
export const BAR_COUNT = BAR_NAMES.length;
/** A combo that cannot be held on the board. */
export const NO_BAR = -1;

/** A hand's place inside its bar. */
export const PLACE = Object.freeze({ STRONGEST: 0, MIDDLE: 1, WEAKEST: 2 });
export const NO_PLACE = 255;

/** How firmly the solve fixes a hand's play (internal; never shown in an explanation). */
export const STANDING = Object.freeze({ ABSENT: 0, FORCED: 1, INDIFFERENT: 2, UNRESOLVED: 3 });

/** Made-hand categories, as poker-flopsolve's evaluator numbers them. */
export const CATEGORY = Object.freeze({ HIGH_CARD: 0, PAIR: 1, TWO_PAIR: 2, TRIPS: 3, STRAIGHT: 4, QUADS: 7 });
