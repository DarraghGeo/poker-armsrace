// Why the range uses the actions and sizes it does: each row of each range is made half as long,
// and twice as long, the spot is solved again by the same recipe, and the acting range's play is
// read again. The rows whose length moves the play are the ones it rests on. Internal: numbers only.
import { COMBOS } from '../constants.js';
import { sceneAt } from '../pipeline.js';
import { rootRange, withVariant } from '../solve/variant.js';
import { playOf } from './chain.js';

/** `halved`: the row at half its weight. `doubled`: every other row at half, which is the same range with the row twice as long. */
const CHANGES = Object.freeze(['halved', 'doubled']);

function actingIds(view) {
  const ids = [];
  for (let h = 0; h < COMBOS; h++) if (view.reach[view.player][h] > 0) ids.push(h);
  return ids;
}

/** The acting range's play at a node. */
export const rangePlay = (scene) => playOf(scene.view, actingIds(scene.view));

/** A range with one row resized. */
function resized(weights, bars, bar, change) {
  const inRow = change === 'halved';
  return weights.map((w, h) => ((bars[h] === bar) === inRow ? w / 2 : w));
}

/** How far two plays are apart: half the summed difference of the action shares. */
function apart(a, b) {
  let sum = 0;
  for (let k = 0; k < a.length; k++) sum += Math.abs(a[k] - b[k]);
  return sum / 2;
}

function moveOf(session, plan, spec) {
  const weights = resized(rootRange(session, spec.player), plan.bars, spec.bar, spec.change);
  const play = withVariant(session, [{ player: spec.player, weights }], (variant) => rangePlay(sceneAt(variant, plan.node)));
  return { ...spec, play, moved: apart(play, plan.play) };
}

/** The rows a player's range holds. */
function rowsHeld(session, player, bars) {
  const held = new Set();
  rootRange(session, player).forEach((w, h) => w > 0 && bars[h] >= 0 && held.add(bars[h]));
  return [...held].sort((a, b) => a - b);
}

function specsOf(bars, session) {
  const specs = [];
  for (const player of [0, 1]) {
    for (const bar of rowsHeld(session, player, bars)) specs.push(...CHANGES.map((change) => ({ player, bar, change })));
  }
  return specs;
}

/**
 * { player, play, moves } for a node: who acts, the acting range's play as solved, and for every
 * row of either range, resized each way, the play after the re-solve and how far it moved (0 to 1),
 * largest first.
 */
export function sizeDrivers(session, node) {
  const scene = sceneAt(session, node);
  const plan = { node, bars: scene.board.bars, play: rangePlay(scene) };
  const moves = specsOf(plan.bars, session).map((spec) => moveOf(session, plan, spec));
  moves.sort((a, b) => b.moved - a.moved);
  return { player: scene.view.player, actions: scene.view.actions, play: plan.play, moves };
}
