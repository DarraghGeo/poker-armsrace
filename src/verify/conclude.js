// The loop that reaches a conclusion for one hand and one action it does not take: find where the
// action parts from the solve (range, row or hand), then change the spot there and solve again to
// see what the difference rests on. Nothing is assumed about which rows or facts matter: every row
// is resized, and each way the hand can differ from the hands that take the action is taken out.
import { COMBOS } from '../constants.js';
import { sceneAt } from '../pipeline.js';
import { apartOf } from './apart.js';
import { groupsApart } from './groups.js';
import { playOf } from './chain.js';
import { sizeDrivers } from './sizes.js';

/** A hand takes an action from this share of its play; a row or range uses it from IN_USE. */
const PLAYS = 0.25;
const IN_USE = 0.03;
const MOSTLY = 0.5;
/** A resize brings an action in when it adds this much to the range's share of it. */
const BRINGS = 0.05;
/** How many of the hands that take the action this hand is compared with. */
const COMPARED = 3;
/** A removal closes the gap when the two hands then play within this share of their distance apart. */
const CLOSES = 0.5;

export const WHERE = Object.freeze({ HAND: 0, RANGE: 1, ROW: 2, WITHIN_ROW: 3 });
export const WAYS = Object.freeze(['strength', 'cards']);

function members(scene, bar) {
  const reach = scene.view.reach[scene.view.player];
  const range = [];
  for (let h = 0; h < COMBOS; h++) if (reach[h] > 0) range.push(h);
  return { range, row: range.filter((h) => scene.board.bars[h] === bar) };
}

/** The action the hand does not take that its row uses most; -1 where it plays every action its row uses. */
export function contrastAction(scene, hand) {
  const { view } = scene;
  const rowPlay = playOf(view, members(scene, scene.board.bars[hand]).row);
  let best = -1;
  for (let k = 0; k < view.n; k++) {
    if (view.probs[hand * view.n + k] >= PLAYS || rowPlay[k] < IN_USE) continue;
    if (best < 0 || rowPlay[k] > rowPlay[best]) best = k;
  }
  return best;
}

function whereOf(shares) {
  if (shares.hand >= PLAYS) return WHERE.HAND;
  if (shares.range < IN_USE) return WHERE.RANGE;
  return shares.row < IN_USE ? WHERE.ROW : WHERE.WITHIN_ROW;
}

/** The row resizes that add the action to the range's play, largest first (kept per node on the session). */
function bringers(session, node, k) {
  if (!session.sizes.has(node)) session.sizes.set(node, sizeDrivers(session, node));
  const drivers = session.sizes.get(node);
  const gain = (move) => move.play[k] - drivers.play[k];
  return drivers.moves.filter((move) => gain(move) >= BRINGS).sort((a, b) => gain(b) - gain(a)).map((move) => ({ ...move, acting: move.player === drivers.player, share: move.play[k] }));
}

/** What the tests on one pair say about one way: 'confirmed', 'not the reason', 'unclear' or 'untested'. */
function verdictOn(apart, way) {
  const closes = (test) => test.removed > 0 && test.distance <= CLOSES * apart.distance;
  if (!apart || !(apart.distance > 0)) return 'untested';
  if (closes(apart.control)) return 'unclear';
  if (closes(apart[way])) return 'confirmed';
  if (closes(apart.both)) return 'unclear';
  return apart[way].removed > 0 ? 'not the reason' : 'untested';
}

/** The hand against each of the heaviest hands that take the action: { other, apart, verdicts }. */
function comparisons(session, node, plan) {
  const { hand, k } = plan;
  return plan.doers.slice(0, COMPARED).map((other) => {
    const apart = apartOf(session, node, hand, other);
    return { other, apart, verdicts: Object.fromEntries(WAYS.map((way) => [way, verdictOn(apart, way)])), detail: groupsApart(session, node, { x: hand, y: other }, k) };
  });
}

/** The ways confirmed against every compared hand that gave a verdict, and those confirmed against some. */
function waysFound(compared) {
  const count = (way) => compared.filter((c) => c.verdicts[way] === 'confirmed').length;
  const tested = (way) => compared.filter((c) => c.verdicts[way] !== 'untested').length;
  return { always: WAYS.filter((way) => tested(way) > 0 && count(way) === tested(way)), sometimes: WAYS.filter((way) => count(way) > 0 && count(way) < tested(way)) };
}

function doersOf(scene, row, k, hand) {
  const { view } = scene;
  const reach = view.reach[view.player];
  return row.filter((h) => h !== hand && view.probs[h * view.n + k] >= MOSTLY).sort((x, y) => reach[y] - reach[x]);
}

/**
 * The conclusion for a hand and an action index at a node: { k, shares, where, rowsUsing, bringers,
 * doers, compared, ways }. Re-solves only where the answer needs them: row resizes when the range
 * or the row does not use the action, pair tests when other hands of the row do.
 */
export function concludeOf(session, node, hand, k) {
  const scene = sceneAt(session, node);
  const { view } = scene;
  const { range, row } = members(scene, scene.board.bars[hand]);
  const shares = { hand: view.probs[hand * view.n + k], row: playOf(view, row)[k], range: playOf(view, range)[k] };
  const where = whereOf(shares);
  const doers = where === WHERE.WITHIN_ROW ? doersOf(scene, row, k, hand) : [];
  const compared = comparisons(session, node, { hand, doers, k });
  const found = where === WHERE.RANGE || where === WHERE.ROW ? bringers(session, node, k) : [];
  return { scene, k, shares, where, bringers: found, doers, compared, ways: waysFound(compared) };
}
