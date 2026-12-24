// A conclusion as data and as words: where an action parts from the solve for a hand, what the
// re-solves showed it rests on, and the facts of the hand that work that way.
import { BAR_NAMES } from '../constants.js';
import { COMBO_NAMES } from '../cards/combos.js';
import { FACTS, valueOf } from '../features/facts.js';
import { groupData, groupLine, groupWords, rowLine } from './groups.js';
import { WHERE } from '../verify/conclude.js';
import { playOf } from '../verify/play.js';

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

const EXCHANGE_NAMES = Object.freeze(['can trade plays', 'cannot trade plays: one loses at once', 'cannot trade plays: the range loses once solved']);

function exchangeData(exchange) {
  return exchange && { verdict: EXCHANGE_NAMES[exchange.verdict], lossHand: exchange.lossHand, lossOther: exchange.lossOther, slack: exchange.slack, solved: exchange.solved };
}

function comparedData(scene, hand, c) {
  const { view } = scene;
  const ctx = { board: scene.board, detail: c.detail, actions: { chosen: view.actions[c.k], own: view.actions[c.detail.own] } };
  const audit = c.apart && { distance: c.apart.distance, strength: c.apart.strength, cards: c.apart.cards, both: c.apart.both, control: c.apart.control };
  return {
    hand: COMBO_NAMES[c.other], verdicts: c.verdicts, clean: c.clean, controlAlsoCloses: c.detail.control, exchange: exchangeData(c.exchange),
    differs: differences(scene, hand, c.other).map((d) => ({ ...d, tested: c.verdicts[d.through] })), groups: c.detail.groups.map((g) => groupData(ctx, g)), audit
  };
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
  const lines = data.bringers.slice(0, 3).map((b) => `  - the ${b.range} range's ${b.row} ${MADE_WORDS[b.made]}: the range then plays it ${pct(b.share)} of the time`);
  return [`The range never plays "${data.action}" here, so no hand does. Solved again with one row resized, it comes in with:`, ...lines];
}

function rowWords(data) {
  const out = [`The range plays "${data.action}" ${pct(data.shares.range)} of the time, but ${data.row} does not: it comes from ${list(data.rowsUsing.map((r) => `${r.row} (${pct(r.share)})`))}. Set against the nearest hands that do play it:`];
  for (const c of data.compared) out.push(...comparedWords(data, c));
  return out;
}

/** What the group test found where it was not a clean reason. */
function foundWords(c, deciding) {
  if (!deciding.length) return `no set of their hands, removed, brought the two together (${c.groups.length} groups tested)`;
  if (c.controlAlsoCloses) return 'removing unrelated hands of the same weight brought the two together as well, so no group can be named';
  return `${deciding.length} groups of their hands were needed to bring the two together`;
}

const pot = (x) => `${Math.abs(x).toFixed(1)}% of the pot`;

/** The exchange test in words: which hand loses what by taking the other's play, or that neither does. */
function tradeWords(data, c) {
  const e = c.exchange;
  if (e.verdict === EXCHANGE_NAMES[0]) return `the two can trade plays: neither loses more than this solve's slack (${pot(e.slack)}) by playing as the other does, and solved again with the plays traded the range loses nothing. The solve needs some hands of this kind on each side, not these two in particular`;
  if (e.verdict === EXCHANGE_NAMES[2]) return `neither hand loses at once by playing as the other does, but solved again with the plays traded the range loses ${pot(e.solved.cost)} per hand, so the difference is real`;
  const worse = e.lossHand >= e.lossOther ? `${data.hand} loses ${pot(e.lossHand)} by playing as ${c.hand} does` : `${c.hand} loses ${pot(e.lossOther)} by playing as ${data.hand} does`;
  return `the two cannot trade plays: ${worse}, against the answers the solve gives`;
}

function exchangeWords(data, c, deciding) {
  return `Against ${c.hand}: ${foundWords(c, deciding)}; ${tradeWords(data, c)}.`;
}

