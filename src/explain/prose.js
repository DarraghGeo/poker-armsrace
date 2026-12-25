// The answer as a short paragraph, spoken to the player the way a coach reviews a hand: what you
// do with it and what your similar hands do, where it sits in your range, which difference from
// those hands is the reason (tested by changing one card), what the blockers do, and which of
// their hands it shows up against. The wording is fixed; every fact in it is read from this
// spot's findings, and a sentence with no finding behind it is left out.
import { shapeOf } from '../cards/combos.js';
import { cardSaid, doesWords, handSaid, itVerb, list, pct, PLACE, replySaid, shares, SHOWDOWN, youVerb } from './said.js';
import { blockerSentence, changeWords, testedWords } from './tested.js';

const LITTLE = 0.05;
/** The hand plays an action about as often as its row within this gap. */
const NEAR = 0.2;
const ROW_SAID = 3;
const GROUPS_SAID = 2;
const EXAMPLES = 2;
const valueOf = (why, key) => why.properties.properties.find((p) => p.property === key)?.value;
const rowName = (why) => `${why.row.bar.toLowerCase()} hands`;

/** Sentence 1: what you do with the hand, and what your similar hands do as a group. */
function opening(why) {
  const row = list(shares(why.row.play).slice(0, ROW_SAID).map(([label, v]) => `${label} ${pct(v)}`));
  const how = why.neighbours.gaps.length ? 'play it differently' : 'play the same way';
  return `${handSaid(why.hand)} ${doesWords(why.play)} here. Your ${rowName(why)} as a group ${how}: ${row}.`;
}

/** Sentence 2: the question the rest answers. `gap` is the action the answer is about, beside the row. */
function question(gap) {
  if (gap.less && gap.row < LITTLE) return `None of them really ${youVerb(gap.action)}; that play belongs to other parts of your range.`;
  if (Math.abs(gap.hand - gap.row) < NEAR) return `You ${youVerb(gap.action)} about as often as that group does, so the thing to see is which hands do it most.`;
  if (!gap.less) return `So the question is why this hand ${itVerb(gap.action)} so much more than they do.`;
  return `So the question is why this hand ${gap.hand < LITTLE ? 'never' : 'so rarely'} gets to ${youVerb(gap.action)}.`;
}

/** Sentence 3: where the hand sits: its showdown value (equity before the river) and its place among its row. */
function standing(why) {
  const band = valueOf(why, 'standing');
  const place = PLACE[valueOf(why, 'place')];
  const { beats, equity } = why.properties.measures;
  if (!band || !place) return null;
  const value = why.properties.river ? `You have ${SHOWDOWN[band]} (you beat ${pct(beats)} of their range)` : `You are ${band} against their range (${pct(equity)} equity)`;
  return `${value}, and you are ${place} your ${rowName(why)}.`;
}

/** The cards of a hand that a blocked group's examples hold. */
const blockingCards = (hand, g) => [hand.slice(0, 2), hand.slice(2)].filter((card) => g.examples.some((name) => name.includes(card)));

/** A group the difference rests on because one of the two hands blocks it. */
function blockedSentence(why, g, ctx) {
  const mine = g.blockedBy === 'hand';
  const cards = list(blockingCards(mine ? why.hand : ctx.other, g).map(cardSaid));
  const them = `their ${g.what} (${list(g.examples.slice(0, EXAMPLES).map(handSaid))}), which ${replySaid(g.answers[ctx.action])} when you ${youVerb(ctx.action)}`;
  return mine ? `Your ${cards} blocks ${them}; ${handSaid(ctx.other)} does not.` : `${handSaid(ctx.other)} blocks ${them} with its ${cards}; you do not.`;
}

/** Groups that beat one of the two hands and not the other, told together where they answer alike. */
function showdownSentence(groups, ctx) {
  const [first] = groups;
  const reply = replySaid(first.answers?.[ctx.action]);
  const them = list(groups.map((g) => `their ${g.what} (${list([...new Set(g.examples.map(shapeOf))].slice(0, EXAMPLES))})`));
  const told = first.beats === 'hand only' ? `those hands beat you and lose to ${shapeOf(ctx.other)}` : `you beat those hands and ${shapeOf(ctx.other)} loses to them`;
  return reply ? `When you ${youVerb(ctx.action)}, ${them} ${reply}: ${told}.` : `Against ${them}: ${told}.`;
}

