// What one card takes out of the other range: their hands that hold it, grouped by what they are
// (made hand and missed draw), each group with its size and how it answers the action measured
// against; and the share of each of their answers that the card rules out. This is blocking read
// card by card from the spot itself: no slice of "strong" or "weak" hands is assumed.
import { COMBOS } from '../constants.js';
import { cardA, cardB } from '../cards/combos.js';
import { groupCode } from '../features/facts.js';

/** The groups kept per card: the heaviest first. */
const GROUPS = 6;
const holds = (o, card) => cardA(o) === card || cardB(o) === card;

function addTo(groups, scene, o, weight) {
  const key = groupCode(scene.board, o);
  if (!groups.has(key)) groups.set(key, { ids: [], weight: 0 });
  groups.get(key).ids.push(o);
  groups.get(key).weight += weight;
}

/** Adds their hand o's weight on each answer to `into`. */
function addAnswers(answer, weight, o, into) {
  for (let k = 0; k < answer.n; k++) into[k] += weight * answer.probs[o * answer.n + k];
}

/** How a group of their hands answers, by label; null where there is no answer to read. */
function answerOf(answer, their, group) {
  if (!answer) return null;
  const shares = new Float64Array(answer.n);
  for (const o of group.ids) addAnswers(answer, their[o], o, shares);
  return Object.fromEntries(answer.actions.map((label, k) => [label, shares[k] / group.weight]));
}

/** The share of each answer (by weight) given by hands that hold the card; null where there is no answer. */
function removedBy(answer, their, card) {
  if (!answer) return null;
  const all = new Float64Array(answer.n);
  const gone = new Float64Array(answer.n);
  for (let o = 0; o < COMBOS; o++) {
    if (!(their[o] > 0)) continue;
    addAnswers(answer, their[o], o, all);
    if (holds(o, card)) addAnswers(answer, their[o], o, gone);
  }
  return Object.fromEntries(answer.actions.map((label, k) => [label, all[k] > 0 ? gone[k] / all[k] : 0]));
}

/**
 * { card, share, removes, groups } for one card. `ctx` is { scene, answer }. `share` is the share
 * of their range that holds the card; `groups` are their hands holding it, heaviest first:
 * { ids (heaviest first), share (of their range), answer }.
 */
export function cardBlocksOf(ctx, card) {
  const their = ctx.scene.view.reach[1 - ctx.scene.view.player];
  const groups = new Map();
  let total = 0;
  let held = 0;
  for (let o = 0; o < COMBOS; o++) {
    if (!(their[o] > 0)) continue;
    total += their[o];
    if (!holds(o, card)) continue;
    held += their[o];
    addTo(groups, ctx.scene, o, their[o]);
  }
  const told = [...groups.values()].sort((a, b) => b.weight - a.weight).slice(0, GROUPS);
  const shaped = told.map((g) => ({ ids: g.ids.sort((a, b) => their[b] - their[a]), share: g.weight / total, answer: answerOf(ctx.answer, their, g) }));
  return { card, share: total > 0 ? held / total : 0, removes: removedBy(ctx.answer, their, card), groups: shaped };
}
