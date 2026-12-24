// The loop that reaches a conclusion for one hand and one action it does not take: find where the
// action parts from the solve (range, row or hand), then change the spot there and solve again to
// see what the difference rests on. Nothing is assumed about which rows or facts matter: every row
// is resized, and each way the hand can differ from the hands that take the action is taken out.
import { COMBOS } from '../constants.js';
import { cardA, cardB, rankOf, suitOf } from '../cards/combos.js';
import { sceneAt } from '../pipeline.js';
import { apartOf, strengthsOf } from './apart.js';
import { exchangeOf } from './exchange.js';
import { groupsApart } from './groups.js';
import { rowSide } from './rowside.js';
import { playOf } from './play.js';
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

/** The hand's play must fall this far short of its row's on an action for that to set it apart. */
const SHORT_BY = 0.2;

/** The action the hand takes least beside its row: the largest shortfall of its share against the row's; -1 where none is SHORT_BY. */
export function contrastAction(scene, hand) {
  const { view } = scene;
  const rowPlay = playOf(view, members(scene, scene.board.bars[hand]).row);
  let best = -1;
  let most = SHORT_BY;
  for (let k = 0; k < view.n; k++) {
    const short = rowPlay[k] - view.probs[hand * view.n + k];
    if (short >= most) [best, most] = [k, short];
  }
  return best;
}

/** Where the action parts from the solve. An action the caller named that the hand itself plays is the hand's own. */
function whereOf(shares, named) {
  if (named && shares.hand >= PLAYS) return WHERE.HAND;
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

/** A deciding set is a clean reason up to this many groups; longer, or none, the two are tested for trading plays. */
const CLEAN = 3;

/** One comparison: the pair tests, the groups the difference rests on (seen from the row too), and the exchange test where no clean set was found. */
function comparison(session, node, plan, other) {
  const apart = apartOf(session, node, plan.hand, other);
  const detail = groupsApart(session, node, { x: plan.hand, y: other }, plan.k);
  for (const group of detail.deciding) group.rowSide = rowSide(plan.ctx, group);
  const clean = detail.deciding.length > 0 && detail.deciding.length <= CLEAN && !detail.control;
  const exchange = clean ? null : exchangeOf(session, sceneAt(session, node), plan.hand, other);
  return { other, apart, verdicts: Object.fromEntries(WAYS.map((way) => [way, verdictOn(apart, way)])), detail, clean, exchange };
}

/** The hand against each of the heaviest hands that take the action. */
function comparisons(session, node, plan) {
  return plan.doers.slice(0, COMPARED).map((other) => comparison(session, node, plan, other));
}

/** The ways confirmed against every compared hand that gave a verdict, and those confirmed against some. */
function waysFound(compared) {
  const count = (way) => compared.filter((c) => c.verdicts[way] === 'confirmed').length;
  const tested = (way) => compared.filter((c) => c.verdicts[way] !== 'untested').length;
  return { always: WAYS.filter((way) => tested(way) > 0 && count(way) === tested(way)), sometimes: WAYS.filter((way) => count(way) > 0 && count(way) < tested(way)) };
}

/** A hand's shape: its two ranks and whether it is suited. Hands of one shape differ only by suits. */
const shapeOf = (h) => `${rankOf(cardA(h))},${rankOf(cardB(h))},${suitOf(cardA(h)) === suitOf(cardB(h))}`;

/** The hands among `pool` that mostly take action k: nearest row first, then heaviest, one per shape first so the compared hands differ in kind. */
function doersOf(scene, pool, k, hand) {
  const { view, board } = scene;
  const reach = view.reach[view.player];
  const far = (h) => Math.abs(board.bars[h] - board.bars[hand]);
  const sorted = pool.filter((h) => h !== hand && view.probs[h * view.n + k] >= MOSTLY).sort((x, y) => far(x) - far(y) || reach[y] - reach[x]);
  const seen = new Set();
  const first = sorted.filter((h) => !seen.has(shapeOf(h)) && seen.add(shapeOf(h)));
  return [...first, ...sorted.filter((h) => !first.includes(h))];
}

/** Whom the hand is compared with: its row's takers of the action, or the nearest rows' where its own row has none. */
function poolOf(where, range, row) {
  if (where === WHERE.WITHIN_ROW) return row;
  return where === WHERE.ROW ? range : [];
}

/**
 * The conclusion for a hand and an action ({ k, named }: its index, and whether the caller named it) at a node: { k, shares, where, rowsUsing, bringers,
 * doers, compared, ways }. Re-solves only where the answer needs them: row resizes when the range
 * or the row does not use the action, pair tests when other hands of the row do.
 */
export function concludeOf(session, node, hand, pick) {
  const { k } = pick;
  const scene = sceneAt(session, node);
  const { view } = scene;
  const { range, row } = members(scene, scene.board.bars[hand]);
  const shares = { hand: view.probs[hand * view.n + k], row: playOf(view, row)[k], range: playOf(view, range)[k] };
  const where = whereOf(shares, pick.named);
  const doers = doersOf(scene, poolOf(where, range, row), k, hand);
  const rank = strengthsOf(session.cards);
  const compared = comparisons(session, node, { hand, doers, k, ctx: { view, row, rank, k } });
  const found = where === WHERE.RANGE ? bringers(session, node, k) : [];
  return { scene, k, shares, where, bringers: found, doers, compared, ways: waysFound(compared) };
}
