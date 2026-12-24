// The one answer a product shows: why this hand does not take an action, read from the top down.
// The range's play, the row's play and the hand's play come from the solve as given; what the
// difference rests on comes from the conclusion loop's re-solves.
import { COMBO_NAMES } from '../cards/combos.js';
import { levelsOf } from './levels.js';

const SHOWN = 0.03;
const pct = (x) => `${Math.round(x * 100)}%`;
const playWords = (play) => Object.entries(play).filter(([, v]) => v >= SHOWN).map(([label, v]) => `${label} ${pct(v)}`).join(', ');

function handPlay(scene, hand) {
  const { view } = scene;
  return Object.fromEntries(view.actions.map((label, k) => [label, view.probs[hand * view.n + k]]));
}

/** { hand, situation, play, range, row, conclusion, words } from a scene and its conclusion ({ data, words } or null). */
export function whyOf(scene, hand, conclusion) {
  const levels = levelsOf(scene, hand);
  const play = handPlay(scene, hand);
  const words = [
    `${levels.situation[0].toUpperCase()}${levels.situation.slice(1)}, the whole range plays: ${playWords(levels.range.play)}.`,
    `Its row, ${levels.row.bar} (${levels.row.hands} hands), plays: ${playWords(levels.row.play)}.`,
    `${COMBO_NAMES[hand]} plays: ${playWords(play)}.`,
    ...(conclusion ? conclusion.words : ['It takes every action its row uses, so there is nothing that sets it apart here.'])
  ];
  return { hand: COMBO_NAMES[hand], situation: levels.situation, play, range: levels.range, row: levels.row, conclusion: conclusion?.data ?? null, words };
}
