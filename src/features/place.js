// A hand's place inside its bar: the bar's hands ranked by a strength column and cut into thirds
// by range weight, strongest first.
import { BAR_COUNT, COMBOS, NO_PLACE } from '../constants.js';

/** The combos of each bar that the range holds. */
function membersByBar(bars, weight) {
  const members = Array.from({ length: BAR_COUNT }, () => []);
  for (let h = 0; h < COMBOS; h++) if (bars[h] >= 0 && weight[h] > 0) members[bars[h]].push(h);
  return members;
}

/** The weight of the run of equally strong hands starting at `from`, and where the run ends. */
function tiedRun(ids, from, col) {
  let end = from;
  let mass = 0;
  while (end < ids.length && col.strength[ids[end]] === col.strength[ids[from]]) mass += col.weight[ids[end++]];
  return { end, mass };
}

/** Cuts one bar's hands, sorted strongest first, into thirds by weight. Equally strong hands share a place. */
function cutInThirds(ids, col, place) {
  let total = 0;
  for (const h of ids) total += col.weight[h];
  let seen = 0;
  for (let i = 0; i < ids.length;) {
    const run = tiedRun(ids, i, col);
    const third = Math.min(2, Math.floor(3 * (seen + run.mass / 2) / total));
    while (i < run.end) place[ids[i++]] = third;
    seen += run.mass;
  }
}

/** Every held combo's place in its bar (PLACE), NO_PLACE elsewhere. Higher `strength` is stronger. */
export function placesOf(bars, weight, strength) {
  const place = new Uint8Array(COMBOS).fill(NO_PLACE);
  for (const ids of membersByBar(bars, weight)) {
    ids.sort((x, y) => strength[y] - strength[x]);
    cutInThirds(ids, { weight, strength }, place);
  }
  return place;
}

/** Every held combo's third of the whole range by `strength`, highest first; NO_PLACE elsewhere. */
export function thirdsOf(weight, strength) {
  const third = new Uint8Array(COMBOS).fill(NO_PLACE);
  const ids = [];
  for (let h = 0; h < COMBOS; h++) if (weight[h] > 0) ids.push(h);
  ids.sort((x, y) => strength[y] - strength[x]);
  cutInThirds(ids, { weight, strength }, third);
  return third;
}
