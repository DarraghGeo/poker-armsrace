// The facts a player can see about a hand, one entry each: a key, the names of its values, and the
// scene column that holds each combo's value. Adding a fact is adding an entry; nothing else changes.
// A value of NO_FACT means the fact does not apply to that hand.
import { BAR, BAR_NAMES, PLACE_NAMES } from '../constants.js';
import { BLOCK_NAMES } from './blockers.js';
import { STANDING_BANDS } from './equity.js';
import { BACKDOOR_NAMES, DRAW_NAMES, HIGH_CARD_NAMES, OVERCARD_NAMES, SUIT_CARD_NAMES } from './held.js';
import { KICKER_NAMES, NO_FACT } from './kicker.js';
import { MISSED_NAMES, NO_MISSED_DRAW } from './missed.js';

/** poker-rangeman's hand classes in plain words, in its order. */
export const KIND_NAMES = Object.freeze([
  'straight flush', 'four of a kind', 'full house', 'flush', 'straight', 'set', 'trips', 'two pair',
  'overpair', 'top pair', 'pocket pair below top pair', 'second pair', 'pocket pair below second pair', 'third pair',
  'pocket pair below third pair', 'fourth pair', 'pocket pair below fourth pair', 'bottom pair', 'underpair',
  'flush draw', 'open-ended straight draw', 'gutshot', 'ace high', 'king high', 'no pair, no draw'
]);

/**
 * `through` says how a fact can change a hand's worth: 'strength' (which of their hands it beats) or
 * 'cards' (which of their hands it makes less likely). It names the test that can confirm the fact.
 */
const fact = (key, names, column, through = 'strength') => Object.freeze({ key, names, column, through });

export const FACTS = Object.freeze([
  fact('bar', BAR_NAMES, (s) => s.board.bars),
  fact('kind', KIND_NAMES, (s) => s.board.kind),
  fact('highCard', HIGH_CARD_NAMES, (s) => s.board.highCard),
  fact('kicker', KICKER_NAMES, (s) => s.board.kicker),
  fact('overcards', OVERCARD_NAMES, (s) => s.board.overcards, 'cards'),
  fact('draw', DRAW_NAMES, (s) => s.board.draw),
  fact('backdoors', BACKDOOR_NAMES, (s) => s.board.backdoors),
  fact('suitCard', SUIT_CARD_NAMES, (s) => s.board.suitCard, 'cards'),
  fact('missedDraw', MISSED_NAMES, (s) => s.board.missed, 'cards'),
  fact('place', PLACE_NAMES, (s) => s.place),
  fact('standing', STANDING_BANDS, (s) => s.standingBand),
  fact('blocksTheirStrong', BLOCK_NAMES, (s) => s.blocks.strong, 'cards'),
  fact('blocksTheirWeak', BLOCK_NAMES, (s) => s.blocks.weak, 'cards'),
  fact('blocksTheirMissedDraws', BLOCK_NAMES, (s) => s.blocks.missed, 'cards')
]);

const TWO_PAIR = KIND_NAMES.indexOf('two pair');

/**
 * What a hand is, in words, from a board's columns: its made-hand kind, or its high card where it
 * has none. A pair held beside the board's own pair is named by the pair held, not as two pair.
 */
export function kindName(board, h) {
  const kind = board.kind[h];
  if (kind === NO_FACT) return HIGH_CARD_NAMES[board.highCard[h]] ?? 'no pair';
  if (kind === TWO_PAIR && board.bars[h] !== BAR.TWO_PAIR_PLUS) return `${BAR_NAMES[board.bars[h]].toLowerCase()} beside the board's pair`;
  return KIND_NAMES[kind];
}

/** A fact's value for a hand in words, or null where it does not apply. */
export function valueOf(scene, item, hand) {
  if (item.key === 'kind' && item.column(scene)[hand] !== NO_FACT) return kindName(scene.board, hand);
  const code = item.column(scene)[hand];
  return code === NO_FACT || code < 0 ? null : item.names[code];
}

/** Every applicable fact of a hand: { key: words }. */
export function factsOf(scene, hand) {
  const out = {};
  for (const item of FACTS) {
    const words = valueOf(scene, item, hand);
    if (words !== null) out[item.key] = words;
  }
  return out;
}

/** The facts on which two hands differ. */
export function differingFacts(scene, x, y) {
  return FACTS.filter((item) => item.column(scene)[x] !== item.column(scene)[y]);
}

/** What a hand is, as a group of the other range is named: its made hand and, where it has one, its missed draw. */
export function groupName(board, h) {
  const kind = kindName(board, h);
  return board.missed[h] < NO_MISSED_DRAW ? `${kind} with a ${MISSED_NAMES[board.missed[h]]}` : kind;
}

/**
 * A number shared by the hands `groupName` names alike: the same made hand (or, with none, the
 * same high card) and the same missed draw.
 */
export function groupCode(board, h) {
  const made = board.kind[h] === NO_FACT ? KIND_NAMES.length + board.highCard[h] : board.kind[h];
  return made * MISSED_NAMES.length + board.missed[h];
}
