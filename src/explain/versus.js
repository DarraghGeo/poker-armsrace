// A hand's play beside an action someone chose for it: does the range use that action here, does
// the hand's row, which hands of the row do, and on which facts those hands differ from this one.
// This is the answer to "why was my play wrong": where the choice parts from the solve, and what
// about the hand puts it on the other side.
import { BAR_NAMES, COMBOS } from '../constants.js';
import { COMBO_NAMES } from '../cards/combos.js';
import { FACTS, valueOf } from '../features/facts.js';
import { playOf } from '../verify/chain.js';

/** An action is in use by a range or row from this share of its play, and by a hand from PLAYS. */
const IN_USE = 0.03;
const PLAYS = 0.25;
/** A hand takes the action mostly from this share. */
const MOSTLY = 0.5;
/** A fact separates the hands that take the action from this one when this share of them differs on it. */
const SEPARATES = 0.7;
const DOERS_KEPT = 12;

export const WHERE_NAMES = Object.freeze(['the hand plays it', 'the range never does this here', 'its row does not do this', 'other hands of its row do this']);

function actingHands(scene) {
  const reach = scene.view.reach[scene.view.player];
  const ids = [];
  for (let h = 0; h < COMBOS; h++) if (reach[h] > 0) ids.push(h);
  return ids;
}

/** The hands of `ids` that mostly take action k, heaviest first. */
function doersOf(view, ids, k) {
  const reach = view.reach[view.player];
  return ids.filter((h) => view.probs[h * view.n + k] >= MOSTLY).sort((x, y) => reach[y] - reach[x]);
}

/** The most common value of a column among `ids`, by weight, and the share of them that differ from `hand`. */
function contrastOn(column, reach, ids, hand) {
  const weightOf = new Map();
  let total = 0;
  for (const h of ids) {
    total += reach[h];
    weightOf.set(column[h], (weightOf.get(column[h]) ?? 0) + reach[h]);
  }
  const common = [...weightOf].sort((a, b) => b[1] - a[1])[0][0];
  return { common, differ: 1 - (weightOf.get(column[hand]) ?? 0) / total };
}

/** The facts on which most hands that take the action differ from this one: { fact, here, there }. */
function separating(scene, hand, doers) {
  const reach = scene.view.reach[scene.view.player];
  const out = [];
  for (const item of FACTS) {
    const column = item.column(scene);
    const { common, differ } = contrastOn(column, reach, doers, hand);
    if (differ >= SEPARATES) out.push({ fact: item.key, through: item.through, here: valueOf(scene, item, hand), there: item.names[common] ?? null });
  }
  return out;
}

/** A removal closes the gap when the two hands then play within this share of their distance apart. */
const CLOSES = 0.5;

const closes = (test, apart) => test.removed > 0 && test.distance <= CLOSES * apart.distance;

/** What the tests say about one way (strength or cards) two hands can differ. */
function verdictOn(apart, through) {
  if (!apart || !(apart.distance > 0)) return 'untested';
  if (closes(apart.control, apart)) return 'unclear: any removal of that size closes the gap';
  if (closes(apart[through], apart)) return 'confirmed';
  if (closes(apart.both, apart)) return 'cannot be separated from the other way here';
  return apart[through].removed > 0 ? 'not the reason' : 'untested';
}

/**
 * Marks each separating fact by the test of the way it works: 'confirmed' where removing the hands
 * that tell the two apart that way alone brings their plays together; 'not the reason' where it
 * does not; 'cannot be separated...' where only the hands that tell them apart both ways do it.
 */
export function marked(separates, apart) {
  return separates.map((entry) => ({ ...entry, tested: verdictOn(apart, entry.through) }));
}

/** The rows that use action k: { bar, share }. */
function rowsUsing(scene, ids, k) {
  const rows = [];
  for (let bar = 0; bar < BAR_NAMES.length; bar++) {
    const members = ids.filter((h) => scene.board.bars[h] === bar);
    const share = members.length ? playOf(scene.view, members)[k] : 0;
    if (share >= IN_USE) rows.push({ bar: BAR_NAMES[bar], share });
  }
  return rows;
}

function whereOf(shares) {
  if (shares.hand >= PLAYS) return 0;
  if (shares.range < IN_USE) return 1;
  return shares.row < IN_USE ? 2 : 3;
}

/**
 * The chosen action beside the solve, for a hand at a node. Returns { chosen, shares: { hand, row,
 * range }, where, rows, doers, separates }: `rows` are the rows that use the action, `doers` the
 * hands of this hand's row that mostly take it, `separates` the facts that set them apart.
 */
export function versusOf(scene, hand, chosen) {
  const { view } = scene;
  const k = view.actions.indexOf(chosen);
  if (k < 0) throw new RangeError(`no action "${chosen}" at this node`);
  const ids = actingHands(scene);
  const row = ids.filter((h) => scene.board.bars[h] === scene.board.bars[hand]);
  const shares = { hand: view.probs[hand * view.n + k], row: playOf(view, row)[k], range: playOf(view, ids)[k] };
  const doers = doersOf(view, row, k).filter((h) => h !== hand);
  const separates = doers.length ? separating(scene, hand, doers) : [];
  return { chosen, shares, where: WHERE_NAMES[whereOf(shares)], rows: rowsUsing(scene, ids, k), doers: doers.slice(0, DOERS_KEPT).map((h) => COMBO_NAMES[h]), nearest: doers[0] ?? null, separates };
}
