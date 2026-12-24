// A conclusion as data and as words: where an action parts from the solve for a hand, what the
// re-solves showed it rests on, and the facts of the hand that work that way.
import { BAR_NAMES } from '../constants.js';
import { COMBO_NAMES } from '../cards/combos.js';
import { FACTS, valueOf } from '../features/facts.js';
import { WHERE } from '../verify/conclude.js';
import { playOf } from '../verify/chain.js';

const WHERE_NAMES = Object.freeze(['the hand plays it', 'the range never does this here', 'its row does not do this', 'other hands of its row do this']);
const WAY_WORDS = Object.freeze({ strength: 'which of their hands it beats', cards: 'the cards it holds' });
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

function comparedData(scene, hand, c) {
  const audit = c.apart && { distance: c.apart.distance, strength: c.apart.strength, cards: c.apart.cards, both: c.apart.both, control: c.apart.control };
  return { hand: COMBO_NAMES[c.other], verdicts: c.verdicts, differs: differences(scene, hand, c.other).map((d) => ({ ...d, tested: c.verdicts[d.through] })), audit };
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
  const first = data.compared[0];
  const out = [`${data.row} plays "${data.action}" ${pct(data.shares.row)} of the time, with hands such as ${list(data.doers.slice(0, 4))}.`];
  if (!first) return out;
  const ways = data.ways.always;
  if (!ways.length) return [...out, `Solved again without the hands that tell it apart from ${list(data.compared.map((c) => c.hand))}, no single way of differing accounted for the gap.`];
  const facts = first.differs.filter((d) => ways.includes(d.through)).map((d) => `${d.fact}: ${d.here} against ${d.there}`);
  return [...out, `What sets this hand apart from them is ${list(ways.map((w) => WAY_WORDS[w]))}: solved again without their hands that tell the two apart that way, it plays as ${first.hand} does. Against ${first.hand}: ${list(facts)}.`];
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
