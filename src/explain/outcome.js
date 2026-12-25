// What taking an action does for a hand, as data and as sentences to the player: after a bet,
// what folds and what continues and how the hand stands against each; facing a bet, what the hand
// beats against what the price asks; after a check, what the hand beats.
import { COMBO_NAMES, shapeOf } from '../cards/combos.js';
import { groupName } from '../features/facts.js';
import { KIND } from '../verify/outcome.js';
import { list, pct, youVerb } from './said.js';

const EXAMPLES = 2;
const LITTLE = 0.05;
/** What folds is "hands you already beat" below this share of better hands, and "mostly better" from MOST. */
const FEW = 0.1;
const MOST = 0.5;

function groupData(scene, g) {
  return { what: groupName(scene.board, g.ids[0]), examples: [...new Set(g.ids.map((o) => shapeOf(COMBO_NAMES[o])))].slice(0, EXAMPLES), share: g.share };
}

const sideData = (scene, side) => ({ ahead: side.ahead, better: side.better.map((g) => groupData(scene, g)), worse: side.worse.map((g) => groupData(scene, g)) });

/** An outcome (see verify/outcome.js) as data: labels for actions, and their hands named. */
export function outcomeData(scene, o) {
  const answer = o.answer && { shares: o.answer.shares, folds: sideData(scene, o.answer.folds), continues: sideData(scene, o.answer.continues) };
  return {
    action: scene.view.actions[o.action], kind: o.kind, share: o.share, rated: o.rated, river: scene.session.cards.length === 5,
    equity: Number.isFinite(o.equity) ? o.equity : null, beats: sideData(scene, o.beats), price: o.price, answer
  };
}

const them = (g) => `their ${g.what} (${list(g.examples)})`;
const like = (g) => (g ? `, like ${them(g)}` : '');
const beat = (o) => (o.river ? 'beat' : 'are ahead of');

/** After a bet: how often they fold, and whether what folds was beating the hand. */
function foldWords(o) {
  const { shares, folds } = o.answer;
  if ((shares.fold ?? 0) < LITTLE) return `When you ${youVerb(o.action)}, almost nothing folds.`;
  const head = `When you ${youVerb(o.action)}, they fold ${pct(shares.fold)} of the time.`;
  const better = 1 - folds.ahead;
  if (better < FEW) return `${head} What folds is hands you already ${beat(o)}${like(folds.worse[0])}.`;
  if (better >= MOST) return `${head} Most of what folds was ahead of you${like(folds.better[0])}.`;
  return `${head} ${pct(better)} of what folds was ahead of you${like(folds.better[0])}; the rest you already ${beat(o)}.`;
}

/** After a bet: how the hand stands against the hands that do not fold. */
function continueWords(o) {
  const side = o.answer.continues;
  if (side.ahead === null) return null;
  if (side.ahead < LITTLE) return `You ${beat(o)} almost nothing that continues${like(side.better[0])}.`;
  if (side.ahead > 1 - LITTLE) return `You ${beat(o)} nearly everything that continues${like(side.worse[0])}.`;
  const lose = side.better[0] && `you ${o.river ? 'lose to' : 'are behind'} ${them(side.better[0])}`;
  const win = side.worse[0] && `you ${beat(o)} ${them(side.worse[0])}`;
  return `Of the hands that continue you ${beat(o)} ${pct(side.ahead)}: ${[lose, win].filter(Boolean).join(' and ')}.`;
}

/** Facing a bet: what the hand beats, against what a call has to win. */
function priceWords(o) {
  const mine = o.river ? `beats ${pct(o.beats.ahead)} of the hands that bet` : `has ${pct(o.equity)} equity against the hands that bet`;
  return `Your hand ${mine}${like(o.beats.worse[0])}, and at this price a call has to win ${pct(o.price)} of the time.`;
}

/** After a check: what the hand beats. */
function checkWords(o) {
  const mine = o.river ? `beats ${pct(o.beats.ahead)} of their range` : `has ${pct(o.equity)} equity against their range`;
  const lose = o.beats.better[0] && `${o.river ? 'it loses to' : 'it is behind'} ${them(o.beats.better[0])}`;
  const win = o.beats.worse[0] && `${o.river ? 'it beats' : 'it is ahead of'} ${them(o.beats.worse[0])}`;
  return `When you check, your hand ${mine}: ${[lose, win].filter(Boolean).join(' and ')}.`;
}

/** Whether an outcome is told by the price: a call or a fold facing a bet. */
export const byPrice = (o) => o.kind === KIND.CALL || o.kind === KIND.FOLD;

/** The sentences for one outcome. */
export function outcomeWords(o) {
  if (o.kind === KIND.CHECK) return [checkWords(o)];
  if (o.kind === KIND.BET) return o.answer ? [foldWords(o), continueWords(o)].filter(Boolean) : [];
  return o.price === null ? [] : [priceWords(o)];
}