/**
 * The deciding groups of a comparison, one per description, those that beat one hand and not the
 * other first. A blocked group is told only with its answer, and not where the blockers were already told.
 */
function deciding(lead, ctx, blockersTold) {
  const seen = new Set();
  const told = (g) => !g.blockedBy || (!blockersTold && g.answers?.[ctx.action]);
  const kept = lead.groups.filter((g) => g.decides && told(g) && !seen.has(g.what) && seen.add(g.what));
  return kept.sort((a, b) => Boolean(a.blockedBy) - Boolean(b.blockedBy)).slice(0, GROUPS_SAID);
}

/** The showdown groups bundled by how they answer and whom they beat. */
function bundled(groups, ctx) {
  const bundles = new Map();
  for (const g of groups) {
    const key = `${g.beats}|${replySaid(g.answers?.[ctx.action])}`;
    bundles.set(key, [...(bundles.get(key) ?? []), g]);
  }
  return [...bundles.values()];
}

/** Sentences: which of their hands the difference shows up against; or that the two hands could trade places. */
function through(why, c, blockersTold) {
  const lead = c.compared.find((x) => x.clean) ?? c.compared[0];
  if (!lead) return [];
  const ctx = { action: c.action, other: lead.hand };
  const groups = lead.clean ? deciding(lead, ctx, blockersTold) : [];
  const blocked = groups.filter((g) => g.blockedBy).map((g) => blockedSentence(why, g, ctx));
  const shown = bundled(groups.filter((g) => !g.blockedBy), ctx).map((bundle) => showdownSentence(bundle, ctx));
  if (lead.clean) return [...shown, ...blocked];
  return lead.exchange?.verdict === 'can trade plays' ? [`Your range needs some of these hands on each side, and this one could trade places with ${handSaid(lead.hand)} at no cost.`] : [];
}

/** The action is not in your range's play at all. */
function rangeNever(c) {
  const b = c.bringers[0];
  const would = b ? ` It would come in if ${b.range === 'other' ? 'their' : 'your'} range had ${b.made === 'halved' ? 'half' : 'twice'} as much ${b.row.toLowerCase()}.` : '';
  return [`Nothing in your range wants to ${youVerb(c.action)} here, so this is not about your hand.${would}`];
}

/** A variation counts as playing differently from this distance. */
const DIFFERENT = 0.5;

/** For a hand that plays like its row: the smallest change of a card that would make it play differently, staying in its row where one does. */
function stopsIf(why) {
  const leavesRow = (v) => (v.changed.some((x) => x.property === 'bar') ? 1 : 0);
  const moved = why.properties.variations.filter((v) => v.away >= DIFFERENT);
  const best = moved.sort((a, b) => leavesRow(a) - leavesRow(b) || a.changed.length - b.changed.length || b.away - a.away)[0];
  if (!best) return ['No change of one card makes it play differently.'];
  return [`It takes a different hand to play differently: as ${handSaid(best.hand)}${changeWords(why, best)} it ${doesWords(best.play)}.`, blockerSentence(why, best)].filter(Boolean);
}

/** The action the answer is about, beside the row: the one asked about, else the widest gap; null where the hand plays as its row does. */
function focusOf(why) {
  const c = why.conclusion;
  return c && c.where !== 'the hand plays it' ? why.neighbours.focus : why.neighbours.gaps[0] ?? null;
}

/** The answer's sentences, in order. `why` holds { hand, play, row, neighbours, properties, conclusion }. */
export function proseOf(why) {
  const c = why.conclusion;
  if (c?.where === 'the range never does this here') return [`${handSaid(why.hand)} ${doesWords(why.play)} here.`, ...rangeNever(c)];
  const gap = focusOf(why);
  if (!gap) return [opening(why), standing(why), ...stopsIf(why)].filter(Boolean);
  const tested = testedWords(why, gap, rowName(why));
  const shown = c && gap.action === c.action ? through(why, c, tested.blockers) : [];
  return [opening(why), question(gap), standing(why), ...tested.sentences, ...shown].filter(Boolean);
}
