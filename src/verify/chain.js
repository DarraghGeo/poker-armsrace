// The chain of facts that leads to a hand's play: starting from its bar, the fact that best sorts
// the bar's hands by their edge for the hand's main action, then the best within the hands that
// share that value, and so on. The chain is a rule: bar, then each fact's value. Internal evidence
// decides the chain; the facts in it are all table-visible.
import { COMBOS } from '../constants.js';
import { FACTS } from '../features/facts.js';
import { NO_FACT } from '../features/kicker.js';
import { argmaxRow } from '../util/arrays.js';
import { edgesOf } from './edge.js';
import { sortingOf } from './sort.js';

/** A fact joins the chain only if it accounts for this share of the remaining spread. */
const WORTH = 0.2;
/** At or above this share a fact decides; below, it leans. */
export const DECIDES = 0.5;
const DEPTH = 4;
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

/** The share of the final group's weight that takes the hand's main action most. */
function fitOf(scene, state, action) {
  let mass = 0;
  let same = 0;
  for (const h of state.ids) {
    mass += state.data.weight[h];
    if (argmaxRow(scene.view.probs, h, scene.view.n) === action) same += state.data.weight[h];
  }
  return mass > 0 ? same / mass : 0;
}

/** { action, edge, steps, group, fit } for a hand: its main action, the chain of facts, the hands the chain ends on. */
export function chainOf(scene, hand) {
  const action = argmaxRow(scene.view.probs, hand, scene.view.n);
  const data = { weight: scene.view.reach[scene.view.player], target: edgesOf(scene.view, action) };
  const state = { ids: barMembers(scene, hand), used: new Set(['bar']), steps: [], data };
  while (state.steps.length < DEPTH && state.ids.length > 1 && extend(scene, state, hand));
  return { action, edge: data.target[hand], steps: state.steps, group: state.ids, fit: fitOf(scene, state, action) };
}
