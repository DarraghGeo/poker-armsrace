// One decision node read into flat columns: who acts, each hand's play, both ranges, and each
// hand's value after each action. Values are in % of the pot at the node; only differences between
// actions carry meaning. One tree walk per action covers the whole range.
import { COMBOS } from '../constants.js';
import { cardA, cardB } from '../cards/combos.js';
import { childOf } from './walk.js';

/** For every hand, the opponent's weight on hands that share no card with it. */
export function unblockedMass(reachOpp) {
  const byCard = new Float64Array(52);
  let total = 0;
  for (let o = 0; o < COMBOS; o++) {
    total += reachOpp[o];
    byCard[cardA(o)] += reachOpp[o];
    byCard[cardB(o)] += reachOpp[o];
  }
  const mass = new Float64Array(COMBOS);
  for (let h = 0; h < COMBOS; h++) mass[h] = total - byCard[cardA(h)] - byCard[cardB(h)] + reachOpp[h];
  return mass;
}

/** The strategy's rows spread to one row per combo; hands outside the range stay 0. */
function probsByCombo(strategy) {
  const n = strategy.actions.length;
  const probs = new Float32Array(COMBOS * n);
  for (let i = 0; i < strategy.combos.length; i++) {
    const base = strategy.combos[i] * n;
    for (let k = 0; k < n; k++) probs[base + k] = strategy.probs[i * n + k];
  }
  return probs;
}

/** The pot at a node, in the spot's own units. */
export function potAt(session, node) {
  return session.tree.pot[node] / session.defined.chipScale;
}

/** Writes action k's value for every hand into `values`, NaN where the hand is absent or faces no hand. */
function fillAction(session, view, k, scale) {
  const { solver } = session.run;
  const child = childOf(session.tree, view.node, k);
  const raw = solver.valuesAt(child, session.boardIndex, view.player, view.reach[view.player], view.reach[1 - view.player], null, 0);
  for (let h = 0; h < COMBOS; h++) {
    const known = view.reach[view.player][h] > 0 && view.mass[h] > 0;
    view.values[h * view.n + k] = known ? raw[h] / view.mass[h] * scale : NaN;
  }
}

/** A stored board's column (`width` values per combo) as the real board's hands hold it. */
function toReal(map, column, width = 1) {
  if (!map) return column;
  const out = new column.constructor(COMBOS * width);
  for (let h = 0; h < COMBOS; h++) {
    if (map[h] >= COMBOS) continue;
    for (let k = 0; k < width; k++) out[h * width + k] = column[map[h] * width + k];
  }
  return out;
}

/** The node's columns as the solver stores them for the session's board. */
function storedView(session, node) {
  const { solution, run, boardIndex } = session;
  const strategy = solution.strategyAt(node, boardIndex);
  const n = strategy.actions.length;
  const reach = [solution.reachAt(node, boardIndex, 0), solution.reachAt(node, boardIndex, 1)];
  const view = { node, player: strategy.player, n, actions: strategy.actions, reach, probs: probsByCombo(strategy) };
  view.mass = unblockedMass(reach[1 - view.player]);
  view.pot = potAt(session, node);
  view.values = new Float32Array(COMBOS * n);
  const scale = 100 / (run.solver.ctx.runoutWeight[session.round] * view.pot);
  for (let k = 0; k < n; k++) fillAction(session, view, k, scale);
  return view;
}

/** The node's columns by real combo. `session` must be settled and `node` a decision. */
export function readNode(session, node) {
  const view = storedView(session, node);
  const map = session.comboMap;
  if (!map) return view;
  return { ...view, reach: view.reach.map((r) => toReal(map, r)), mass: toReal(map, view.mass), probs: toReal(map, view.probs, view.n), values: toReal(map, view.values, view.n) };
}

/** A player's reach-weighted mean of a per-hand column, skipping hands with no value. */
function meanOver(reach, value) {
  let mass = 0;
  let sum = 0;
  for (let h = 0; h < COMBOS; h++) {
    if (!(reach[h] > 0) || !Number.isFinite(value[h])) continue;
    mass += reach[h];
    sum += reach[h] * value[h];
  }
  return { mass, mean: mass > 0 ? sum / mass : 0 };
}

/**
 * { value, mass }: what a player's whole range is worth at the root, in % of the starting pot, and
 * the range's weight. Unlike one hand's value, this has a single right answer at a solution.
 */
export function rangeValue(session, player) {
  const { solution, run } = session;
  const reach = [solution.reachAt(0, 0, 0), solution.reachAt(0, 0, 1)];
  const mass = unblockedMass(reach[1 - player]);
  const raw = run.solver.valuesAt(0, 0, player, reach[player], reach[1 - player], null, 0);
  const scale = 100 / (run.solver.ctx.runoutWeight[0] * potAt(session, 0));
  const perHand = Float64Array.from(raw, (x, h) => (mass[h] > 0 ? x / mass[h] * scale : NaN));
  const { mean, mass: weight } = meanOver(reach[player], perHand);
  return { value: mean, mass: weight, pot: potAt(session, 0) };
}
