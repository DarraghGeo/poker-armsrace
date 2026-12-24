// The chain of facts that leads to a hand's play: starting from its bar, the fact that best sorts
// the bar's hands by how they play (every action's share), then the best within the hands that
// share that value, and so on. The chain is a rule: bar, then each fact's value. It ends on a group
// of hands, and the rule's claim is that group's play. How the solve plays decides the chain; the
// facts in it are all table-visible.
import { COMBOS } from '../constants.js';
import { FACTS } from '../features/facts.js';
import { NO_FACT } from '../features/kicker.js';
import { argmaxRow } from '../util/arrays.js';
import { sortingOf } from './sort.js';

/** A fact joins the chain only if it accounts for this share of the remaining spread. */
const WORTH = 0.1;
/** At or above this share a fact decides; below, it leans. */
export const DECIDES = 0.5;
const DEPTH = 6;
/** A step is taken only if at least this many hands share the hand's value, so a rule never rests on a handful. */
const GROUP_MIN = 6;

function barMembers(scene, hand) {
  const { bars } = scene.board;
  const reach = scene.view.reach[scene.view.player];
  const ids = [];
  for (let h = 0; h < COMBOS; h++) if (reach[h] > 0 && bars[h] === bars[hand] && Number.isFinite(scene.view.values[h * scene.view.n])) ids.push(h);
  return ids;
}

/** How many hands of the group share the hand's value of a column. */
function sharing(ids, column, hand) {
  let count = 0;
  for (const h of ids) if (column[h] === column[hand]) count++;
  return count;
}

/** The unused fact that best sorts the group, with its sorting; null where none is worth adding. */
function bestFact(scene, state, hand) {
  let best = null;
  for (const item of FACTS) {
    const column = item.column(scene);
    if (state.used.has(item.key) || column[hand] === NO_FACT) continue;
    if (sharing(state.ids, column, hand) < GROUP_MIN) continue;
    const sorting = sortingOf(state.ids, column, state.data);
    if (sorting.share >= WORTH && (!best || sorting.share > best.sorting.share)) best = { item, sorting };
  }
  return best;
}

function stepOf(found, hand, scene) {
  const column = found.item.column(scene);
  const mine = found.sorting.means.get(column[hand]);
  return { item: found.item, share: found.sorting.share, lift: mine.mean - found.sorting.whole.mean };
}

function extend(scene, state, hand) {
  const found = bestFact(scene, state, hand);
  if (!found) return false;
  const column = found.item.column(scene);
  state.steps.push(stepOf(found, hand, scene));
  state.used.add(found.item.key);
  state.ids = state.ids.filter((h) => column[h] === column[hand]);
  return true;
}

/** One column per action: every hand's share on that action. */
function playColumns(view) {
  return Array.from({ length: view.n }, (_, k) => Float32Array.from({ length: COMBOS }, (_, h) => view.probs[h * view.n + k]));
}

/** A group's play: each action's share, weighted by the hands' weights. */
export function playOf(view, ids) {
  const reach = view.reach[view.player];
  const play = new Float64Array(view.n);
  let mass = 0;
  for (const h of ids) {
    mass += reach[h];
    for (let k = 0; k < view.n; k++) play[k] += reach[h] * view.probs[h * view.n + k];
  }
  return play.map((x) => (mass > 0 ? x / mass : 0));
}

/** How far a hand's play is from a play: half the summed difference of the action shares (0 to 1). */
export function awayFrom(view, hand, play) {
  let sum = 0;
  for (let k = 0; k < view.n; k++) sum += Math.abs(view.probs[hand * view.n + k] - play[k]);
  return sum / 2;
}

/** The hand's gap between its main action and the best of the rest, in % of pot. */
function edgeOf(view, hand, action) {
  let rest = -Infinity;
  for (let k = 0; k < view.n; k++) if (k !== action) rest = Math.max(rest, view.values[hand * view.n + k]);
  return view.values[hand * view.n + action] - rest;
}

/**
 * { action, edge, steps, group, play, away } for a hand: its main action, the chain of facts, the
 * hands the chain ends on, how that group plays, and how far the hand's own play is from it.
 */
export function chainOf(scene, hand) {
  const { view } = scene;
  const action = argmaxRow(view.probs, hand, view.n);
  const data = { weight: view.reach[view.player], targets: playColumns(view), lead: action };
  const state = { ids: barMembers(scene, hand), used: new Set(['bar']), steps: [], data };
  while (state.steps.length < DEPTH && state.ids.length > 1 && extend(scene, state, hand));
  const play = playOf(view, state.ids);
  return { action, edge: edgeOf(view, hand, action), steps: state.steps, group: state.ids, play, away: awayFrom(view, hand, play) };
}
