// The analysis as a list of stages over one scene. A scene is a plain object of flat per-combo
// columns for one decision node. It is built once per node and kept on the session, so asking about
// another hand at the same node is a lookup. Stages are independent: a research run can pass its own list.
import { COMBOS } from './constants.js';
import { boardFeatures } from './features/board.js';
import { blockersOf } from './features/blockers.js';
import { bandOf, equitiesOf } from './features/equity.js';
import { NO_FACT } from './features/kicker.js';
import { placesOf } from './features/place.js';
import { shapeOf } from './features/ranges.js';
import { readNode } from './solve/node.js';
import { gapsOf, noiseFloor, regretOf, standingsOf } from './verify/gaps.js';

/** A stage returns STOP to end the run. */
export const STOP = Symbol('stop');

function readStage(scene) {
  scene.view = readNode(scene.session, scene.node);
}

function boardStage(scene) {
  scene.board = boardFeatures(scene.session.cards);
}

function bandsOf(equity) {
  const bands = new Uint8Array(COMBOS).fill(NO_FACT);
  for (let h = 0; h < COMBOS; h++) if (Number.isFinite(equity[h])) bands[h] = bandOf(equity[h]);
  return bands;
}

function equityStage(scene) {
  const { reach, player } = scene.view;
  const side = { own: reach[player], their: reach[1 - player] };
  const equity = equitiesOf(scene.session.cards, side.own, side.their);
  scene.equity = equity.own;
  scene.standingBand = bandsOf(equity.own);
  scene.place = placesOf(scene.board.bars, side.own, equity.own);
  scene.blocks = blockersOf(side, { equity: equity.their, missed: scene.board.missed });
  scene.ranges = { acting: shapeOf(side.own, scene.board), other: shapeOf(side.their, scene.board) };
}

function gapStage(scene) {
  scene.gaps = gapsOf(scene.view);
  scene.regret = regretOf(scene.view, scene.gaps);
  scene.floor = noiseFloor(scene.view, scene.regret);
  scene.standing = standingsOf(scene.view, scene.gaps, scene.floor);
}

export const DEFAULT_STAGES = Object.freeze([readStage, boardStage, equityStage, gapStage]);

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
