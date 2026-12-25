// A hand's measures against the other range at a node, each a property of the hand: its equity,
// how much of their range it beats, how they answer an action when this hand takes it (its
// blockers decide which of their hands it meets), and how often it is ahead of the hands that call.
import { COMBOS } from '../constants.js';
import { sharesCard } from '../cards/combos.js';
import { worthsOf } from './worth.js';

/** Their hands this hand can meet, with their weights. */
function met(their, h) {
  const out = [];
  for (let o = 0; o < COMBOS; o++) if (their[o] > 0 && !sharesCard(h, o)) out.push(o);
  return out;
}

/** The share of their range (by weight) this hand is ahead of, ties counted half. */
function beatsShare(ctx, h, ids, weightOf) {
  let mass = 0;
  let won = 0;
  for (const o of ids) {
    const w = weightOf(o);
    mass += w;
    won += w * (ctx.rank[h] > ctx.rank[o] ? 1 : ctx.rank[h] === ctx.rank[o] ? 0.5 : 0);
  }
  return mass > 0 ? won / mass : null;
}

/** How they answer the action against this hand: each answer's share, by label. */
function facing(answer, ids) {
  const their = answer.reach[answer.player];
  const shares = new Float64Array(answer.n);
  let mass = 0;
  for (const o of ids) {
    mass += their[o];
    for (let k = 0; k < answer.n; k++) shares[k] += their[o] * answer.probs[o * answer.n + k];
  }
  return Object.fromEntries(answer.actions.map((label, k) => [label, mass > 0 ? shares[k] / mass : 0]));
}

/** How often this hand is ahead of the hands that call the action. */
function aheadWhenCalled(ctx, h, ids) {
  const call = ctx.answer.actions.indexOf('call');
  if (call < 0) return null;
  const their = ctx.answer.reach[ctx.answer.player];
  return beatsShare(ctx, h, ids, (o) => their[o] * ctx.answer.probs[o * ctx.answer.n + call]);
}

/** Adds their hand o's weight on each answer to `into`. */
function addAnswers(answer, o, into) {
  const weight = answer.reach[answer.player][o];
  for (let k = 0; k < answer.n; k++) into[k] += weight * answer.probs[o * answer.n + k];
}

/** The share of each of their answers (by weight) that this hand's cards make impossible, by label. */
function removes(answer, h) {
  const all = new Float64Array(answer.n);
  const gone = new Float64Array(answer.n);
  for (let o = 0; o < COMBOS; o++) {
    if (!(answer.reach[answer.player][o] > 0)) continue;
    addAnswers(answer, o, all);
    if (sharesCard(h, o)) addAnswers(answer, o, gone);
  }
  return Object.fromEntries(answer.actions.map((label, k) => [label, all[k] > 0 ? gone[k] / all[k] : 0]));
}

/**
 * { equity, beats, worth, facing, removes, aheadWhenCalled } for a hand. `worth` is what each action wins it
 * on average, by label (see worth.js). `ctx` is { scene, rank, answer }:
 * the scene, every hand's strength on the board, and the other player's decision after the action
 * asked about (null where it has none; then `facing`, `removes` and `aheadWhenCalled` are null).
 * `removes` is what the hand blocks: the share of the hands giving each answer that its cards rule out.
 */
export function metersOf(ctx, h) {
  const { view } = ctx.scene;
  const their = view.reach[1 - view.player];
  const ids = met(their, h);
  const base = { equity: Number.isFinite(ctx.scene.equity[h]) ? ctx.scene.equity[h] : null, beats: beatsShare(ctx, h, ids, (o) => their[o]), worth: worthsOf(view, h) };
  if (!ctx.answer) return { ...base, facing: null, removes: null, aheadWhenCalled: null };
  return { ...base, facing: facing(ctx.answer, ids), removes: removes(ctx.answer, h), aheadWhenCalled: aheadWhenCalled(ctx, h, ids) };
}
