// What taking an action does for a hand, as data and as sentences to the player: after a bet,
// what folds and what continues and how the hand stands against each; facing a bet, what the hand
// beats against what the price asks; after a check, what the hand beats.
import { COMBO_NAMES, shapeOf } from '../cards/combos.js';
import { FACTS, groupName } from '../features/facts.js';
import { KIND } from '../verify/outcome.js';
import { list, named, pct, youVerb } from './said.js';

const EXAMPLES = 2;
const LITTLE = 0.05;
/** What folds is "hands you already beat" below this share of better hands, and "mostly better" from MOST. */
const FEW = 0.1;
const MOST = 0.5;

function groupData(scene, g) {
  return { what: groupName(scene.board, g.ids[0]), examples: [...new Set(g.ids.map((o) => shapeOf(COMBO_NAMES[o])))].slice(0, EXAMPLES), share: g.share };
}

const sideData = (scene, side) => ({
  ahead: side.ahead, equity: side.equity, better: side.better.map((g) => groupData(scene, g)), worse: side.worse.map((g) => groupData(scene, g))
});
const DRAW = FACTS.find((f) => f.key === 'draw');
const NO_DRAW = DRAW.names.indexOf('no draw');

/** The hand's draw in words, while cards are still to come; null on the river or with no draw. */
function drawOf(scene, hand) {
  const code = DRAW.column(scene)[hand];
  return scene.session.cards.length === 5 || code < 0 || code >= NO_DRAW ? null : DRAW.names[code];
}

/** An outcome (see verify/outcome.js) as data: labels for actions, and their hands named. */
export function outcomeData(scene, o, hand) {
  const answer = o.answer && { shares: o.answer.shares, folds: sideData(scene, o.answer.folds), continues: sideData(scene, o.answer.continues) };
  return {
    action: scene.view.actions[o.action], kind: o.kind, share: o.share, rated: o.rated, river: scene.session.cards.length === 5,
    worth: Number.isFinite(o.worth) ? o.worth : null, draw: drawOf(scene, hand), beats: sideData(scene, o.beats), price: o.price, needs: o.needs, answer
  };
}

const them = (g) => `their ${g.what} (${list(g.examples)})`;
const like = (g) => (g ? `, like ${them(g)}` : '');
const beat = (o) => (o.river ? 'beat' : 'are ahead of');
const alreadyBeat = (o) => (o.river ? 'already beat' : 'are already ahead of');
/** The hand against one side of their range: the share it beats on the river, its equity before. */
const stands = (o, side) => (o.river ? `beat ${pct(side.ahead)}` : `have ${pct(side.equity)} equity${o.draw ? ` with your ${o.draw}` : ''}`);
/** [behind, ahead] as said of "you" and of "it", on the river and before it. */
const VERBS = Object.freeze({
  you: { river: ['lose to', 'beat'], before: ['are behind', 'are ahead of'] },
  it: { river: ['loses to', 'beats'], before: ['is behind', 'is ahead of'] }
});
/** The heaviest group on each side of the hand: "you lose to their X and you beat their Y". */
function sides(o, side, subject) {
  const [behind, ahead] = VERBS[subject][o.river ? 'river' : 'before'];
  const lose = side.better[0] && `${subject} ${behind} ${them(side.better[0])}`;
  const win = side.worse[0] && `${subject} ${ahead} ${them(side.worse[0])}`;
  return [lose, win].filter(Boolean).join(' and ');
}

/** After a bet: how often they fold, and whether what folds was beating the hand. */
function foldWords(o) {
  const { shares, folds } = o.answer;
  if ((shares.fold ?? 0) < LITTLE) return `When you ${youVerb(o.action)}, almost nothing folds.`;
  const head = `When you ${youVerb(o.action)}, they fold ${pct(shares.fold)} of the time.`;
  const better = 1 - folds.ahead;
  if (better < FEW) return `${head} What folds is hands you ${alreadyBeat(o)}${like(folds.worse[0])}.`;
  if (better >= MOST) return `${head} Most of what folds was ahead of you${like(folds.better[0])}.`;
  return `${head} ${pct(better)} of what folds was ahead of you${like(folds.better[0])}; the rest you ${alreadyBeat(o)}.`;
}

/** After a bet: how the hand stands against the hands that do not fold. */
function continueWords(o) {
  const side = o.answer.continues;
  if (side.equity === null) return null;
  if (side.equity < LITTLE) return `You ${beat(o)} almost nothing that continues${like(side.better[0])}.`;
  if (side.equity > 1 - LITTLE) return `You ${beat(o)} nearly everything that continues${like(side.worse[0])}.`;
  return `Against the hands that continue you ${stands(o, side)}: ${sides(o, side, 'you')}.`;
}

/** Facing a bet: what the hand beats, against what a call has to win. */
function priceWords(o) {
  const mine = o.river ? `Your hand beats ${pct(o.beats.ahead)} of the hands that bet` : `You ${stands(o, o.beats)} against the hands that bet`;
  return `${mine}${like(o.beats.worse[0])}, and at this price a call has to win ${pct(o.price)} of the time.`;
}

/** After a check: what the hand beats. */
function checkWords(o) {
  const mine = o.river ? `your hand beats ${pct(o.beats.ahead)} of their range` : `you ${stands(o, o.beats)} against their range`;
  return `When you check, ${mine}: ${sides(o, o.beats, o.river ? 'it' : 'you')}.`;
}

/** Whether a bet is a bluff with this hand: it wins almost never when it is not folded to. */
const isBluff = (o) => o.answer.continues.equity !== null && o.answer.continues.equity < LITTLE;

/** A bluff: what calls it, the folds it needs at its size, the folds it gets, and whether better hands are among them. */
function bluffWords(o) {
  const { shares, folds, continues } = o.answer;
  const from = 1 - folds.ahead >= MOST ? `, mostly from hands that were ahead of you${like(folds.better[0])}` : '';
  return [
    `${named(o.action)} is a bluff with this hand: you ${beat(o)} almost nothing that continues${like(continues.better[0])}.`,
    `At this size it needs a fold ${pct(o.needs)} of the time and gets one ${pct(shares.fold ?? 0)} of the time${from}.`
  ];
}

/** After a bet or raise: the bluff told as one, any other bet by what folds and what continues. */
const betWords = (o) => (isBluff(o) ? bluffWords(o) : [foldWords(o), continueWords(o)].filter(Boolean));

/** Whether an outcome is told by the price: a call or a fold facing a bet. */
export const byPrice = (o) => o.kind === KIND.CALL || o.kind === KIND.FOLD;

/** The sentences for one outcome. */
export function outcomeWords(o) {
  if (o.kind === KIND.CHECK) return [checkWords(o)];
  if (o.kind === KIND.BET) return o.answer ? betWords(o) : [];
  return o.price === null ? [] : [priceWords(o)];
}