function comparedWords(data, c) {
  const deciding = c.groups.filter((g) => g.decides);
  if (!c.clean) return [exchangeWords(data, c, deciding)];
  const ctx = { other: c.hand, row: data.row, action: data.action, river: data.river };
  const many = deciding.length > 1;
  return [`Against ${c.hand}, the difference rests on ${many ? 'these groups together' : 'one group'}; solved again without ${many ? 'them' : 'it'}, this hand plays as ${c.hand} does:`, ...deciding.map((g) => `  - ${groupWords(g, ctx)}`)];
}

/** The groups that decide in at least two clean comparisons, by what they are and how they treat the pair. */
function commonGroups(compared) {
  const seen = new Map();
  for (const c of compared.filter((x) => x.clean)) {
    for (const g of c.groups.filter((x) => x.decides)) {
      const key = [g.what, g.blockedBy, g.beats].join('|');
      seen.set(key, { what: g.what, blockedBy: g.blockedBy, beats: g.beats, count: (seen.get(key)?.count ?? 0) + 1 });
    }
  }
  return [...seen.values()].filter((g) => g.count >= 2);
}

function pairWords(data) {
  const out = [`${data.row} plays "${data.action}" ${pct(data.shares.row)} of the time, with hands such as ${list(data.doers.slice(0, 4))}.`];
  for (const c of data.compared) out.push(...comparedWords(data, c));
  if (data.common.length) out.push(`The same kind of hand decides against at least two of the ${data.compared.length} compared hands: ${list([...new Set(data.common.map((g) => `their ${g.what}`))])}.`);
  return out;
}

/** The comparison the short answer is told from: the first clean one, else the first. */
const leadOf = (data) => data.compared.find((c) => c.clean) ?? data.compared[0];

/** The pair cases in a few lines: who takes the action, and the deciding groups of the leading comparison. */
function pairShort(data, opening) {
  const c = leadOf(data);
  if (!c) return [opening];
  const deciding = c.groups.filter((g) => g.decides);
  if (!c.clean) return [opening, exchangeWords(data, c, deciding)];
  const ctx = { other: c.hand, row: data.row, action: data.action, river: data.river };
  const agree = data.compared.filter((x) => x.clean).length;
  const lead = `Set against ${c.hand}, which does: solved again without the hands below, ${data.hand} plays as ${c.hand} does${agree > 1 ? ` (the same test came out clean against ${agree} of ${data.compared.length} hands)` : ''}.`;
  return [opening, lead, ...deciding.map((g) => groupLine(g, ctx)), rowLine(deciding[0], ctx)].filter(Boolean);
}

const SHORT = Object.freeze([
  (data) => WORDS[0](data),
  (data) => rangeWords(data),
  (data) => pairShort(data, `${data.row} never plays "${data.action}" here; it comes from ${list(data.rowsUsing.map((r) => r.row))}.`),
  (data) => pairShort(data, `${data.row} plays "${data.action}" ${pct(data.shares.row)} of the time and ${data.hand} ${pct(data.shares.hand)}; hands that mostly do include ${list(data.doers.slice(0, 3))}.`)
]);

const WORDS = Object.freeze([(data) => [`The solve plays this hand "${data.action}" ${pct(data.shares.hand)} of the time, so that choice is part of its play.`], rangeWords, rowWords, pairWords]);

/** { data, words } for a conclusion. */
export function conclusionWords(conclusion, hand) {
  const { scene, k } = conclusion;
  const data = {
    hand: COMBO_NAMES[hand], river: scene.session.cards.length === 5, action: scene.view.actions[k], row: BAR_NAMES[scene.board.bars[hand]], shares: conclusion.shares,
    where: WHERE_NAMES[conclusion.where], rowsUsing: conclusion.where === WHERE.ROW ? rowsUsing(scene, k) : [],
    bringers: conclusion.bringers.map((move) => bringerData(scene, move)), doers: conclusion.doers.map((h) => COMBO_NAMES[h]),
    compared: conclusion.compared.map((c) => comparedData(scene, hand, { ...c, k })), ways: conclusion.ways
  };
  data.common = commonGroups(data.compared);
  return { data, words: SHORT[conclusion.where](data), detail: WORDS[conclusion.where](data) };
}
