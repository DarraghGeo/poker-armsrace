// A hand's play read from the top down, in the order a player reads the chart: the situation, how
// the whole range plays there, how the hand's row plays, and how the hand plays inside its row.
// The range sets how often and how big; the row takes its share; the hands fill the row's share.
import { BAR_NAMES, COMBOS } from '../constants.js';
import { LEAN_NAMES, readingsOf } from '../features/readings.js';
import { awayFrom, playOf } from '../verify/chain.js';

export const SITUATION_NAMES = Object.freeze(['acting first', 'after a check', 'facing a bet or a raise']);
const OOP = 0;

/** The situation at a node: facing a bet where folding is offered, else by seat. */
function situationOf(view) {
  if (view.actions.includes('fold')) return 2;
  return view.player === OOP ? 0 : 1;
}

/** The acting range's hands, and those of one bar. */
function membersOf(scene, bar) {
  const reach = scene.view.reach[scene.view.player];
  const range = [];
  const row = [];
  for (let h = 0; h < COMBOS; h++) {
    if (!(reach[h] > 0)) continue;
    range.push(h);
    if (scene.board.bars[h] === bar) row.push(h);
  }
  return { range, row };
}

const named = (view, play) => Object.fromEntries(view.actions.map((label, k) => [label, play[k]]));
const leanWords = (reading) => ({ lean: LEAN_NAMES[reading.lean], edge: reading.edge });

/** The chart's readings in words, for the two ranges as they stand at the node. */
function readingWords(scene) {
  const acting = scene.view.player === OOP;
  const reading = readingsOf(acting ? scene.ranges.acting : scene.ranges.other, acting ? scene.ranges.other : scene.ranges.acting);
  const rows = Object.fromEntries(BAR_NAMES.map((name, bar) => [name, reading.rows[bar]]));
  return { top: leanWords(reading.top), pairs: leanWords(reading.pairs), oopAir: reading.oopAir, rows };
}

/**
 * { situation, range, row, hand }: the range's play and readings, the row's play, and how far the
 * hand plays from its row (0 to 1).
 */
export function levelsOf(scene, hand) {
  const { view } = scene;
  const bar = scene.board.bars[hand];
  const { range, row } = membersOf(scene, bar);
  const rowPlay = playOf(view, row);
  return {
    situation: SITUATION_NAMES[situationOf(view)],
    range: { play: named(view, playOf(view, range)), readings: readingWords(scene) },
    row: { bar: BAR_NAMES[bar], hands: row.length, play: named(view, rowPlay) },
    hand: { awayFromRow: awayFrom(view, hand, rowPlay) }
  };
}
