// What taking one action does for a hand, read from the solve: how the solve rates it against the
// hand's best action, and what happens next. For a bet or raise: how they answer, which of their
// hands fold and which continue, and how the hand stands against each. For a call or fold: the
// share of their range the hand beats and the share the price asks for. For a check: what the
// hand beats. Nothing here is solved again.
import { COMBOS } from '../constants.js';
import { sharesCard } from '../cards/combos.js';
import { equityOf } from '../features/equity.js';
import { groupCode } from '../features/facts.js';
import { sceneAt } from '../pipeline.js';
import { potAt } from '../solve/node.js';
import { childOf } from '../solve/walk.js';
import { strengthsOf } from './apart.js';
import { answerView } from './groups.js';
import { worthOf } from './worth.js';

export const KIND = Object.freeze({ FOLD: 'fold', CALL: 'call', CHECK: 'check', BET: 'bet' });
export const RATED = Object.freeze({ PLAYED: 'played', CLOSE: 'close', CLEAR: 'clear', UNSURE: 'unsure' });
/** An action counts as played from this share; a gap this many noise floors wide is a clear loss. */
const PLAYED = 0.05;
const CLEAR = 2;
/** The groups kept on each side of the hand: the heaviest first. */
const GROUPS = 2;

const kindOf = (label) => (KIND[label.toUpperCase()] ?? KIND.BET);

/** How the solve rates the action for the hand: played, a close call, a clear loss, or not told apart. */
function ratingOf(scene, hand, k) {
  const { view } = scene;
  if (view.probs[hand * view.n + k] >= PLAYED) return RATED.PLAYED;
  const gap = scene.gaps[hand * view.n + k];
  if (gap >= CLEAR * scene.floor) return RATED.CLEAR;
  return gap <= scene.floor ? RATED.CLOSE : RATED.UNSURE;
}

function addTo(groups, ctx, o, weight) {
  const better = ctx.rank[o] > ctx.rank[ctx.hand];
  const key = groupCode(ctx.scene.board, o) * 2 + (better ? 1 : 0);
  if (!groups.has(key)) groups.set(key, { better, ids: [], weight: 0 });
  groups.get(key).ids.push(o);
  groups.get(key).weight += weight;
}

/** The heaviest groups of one side, each { ids (heaviest first), share (of the whole) }. */
function heaviest(groups, better, plan) {
  const side = groups.filter((g) => g.better === better).sort((a, b) => b.weight - a.weight).slice(0, GROUPS);
  return side.map((g) => ({ ids: g.ids.sort((a, b) => plan.weightOf(b) - plan.weightOf(a)), share: g.weight / plan.mass }));
}

/** The hand's equity against their hands as weighed, with the cards still to come: on the river, the share it beats. */
function equityAgainst(ctx, weights, ahead) {
  if (ctx.cards.length === 5 || ahead === null) return ahead;
  const own = new Float64Array(COMBOS);
  own[ctx.hand] = 1;
  const equity = equityOf(ctx.cards, own, weights)[ctx.hand];
  return Number.isFinite(equity) ? equity : null;
}

/**
 * Their hands the hand can meet, weighed by `weightOf`: { mass, ahead, equity, better, worse }.
 * `ahead` is the share (by weight) the hand beats as the board stands, ties counted half; `equity`
 * counts the cards still to come; `better` and `worse` are the heaviest groups (by made hand and
 * missed draw) that beat it and that it beats.
 */
function standsAgainst(ctx, weightOf) {
  const groups = new Map();
  const weights = Float64Array.from({ length: COMBOS }, (_, o) => (sharesCard(ctx.hand, o) ? 0 : Math.max(0, weightOf(o))));
  let [mass, won] = [0, 0];
  for (let o = 0; o < COMBOS; o++) {
    if (!(weights[o] > 0)) continue;
    mass += weights[o];
    won += weights[o] * (ctx.rank[ctx.hand] > ctx.rank[o] ? 1 : ctx.rank[ctx.hand] === ctx.rank[o] ? 0.5 : 0);
    addTo(groups, ctx, o, weights[o]);
  }
  const [all, ahead, plan] = [[...groups.values()], mass > 0 ? won / mass : null, { weightOf, mass }];
  return { mass, ahead, equity: equityAgainst(ctx, weights, ahead), better: heaviest(all, true, plan), worse: heaviest(all, false, plan) };
}

/** After a bet or raise: their answer by label, and how the hand stands against what folds and what continues. */
function answered(ctx, answer) {
  const their = ctx.their;
  const fold = answer.actions.indexOf('fold');
  const foldOf = (o) => (fold < 0 ? 0 : answer.probs[o * answer.n + fold]);
  const all = standsAgainst(ctx, (o) => their[o]);
  const folds = standsAgainst(ctx, (o) => their[o] * foldOf(o));
  const continues = standsAgainst(ctx, (o) => their[o] * (1 - foldOf(o)));
  const shares = Object.fromEntries(answer.actions.map((label, k) => [label, standsAgainst(ctx, (o) => their[o] * answer.probs[o * answer.n + k]).mass / all.mass]));
  return { shares, folds, continues };
}

/**
 * The share of the time putting chips in has to work, from what it costs and the pot it plays for:
 * how often a call (action `k`) has to win, or how often a bet that never wins when called has to
 * get a fold. Null where there is no such action.
 */
function priceOf(session, scene, k) {
  if (k < 0) return null;
  const after = potAt(session, childOf(session.tree, scene.view.node, k));
  return (after - scene.view.pot) / after;
}

/**
 * { action, kind, share, rated, worth, beats, price, needs, answer } for hand `hand` taking action `k` at a node.
 * `worth`: what the action wins the hand on average, as a share of the pot (see worth.js).
 * `beats`: how the hand stands against their whole range here ({ ahead, equity, better, worse }).
 * `price`: facing a bet, the share of the time a call has to win; else null.
 * `needs`: for a bet or raise, the share of folds it needs if it never wins when called; else null.
 * `answer`: after a bet or raise, { shares, folds, continues }; else null.
 */
export function outcomeOf(session, node, hand, k) {
  const scene = sceneAt(session, node);
  const { view } = scene;
  const ctx = { scene, hand, cards: session.cards, rank: strengthsOf(session.cards), their: view.reach[1 - view.player] };
  const kind = kindOf(view.actions[k]);
  const answer = kind === KIND.BET ? answerView(session, node, k, 1 - view.player) : null;
  return {
    action: k, kind, share: view.probs[hand * view.n + k], rated: ratingOf(scene, hand, k), worth: worthOf(view, hand, k),
    beats: standsAgainst(ctx, (o) => ctx.their[o]), price: priceOf(session, scene, view.actions.indexOf('call')),
    needs: kind === KIND.BET ? priceOf(session, scene, k) : null, answer: answer && answered(ctx, answer)
  };
}
