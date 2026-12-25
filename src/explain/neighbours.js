// The short answer: what the hand does more or less than its neighbours, and why. A neighbour is
// a hand of the same row. For each action the hand plays more or less than its row, it is set
// beside the neighbours on the other side of that action, and the properties on which it differs
// from most of them are named. Only properties the probe test found to change the hand's play
// are given as the why; the rest are left out.
import { BAR_NAMES, COMBOS } from '../constants.js';
import { COMBO_NAMES, shapeOf } from '../cards/combos.js';
import { FACTS, valueOf } from '../features/facts.js';
import { playOf } from '../verify/play.js';

/** The hand differs from its row on an action from this gap in share. */
const DIFFERS = 0.2;
/** A neighbour takes an action from this share of its play and leaves it below LEAVES. */
const TAKES = 0.5;
const LEAVES = 0.1;
/** A property sets the hand apart when this share of the neighbours (by weight) hold another value. */
const SEPARATES = 0.7;
const LINES = 3;
const NAMED = 3;
const SAID = Object.freeze({
  bar: 'row', kind: 'made hand', highCard: 'high card', kicker: 'kicker', overcards: 'overcards', draw: 'draw', backdoors: 'backdoor draws',
  suitCard: 'suits against the board', missedDraw: 'missed draw', place: 'place in its row', standing: 'equity',
  blocksTheirStrong: 'blocking their strong hands', blocksTheirWeak: 'blocking their weak hands', blocksTheirMissedDraws: 'blocking their missed draws'
});
const pct = (x) => `${Math.round(x * 100)}%`;
const list = (items) => items.join(', ');

function rowOf(scene, hand) {
  const reach = scene.view.reach[scene.view.player];
  const ids = [];
  for (let h = 0; h < COMBOS; h++) if (reach[h] > 0 && h !== hand && scene.board.bars[h] === scene.board.bars[hand]) ids.push(h);
  return ids.sort((a, b) => reach[b] - reach[a]);
}

/** The first few distinct hands of a group, by shape, heaviest first. */
const shapesOf = (group) => [...new Set(group.map((h) => shapeOf(COMBO_NAMES[h])))];
const distinct = (group) => shapesOf(group).slice(0, NAMED);

/** The value most of a group holds for a fact, the hands that hold it, and the share of the group (by weight) that differs from the hand. */
function against(scene, item, hand, group) {
  const reach = scene.view.reach[scene.view.player];
  const column = item.column(scene);
  const weights = new Map();
  let mass = 0;
  for (const h of group) {
    mass += reach[h];
    weights.set(column[h], (weights.get(column[h]) ?? 0) + reach[h]);
  }
  const [code] = [...weights.entries()].sort((a, b) => b[1] - a[1])[0];
  const holders = group.filter((h) => column[h] === code);
  return { differs: 1 - (weights.get(column[hand]) ?? 0) / mass, theirs: valueOf(scene, item, holders[0]) ?? 'none', examples: distinct(holders) };
}

/**
 * Every property on which the hand differs from most of a group: [{ property, here, there, examples, matters }].
 * `examples` are neighbours that hold the group's value; `matters` marks the properties the probe
 * test found to change the hand's play.
 */
function setsApart(ctx, group) {
  const out = [];
  for (const item of FACTS) {
    const found = against(ctx.scene, item, ctx.hand, group);
    if (found.differs < SEPARATES) continue;
    out.push({ property: item.key, here: valueOf(ctx.scene, item, ctx.hand) ?? 'none', there: found.theirs, examples: found.examples, matters: ctx.matters.has(item.key) });
  }
  return out;
}

/** The heaviest of a group as { hand, measures }: the neighbour the hand is measured against; null for an empty group. */
const exampleOf = (ctx, group) => (group.length ? { hand: COMBO_NAMES[group[0]], measures: ctx.measure(group[0]) } : null);

/**
 * One action beside the row: the hand's share and the row's, the neighbours on the other side
 * (those that mostly take it where `less`, those that leave it otherwise: `others` the heaviest few,
 * `shapes` all of them, `example` the heaviest with its measures), and what sets the hand apart from them.
 */
function gapOf(ctx, k, less) {
  const { view } = ctx.scene;
  const share = (h) => view.probs[h * view.n + k];
  const others = ctx.row.filter((h) => (less ? share(h) >= TAKES : share(h) < LEAVES));
  const told = { others: distinct(others), shapes: shapesOf(others), example: exampleOf(ctx, others), apart: others.length ? setsApart(ctx, others) : [] };
  return { action: view.actions[k], hand: share(ctx.hand), row: ctx.rowPlay[k], less, ...told };
}

/** The actions the hand plays more or less than its row, widest gap first. */
function gapsOf(ctx) {
  const { view } = ctx.scene;
  const all = view.actions.map((_, k) => gapOf(ctx, k, view.probs[ctx.hand * view.n + k] < ctx.rowPlay[k]));
  return all.filter((g) => Math.abs(g.hand - g.row) >= DIFFERS).sort((a, b) => Math.abs(b.hand - b.row) - Math.abs(a.hand - a.row)).slice(0, LINES);
}

function whyWords(gap, rowName) {
  if (!gap.others.length) return '';
  const who = `The ${rowName} hands that ${gap.less ? 'do' : 'do not'} (such as ${list(gap.others)})`;
  const apart = gap.apart.filter((d) => d.matters);
  if (!apart.length) return ` ${who} do not differ from it in any property that changes its play: the row needs hands on both sides, and these are alike.`;
  return ` ${who} differ from it: ${apart.map((d) => `${SAID[d.property]}: ${d.there} (this hand: ${d.here})`).join('; ')}.`;
}

function gapWords(data, gap, said) {
  const told = whyWords(gap, data.row);
  const why = said.has(told) ? '' : told;
  said.add(told);
  return `It plays "${gap.action}" ${gap.less ? 'less' : 'more'} than its row (${pct(gap.hand)} against ${pct(gap.row)}).${why}`;
}

/**
 * { data, words } for a hand beside its row. `properties` is the property analysis's data: it
 * marks which differences were found to change the hand's play. `asked` is the label of the action
 * the answer is about, or null: `data.focus` then sets the hand beside the neighbours that take it.
 * `measure(h)` gives a hand's measures (see verify/meters.js).
 */
export function neighbourWords(scene, hand, plan) {
  const row = rowOf(scene, hand);
  const matters = new Set(plan.properties.properties.filter((p) => p.verdict === 'a reason' || p.verdict === 'tied to other properties').map((p) => p.property));
  const ctx = { scene, hand, row, matters, measure: plan.measure, rowPlay: playOf(scene.view, [...row, hand]) };
  const gaps = gapsOf(ctx);
  const k = scene.view.actions.indexOf(plan.asked);
  const data = { row: BAR_NAMES[scene.board.bars[hand]], neighbours: row.length, gaps, focus: k >= 0 ? gapOf(ctx, k, true) : null };
  const said = new Set();
  const words = gaps.length ? gaps.map((gap) => gapWords(data, gap, said)) : ['It plays every action about as often as its row does.'];
  return { data, words };
}
