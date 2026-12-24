// A conclusion as data and as words: where an action parts from the solve for a hand, what the
// re-solves showed it rests on, and the facts of the hand that work that way.
import { BAR_NAMES } from '../constants.js';
import { COMBO_NAMES } from '../cards/combos.js';
import { FACTS, KIND_NAMES, valueOf } from '../features/facts.js';
import { HIGH_CARD_NAMES } from '../features/held.js';
import { MISSED_NAMES, NO_MISSED_DRAW } from '../features/missed.js';
import { WHERE } from '../verify/conclude.js';
import { playOf } from '../verify/chain.js';

const WHERE_NAMES = Object.freeze(['the hand plays it', 'the range never does this here', 'its row does not do this', 'other hands of its row do this']);
const MADE_WORDS = Object.freeze({ halved: 'half as long', doubled: 'twice as long' });
const pct = (x) => `${Math.round(x * 100)}%`;
const list = (items) => items.join(', ');

/** The facts on which the hand differs from another, with the way each works. */
function differences(scene, hand, other) {
  const out = [];
  for (const item of FACTS) {
    const column = item.column(scene);
    if (column[hand] !== column[other]) out.push({ fact: item.key, through: item.through, here: valueOf(scene, item, hand), there: valueOf(scene, item, other) });
  }
  return out;
}

const BLOCK_WORDS = Object.freeze([null, 'this hand blocks them', 'the other hand blocks them']);
const BEAT_WORDS = Object.freeze([null, 'they beat this hand but not the other', 'they beat the other hand but not this one']);

/** One tested group of their hands as data. */
function groupData(detail, g, deciding) {
  const kind = KIND_NAMES[g.kind] ?? HIGH_CARD_NAMES[g.highCard] ?? 'no pair';
  const what = g.missed < NO_MISSED_DRAW ? `${kind}, ${MISSED_NAMES[g.missed]}` : kind;
  const answer = g.answer && Object.fromEntries(detail.answers.map((label, i) => [label, g.answer[i]]));
  return { what, row: BAR_NAMES[g.bar], how: [BLOCK_WORDS[g.blocks], BEAT_WORDS[g.beats]].filter(Boolean), examples: g.ids.slice(0, 4).map((o) => COMBO_NAMES[o]), share: g.share, answer, distanceWithout: g.distance, decides: deciding.includes(g) };
}

/** A deciding group in words. */
function groupWords(g) {
  const answer = g.answer ? `; against this action they ${list(Object.entries(g.answer).filter(([, v]) => v >= 0.05).map(([label, v]) => `${label} ${pct(v)}`))}` : '';
  return `their ${g.what} (${g.row}, ${(g.share * 100).toFixed(1)}% of their range, such as ${list(g.examples)}): ${list(g.how)}${answer}`;
}

function comparedData(scene, hand, c) {
  const audit = c.apart && { distance: c.apart.distance, strength: c.apart.strength, cards: c.apart.cards, both: c.apart.both, control: c.apart.control };
  return { hand: COMBO_NAMES[c.other], verdicts: c.verdicts, differs: differences(scene, hand, c.other).map((d) => ({ ...d, tested: c.verdicts[d.through] })), groups: c.detail.groups.map((g) => groupData(c.detail, g, c.detail.deciding)), audit };
}

function bringerData(scene, move) {
  return { range: move.acting ? 'acting' : 'other', row: BAR_NAMES[move.bar], made: move.made ?? move.change, share: move.share };
}

/** The rows of the acting range that use action k, with their share of it. */
function rowsUsing(scene, k) {
  const reach = scene.view.reach[scene.view.player];
  const rows = [];
  for (let bar = 0; bar < BAR_NAMES.length; bar++) {
    const ids = Array.from(scene.board.bars.keys()).filter((h) => reach[h] > 0 && scene.board.bars[h] === bar);
    const share = ids.length ? playOf(scene.view, ids)[k] : 0;
    if (share >= 0.03) rows.push({ row: BAR_NAMES[bar], share });
  }
  return rows;
}

function rangeWords(data) {
  if (!data.bringers.length) return [`The range never plays "${data.action}" here, and no single row made half or twice as long brings it in.`];
  const b = data.bringers[0];
  return [`The range never plays "${data.action}" here. It would with the ${b.range} range's ${b.row} ${MADE_WORDS[b.made]}: solved again that way, the range plays it ${pct(b.share)} of the time.`];
}

function rowWords(data) {
  return [`The range plays "${data.action}" ${pct(data.shares.range)} of the time, but ${data.row} does not: it comes from ${list(data.rowsUsing.map((r) => `${r.row} (${pct(r.share)})`))}.`];
}

function pairWords(data) {
  const out = [`${data.row} plays "${data.action}" ${pct(data.shares.row)} of the time, with hands such as ${list(data.doers.slice(0, 4))}.`];
  for (const c of data.compared) {
    const deciding = c.groups.filter((g) => g.decides);
    if (!deciding.length) out.push(`Against ${c.hand}: no set of their hands, removed, brought the two together (${c.groups.length} groups tested).`);
    else out.push(`Against ${c.hand}, the difference rests on ${deciding.length > 1 ? 'these groups together' : 'one group'}; solved again without ${deciding.length > 1 ? 'them' : 'it'}, this hand plays as ${c.hand} does:`, ...deciding.map((g) => `  - ${groupWords(g)}`));
  }
  return out;
}

const WORDS = Object.freeze([(data) => [`The solve plays this hand "${data.action}" ${pct(data.shares.hand)} of the time, so that choice is part of its play.`], rangeWords, rowWords, pairWords]);

/** { data, words } for a conclusion. */
export function conclusionWords(conclusion, hand) {
  const { scene, k } = conclusion;
  const data = {
    hand: COMBO_NAMES[hand], action: scene.view.actions[k], row: BAR_NAMES[scene.board.bars[hand]], shares: conclusion.shares,
    where: WHERE_NAMES[conclusion.where], rowsUsing: conclusion.where === WHERE.ROW ? rowsUsing(scene, k) : [],
    bringers: conclusion.bringers.map((move) => bringerData(scene, move)), doers: conclusion.doers.map((h) => COMBO_NAMES[h]),
    compared: conclusion.compared.map((c) => comparedData(scene, hand, c)), ways: conclusion.ways
  };
  return { data, words: WORDS[conclusion.where](data) };
}
