// A hand's place inside its bar: the bar's hands ranked by a strength column and cut into thirds
// by range weight, strongest first.
import { BAR_COUNT, COMBOS, NO_PLACE } from '../constants.js';

/** The combos of each bar that the range holds. */
function membersByBar(bars, weight) {
  const members = Array.from({ length: BAR_COUNT }, () => []);
  for (let h = 0; h < COMBOS; h++) if (bars[h] >= 0 && weight[h] > 0) members[bars[h]].push(h);
  return members;
}

/** Cuts one bar's hands, already sorted strongest first, into thirds by weight. */
function cutInThirds(ids, weight, place) {
  let total = 0;
  for (const h of ids) total += weight[h];
  let seen = 0;
  for (const h of ids) {
    const mid = seen + weight[h] / 2;
    place[h] = Math.min(2, Math.floor(3 * mid / total));
    seen += weight[h];
  }
}

/** Every held combo's place in its bar (PLACE), NO_PLACE elsewhere. Higher `strength` is stronger. */
export function placesOf(bars, weight, strength) {
  const place = new Uint8Array(COMBOS).fill(NO_PLACE);
  for (const ids of membersByBar(bars, weight)) {
    ids.sort((x, y) => strength[y] - strength[x]);
    cutInThirds(ids, weight, place);
  }
  return place;
}
