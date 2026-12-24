// The analysis as a list of stages over one scene. A scene is a plain object of flat per-combo
// columns for one decision node. It is built once per node and kept on the session, so asking about
// another hand at the same node is a lookup. Stages are independent: a research run can pass its own list.
import { BAR_NAMES, PLACE_NAMES } from './constants.js';
import { boardFeatures } from './features/board.js';
import { tableOuts } from './features/draws.js';
import { STANDING_BANDS, bandOf, equityOf } from './features/equity.js';
import { placesOf } from './features/place.js';
import { readNode } from './solve/node.js';
import { gapsOf, noiseFloor, regretOf, standingsOf } from './verify/gaps.js';

/** A stage returns STOP to end the run. */
export const STOP = Symbol('stop');

function readStage(scene) {
  scene.view = readNode(scene.session, scene.node);
}

function featureStage(scene) {
  const features = boardFeatures(scene.session.spot.cards);
  scene.bars = features.bars;
  scene.flags = features.flags;
}

function equityStage(scene) {
  const { reach, player } = scene.view;
  scene.equity = equityOf(scene.session.spot.cards, reach[player], reach[1 - player]);
  scene.place = placesOf(scene.bars, reach[player], scene.equity);
}

function gapStage(scene) {
  scene.gaps = gapsOf(scene.view);
  scene.regret = regretOf(scene.view, scene.gaps);
  scene.floor = noiseFloor(scene.view, scene.regret);
  scene.standing = standingsOf(scene.view, scene.gaps, scene.floor);
}

export const DEFAULT_STAGES = Object.freeze([readStage, featureStage, equityStage, gapStage]);

/** Runs stages over a scene until one stops. Returns the scene. */
export function runStages(scene, stages = DEFAULT_STAGES) {
  for (const stage of stages) if (stage(scene) === STOP) break;
  return scene;
}

/** The session's scene for a node, built on first use. */
export function sceneAt(session, node, stages) {
  const kept = session.scenes.get(node);
  if (kept) return kept;
  const scene = runStages({ session, node }, stages);
  session.scenes.set(node, scene);
  return scene;
}

function rowOf(table, h, n) {
  return Array.from(table.subarray(h * n, h * n + n));
}

function auditOf(scene, hand) {
  const { view } = scene;
  return { actions: view.actions, play: rowOf(view.probs, hand, view.n), gaps: rowOf(scene.gaps, hand, view.n), floor: scene.floor, standing: scene.standing[hand] };
}

function factsOf(scene, hand) {
  return {
    bar: BAR_NAMES[scene.bars[hand]],
    place: PLACE_NAMES[scene.place[hand]],
    standing: STANDING_BANDS[bandOf(scene.equity[hand])],
    outs: tableOuts(scene.flags, hand)
  };
}

/** One hand's part of a scene, as plain data. `audit` is internal evidence, not explanation. */
export function resultOf(scene, hand) {
  const { view } = scene;
  if (!(view.reach[view.player][hand] > 0)) return { hand, inRange: false };
  return { hand, inRange: true, facts: factsOf(scene, hand), reasons: [], audit: auditOf(scene, hand) };
}
