// The answer as a short paragraph, spoken to the player the way a coach reviews a hand: what you
// do with it, where it sits in your range, which of your similar hands do the other thing and
// how they differ, which of their hands that runs through (what you block, what calls, what
// beats you), and what the hand would need to be to do it too. The wording is fixed; every fact
// in it is read from this spot's findings, and a sentence with no finding behind it is left out.
import { shapeOf } from '../cards/combos.js';

const SHOWN = 0.05;
const ALWAYS = 0.95;
const MOSTLY = 0.5;
const LITTLE = 0.05;
const GROUPS_SAID = 2;
const APART_SAID = 3;
const EXAMPLES = 2;
const BLOCKING = Object.freeze({ blocksTheirStrong: 'their strong hands', blocksTheirWeak: 'their weak hands', blocksTheirMissedDraws: 'their missed draws' });
/** The equity bands as a coach says them on the river, where equity is what the hand wins at showdown. */
const SHOWDOWN = Object.freeze({
  'way behind': 'basically no showdown value', behind: 'very little showdown value', 'slightly behind': 'some showdown value', even: 'decent showdown value',
  'slightly ahead': 'good showdown value', ahead: 'a lot of showdown value', 'way ahead': 'about as much showdown value as you can have'
});
const PLACE = Object.freeze({ 'weakest third': 'at the bottom of', 'middle third': 'in the middle of', 'strongest third': 'at the top of' });
const pct = (x) => `${Math.round(x * 100)}%`;
const often = (x) => (x >= ALWAYS ? 'every time' : `${pct(x)} of the time`);
const list = (items) => (items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}` : items[0] ?? '');
const shares = (play) => Object.entries(play).filter(([, v]) => v >= SHOWN).sort((a, b) => b[1] - a[1]);
const valueOf = (why, key) => why.properties.properties.find((p) => p.property === key)?.value;
const rowName = (why) => `${why.row.bar.toLowerCase()} hands`;
/** An action as a verb with "it" or "you": "checks" / "check", "bets 33% pot" / "bet 33% pot". */
const verb = (label, plural) => (plural ? label : label.replace(/^(\w+)/, '$1s'));

/** What the hand does: "always checks", or its mix. */
function doesWords(play) {
  const [[label, share], ...rest] = shares(play);
  if (share >= ALWAYS) return `always ${verb(label)}`;
  return `mostly ${verb(label)} (${pct(share)}) and sometimes ${list(rest.map(([l, v]) => `${verb(l)} (${pct(v)})`))}`;
}

/** Sentence 1: the verdict, and what your similar hands do with the action asked about. */
function opening(why, c) {
  const head = `${why.hand} ${doesWords(why.play)} here`;
  if (!c) return `${head}, and that is what the rest of your ${rowName(why)} do too.`;
  if (c.shares.row < LITTLE) return `${head}, and none of your ${rowName(why)} want to ${c.action} either; that play belongs to other parts of your range.`;
  return `${head}, even though your ${rowName(why)} as a group ${c.action} ${often(c.shares.row)}.`;
}

/** Sentence 2: where the hand sits: its showdown value (equity before the river) and its place among its row. */
function standing(why) {
  const band = valueOf(why, 'standing');
  const place = PLACE[valueOf(why, 'place')];
  if (!band || !place) return null;
  const value = why.properties.river ? `You have ${SHOWDOWN[band]}` : `You are ${band} against their range`;
  return `${value}, and you are ${place} your ${rowName(why)}.`;
}

const BLOCKS = Object.freeze({ blocks: 'blocking', 'does not block': 'unblocking', neutral: 'not especially blocking' });
/** A blocking value in words: "blocking their strong hands". */
const blocking = (key, value) => `${BLOCKS[value] ?? value} ${BLOCKING[key]}`;

/** One difference between the neighbours and the hand, or null where sentence 2 covers it or it has no plain wording. */
function differs(d) {
  if (d.here === 'none' || d.there === 'none' || d.property === 'place') return null;
  if (BLOCKING[d.property]) return `${blocking(d.property, d.there)} where you are ${blocking(d.property, d.here)}`;
  if (d.property === 'standing') return `${d.there} against their range where you are ${d.here}`;
  return `${d.there} where you have ${d.here}`;
}

/** Sentence 3: your similar hands that do take the action, and how they differ from this one. */
function neighbours(why, c) {
  const gap = why.neighbours.gaps.find((g) => g.action === c.action && g.less);
  if (!gap || !gap.others.length) return null;
  const who = `The ${rowName(why)} that do ${c.action} are hands like ${list(gap.others)}`;
  const apart = gap.apart.map(differs).filter(Boolean).slice(0, APART_SAID);
  return apart.length ? `${who}: ${apart.join(', ')}.` : `${who}, and nothing that matters separates them from yours.`;
}

const REPLIES = Object.freeze({ fold: 'fold', call: 'call', raise: 'raise' });

/** How a group of their hands answers the action, as a clause; empty where it has no answer. */
function replyWords(g, action) {
  const answer = g.answers?.[action];
  if (!answer) return '';
  const [[label, share]] = shares(answer);
  const reply = REPLIES[label.split(' ')[0]];
  return `, and those hands ${reply ?? label} ${often(share)} when you ${action}`;
}

/** One deciding group of their hands: what you block or unblock, and what beats you. */
function groupSentence(g, c, other) {
  const them = `their ${g.what} (${list([...new Set(g.examples.map(shapeOf))].slice(0, EXAMPLES))})`;
  const reply = replyWords(g, c.action);
  if (g.beats === 'hand only') return `You lose to ${them} where ${other} beats it${reply}.`;
  if (g.beats === 'other only') return `You beat ${them} where ${other} loses to it${reply}.`;
  if (g.blockedBy === 'hand') return `You block ${them} and ${other} does not${reply}.`;
  return `You unblock ${them}, which ${other} blocks${reply}.`;
}

/** The deciding groups of a comparison, one per description. */
function deciding(lead) {
  const seen = new Set();
  return lead.groups.filter((g) => g.decides && !seen.has(g.what) && seen.add(g.what)).slice(0, GROUPS_SAID);
}

/** Sentences 4: which of their hands the difference runs through; or that the two hands could trade places. */
function through(c) {
  const lead = c.compared.find((x) => x.clean) ?? c.compared[0];
  if (!lead) return [];
  const other = shapeOf(lead.hand);
  if (lead.clean) return deciding(lead).map((g) => groupSentence(g, c, other));
  if (lead.exchange?.verdict === 'can trade plays') return [`Nothing about this exact hand decides it: your range needs some of these hands on each side, and this one could trade places with ${other}.`];
  return [];
}

/** Sentence 5: what the hand would need to be to take the action. */
function wouldTake(why, c) {
  const all = why.properties.properties.flatMap((p) => p.variations.map((v) => ({ p, v })));
  const best = all.filter(({ v }) => (v.play[c.action] ?? 0) >= MOSTLY).sort((a, b) => b.v.play[c.action] - a.v.play[c.action])[0];
  if (!best) return null;
  const there = best.v.changed.find((x) => x.property === best.p.property).there;
  const what = BLOCKING[best.p.property] ? blocking(best.p.property, there) : there;
  return `Make it ${best.v.hand} (${what}) and you ${c.action} ${often(best.v.play[c.action])}.`;
}

/** The action is not in your range's play at all. */
function rangeNever(c) {
  const b = c.bringers[0];
  const would = b ? ` It would come in if ${b.range === 'other' ? 'their' : 'your'} range had ${b.made === 'halved' ? 'half' : 'twice'} as much ${b.row.toLowerCase()}.` : '';
  return [`Nothing in your range wants to ${c.action} here, so this is not about your hand.${would}`];
}

/** The answer's sentences, in order. `why` holds { hand, play, row, neighbours, properties, conclusion }. */
export function proseOf(why) {
  const c = why.conclusion;
  if (!c) return [opening(why, null), standing(why)].filter(Boolean);
  if (c.where === 'the range never does this here') return [`${why.hand} ${doesWords(why.play)} here.`, ...rangeNever(c)];
  return [opening(why, c), standing(why), neighbours(why, c), ...through(c), wouldTake(why, c)].filter(Boolean);
}
