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

function potAt(session, node) {
  return session.tree.pot[node] / session.defined.chipScale;
}

/** Writes action k's value for every hand into `values`, NaN where the hand is absent or faces no hand. */
function fillAction(session, view, k, scale) {
  const { solver } = session.run;
  const child = childOf(session.tree, view.node, k);
  const raw = solver.valuesAt(child, 0, view.player, view.reach[view.player], view.reach[1 - view.player], null, 0);
  for (let h = 0; h < COMBOS; h++) {
    const known = view.reach[view.player][h] > 0 && view.mass[h] > 0;
    view.values[h * view.n + k] = known ? raw[h] / view.mass[h] * scale : NaN;
  }
}

/** The node's columns. `session` must be settled and `node` a decision. */
export function readNode(session, node) {
  const { solution, run } = session;
  const strategy = solution.strategyAt(node, 0);
  const player = strategy.player;
  const n = strategy.actions.length;
  const reach = [solution.reachAt(node, 0, 0), solution.reachAt(node, 0, 1)];
  const view = { node, player, n, actions: strategy.actions, reach, probs: probsByCombo(strategy) };
  view.mass = unblockedMass(reach[1 - player]);
  view.pot = potAt(session, node);
  view.values = new Float32Array(COMBOS * n);
  const scale = 100 / (run.solver.ctx.runoutWeight[0] * view.pot);
  for (let k = 0; k < n; k++) fillAction(session, view, k, scale);
  return view;
}
