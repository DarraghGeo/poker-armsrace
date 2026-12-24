// Equity against a range, from poker-rangeman (exact after the flop), and the rough standing a
// player would name for it. The explanation uses the band, never the number.
import { formatCard } from 'poker-flopsolve';
import { COMBOS } from '../constants.js';
import { RANGEMAN_ID, rangeOf } from '../cards/rangeman.js';

/**
 * The standing bands, weakest first: 0 to 15, 16 to 30, 31 to 45, 46 to 55, 56 to 70, 71 to 85 and
 * 86 to 100, in whole percent of equity. BAND_STARTS is the first percent of each band after the first.
 */
export const STANDING_BANDS = Object.freeze(['way behind', 'behind', 'slightly behind', 'even', 'slightly ahead', 'ahead', 'way ahead']);
const BAND_STARTS = [16, 31, 46, 56, 71, 86];

/** Every hand's equity (0 to 1) for `own` weights against `their` weights on the board; NaN where it has none. */
export function equityOf(cards, own, their) {
  const side = rangeOf(own).vsSync(rangeOf(their), Array.from(cards, formatCard)).hero;
  const equity = new Float32Array(COMBOS).fill(NaN);
  for (let h = 0; h < COMBOS; h++) {
    const rm = RANGEMAN_ID[h];
    const seen = side.win[rm] + side.tie[rm] + side.lose[rm];
    if (seen > 0) equity[h] = (side.win[rm] + side.tie[rm] / 2) / seen;
  }
  return equity;
}

/** The index in STANDING_BANDS of an equity. */
export function bandOf(equity) {
  const percent = Math.round(equity * 100);
  let band = 0;
  while (band < BAND_STARTS.length && percent >= BAND_STARTS[band]) band++;
  return band;
}
