// The one answer a product shows: why this hand does not take an action, read from the top down.
// The range's play, the row's play and the hand's play come from the solve as given; what the
// difference rests on comes from the conclusion loop's re-solves. `words` is the short answer,
// `detail` every comparison in full. Bets are spoken by their size in percent of the pot: B33, B75, B150.
import { COMBO_NAMES } from '../cards/combos.js';
import { levelsOf } from './levels.js';
import { neighbourWords } from './neighbours.js';
import { proseOf } from './prose.js';

const SHOWN = 0.03;
const pct = (x) => `${Math.round(x * 100)}%`;
const playWords = (play) => Object.entries(play).filter(([, v]) => v >= SHOWN).map(([label, v]) => `${label} ${pct(v)}`).join(', ');

/** A solver label as a player says it: a bet as a share of the pot at the node, a raise without its amount. */
export function spoken(label, pot) {
  const [verb, amount] = label.split(' ');
  if (verb === 'bet' && amount) return `B${Math.round(Number(amount) / pot * 100)}`;
  return verb === 'raise' ? 'raise' : label;
}

/** Rewrites every solver label in a line as it is spoken: "bet 1.82" as B33, "bets bet 1.82" as "bets B33". */
const say = (pot) => (text) => text.replace(/\b(bet|raise)(s?) (\d+(?:\.\d+)?)/g, (_, verb, s, amount) => spoken(`${verb} ${amount}`, pot) + (verb === 'raise' ? s : ''));

function handPlay(scene, hand) {
  const { view } = scene;
  return Object.fromEntries(view.actions.map((label, k) => [label, view.probs[hand * view.n + k]]));
}

/** The hand's play and its row's, side by side. */
function opening(levels, hand, play) {
  return [`${COMBO_NAMES[hand]} plays: ${playWords(play)}.`, `Its row, ${levels.row.bar} (${levels.row.hands} hands), plays: ${playWords(levels.row.play)}.`];
}

/**
 * { hand, situation, play, labels, range, row, neighbours, properties, conclusion, prose, words, points, detail }.
 * `prose` is the answer as one paragraph and `words` its sentences; `points` is the same ground as
 * lines (the hand's play beside its row's, what it does more or less than its neighbours). `detail` holds the property tests and the
 * comparison with the hands that take the action. `labels` maps each solver label to its spoken form.
 */
export function whyOf(scene, hand, parts) {
  const { properties, conclusion } = parts;
  const levels = levelsOf(scene, hand);
  const play = handPlay(scene, hand);
  const { pot, actions } = scene.view;
  const neighbours = neighbourWords(scene, hand, { properties: properties.data, asked: conclusion?.data.action ?? null });
  const range = `${levels.situation[0].toUpperCase()}${levels.situation.slice(1)}, the whole range plays: ${playWords(levels.range.play)}.`;
  const data = { hand: COMBO_NAMES[hand], situation: levels.situation, play, range: levels.range, row: levels.row, neighbours: neighbours.data, properties: properties.data, conclusion: conclusion?.data ?? null };
  const words = proseOf(data).map(say(pot));
  return {
    ...data, labels: Object.fromEntries(actions.map((label) => [label, spoken(label, pot)])), prose: words.join(' '), words,
    points: [...opening(levels, hand, play), ...neighbours.words].map(say(pot)),
    detail: [range, ...properties.words, ...(conclusion?.detail ?? [])].map(say(pot))
  };
}
