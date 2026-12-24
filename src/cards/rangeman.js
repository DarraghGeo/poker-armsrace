// The bridge to poker-rangeman, which numbers the 1,326 combos differently from poker-flopsolve.
// Everything outside this file speaks poker-flopsolve's ids.
import { HAND_STRINGS, Range, ready as rangemanReady } from 'poker-rangeman/core';
import { COMBOS } from '../constants.js';
import { comboOf } from './combos.js';

/** poker-rangeman's id for each combo, by this package's id. */
export const RANGEMAN_ID = new Uint16Array(COMBOS);
for (let rm = 0; rm < COMBOS; rm++) RANGEMAN_ID[comboOf(HAND_STRINGS[rm])] = rm;

/** Resolves once poker-rangeman's evaluators are loaded. Must be awaited before any analysis. */
export const ready = () => rangemanReady();

/** A weight column (by this package's ids) as a poker-rangeman Range. */
export function rangeOf(weights) {
  const out = new Float64Array(COMBOS);
  for (let h = 0; h < COMBOS; h++) out[RANGEMAN_ID[h]] = weights[h];
  return new Range(out);
}

/** Every combo at full weight. */
export const fullRange = () => new Range(new Float64Array(COMBOS).fill(1));
