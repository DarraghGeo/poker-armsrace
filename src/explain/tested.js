// The part of the prose answer that says which difference from the neighbours is the reason. Each
// property on which the neighbours differ from the hand is looked up among the hand's one-card
// variations: where giving the hand the neighbours' value moves it to their side of the action,
// that property is the reason; where it leaves the play alone, it is said not to be. A change in
// what the hand blocks is told card by card: which of their hands each card sits in, with
// examples, and how those hands answer. After the test comes what the change does: whether the
// other hand gets different folds, does differently when called, or wins a different share at showdown.
import { shapeOf } from '../cards/combos.js';
import { cardSaid, doesWords, handSaid, itVerb, list, often, pct, SHOWDOWN, worthsSaid, youVerb } from './said.js';

/** Giving the hand a property confirms it from this move in the action's share; below REFUTES it is not the reason. */
const CONFIRMS = 0.25;
const REFUTES = 0.1;
const SAME_SHOWDOWN = 0.05;
const BLOCK_MOVED = 0.03;
/** The folds a bet gets count as changed from this move in their share. */
const FOLDS_MOVED = 0.03;
const REFUTED_SAID = 2;
const GROUPS_SAID = 2;
const EXAMPLES = 2;
/** A group is named among what a card takes out from this share of all the card takes out. */
const CARD_SHARE = 0.15;
/** Properties that follow from the others, so are not named as what a hand has. */
const DERIVED = new Set(['bar', 'place']);
const BLOCKING = new Set(['blocksTheirStrong', 'blocksTheirWeak', 'blocksTheirMissedDraws']);
const NOUN = Object.freeze({
  kind: 'made hand', highCard: 'high card', kicker: 'kicker', overcards: 'overcard', draw: 'draw', backdoors: 'backdoor draw',
  suitCard: 'card of the board\'s suit', missedDraw: 'missed draw', standing: 'showdown value', blocksTheirStrong: 'blockers', blocksTheirWeak: 'blockers', blocksTheirMissedDraws: 'blockers'
});
const REASONS_SAID = 3;
/** A hand never takes an action it plays less than this often. */
const LITTLE = 0.05;

/** A value with the article it is spoken with: "a good kicker", "the top kicker", "an open-ended straight draw". */
function withArticle(value) {
  if (/^top kicker/.test(value)) return `the ${value}`;
  if (/^open/.test(value)) return `an ${value}`;
  return /^(good|weak|missed|flush|straight|gutshot|backdoor|nut)/.test(value) ? `a ${value}` : value;
}

/** A property's value as something a hand has; equity standing is showdown value on the river. */
function has(why, property, value) {
  if (property === 'standing') return why.properties.river ? SHOWDOWN[value] : `a hand that is ${value} against their range`;
  return value === 'none' ? `no ${NOUN[property]}` : withArticle(value);
}
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const shareOf = (play, action) => play[action] ?? 0;
/** How far a play has moved to the neighbours' side of the gap's action. */
const moveOf = (why, gap, play) => (gap.less ? 1 : -1) * (shareOf(play, gap.action) - shareOf(why.play, gap.action));

/** One difference from the neighbours, tested: the tightest variations that give the hand their value, and how far they move it. */
function testOf(why, gap, d) {
  const fits = why.properties.variations.filter((v) => v.changed.some((x) => x.property === d.property && x.there === d.there));
  if (!fits.length) return null;
  const least = Math.min(...fits.map((v) => v.changed.length));
  const tight = fits.filter((v) => v.changed.length === least).sort((a, b) => moveOf(why, gap, b.play) - moveOf(why, gap, a.play));
  const move = mean(tight.map((v) => moveOf(why, gap, v.play)));
  return { ...d, move, variation: move >= CONFIRMS ? tight[0] : tight[tight.length - 1] };
}

/** A one-card variation that is one of the neighbours themselves and moves to their side, staying in the row; the widest move first. */
function directOf(why, gap) {
  const is = (v) => gap.shapes.includes(shapeOf(v.hand)) && !v.changed.some((x) => x.property === 'bar') && moveOf(why, gap, v.play) >= CONFIRMS;
  return why.properties.variations.filter(is).sort((a, b) => moveOf(why, gap, b.play) - moveOf(why, gap, a.play))[0] ?? null;
}

/**
 * The differences from most of the neighbours that a variation changes on the hand, each with what
 * the hand `became`; `loose` where that is not the neighbours' own value, kept only where nothing
 * but showdown value was changed to their value. Showdown value, which follows from the rest, comes last.
 */
function carried(gap, v) {
  const changeOf = (d) => v.changed.find((x) => x.property === d.property);
  const found = gap.apart.filter((d) => !DERIVED.has(d.property) && changeOf(d));
  const told = found.map((d) => ({ ...d, became: changeOf(d).there, loose: changeOf(d).there !== d.there }));
  const exact = told.filter((d) => !d.loose);
  const kept = exact.some((d) => d.property !== 'standing') ? exact : told;
  return kept.sort((a, b) => (a.property === 'standing' ? 1 : 0) - (b.property === 'standing' ? 1 : 0));
}

/**
 * The differences that are the reason and those shown not to be. The reason is shown by turning
 * the hand into one of the neighbours where one card does that, else by the difference whose
 * change moves the hand furthest.
 */
function sorted(why, gap) {
  const tests = gap.apart.filter((d) => !DERIVED.has(d.property)).map((d) => testOf(why, gap, d)).filter(Boolean);
  const confirmed = tests.filter((t) => t.move >= CONFIRMS).sort((a, b) => b.move - a.move);
  const direct = directOf(why, gap);
  const lead = direct && carried(gap, direct).length ? direct : confirmed[0]?.variation ?? null;
  const moved = new Set((lead?.changed ?? []).map((x) => x.property));
  const refuted = tests.filter((t) => t.move < REFUTES && !moved.has(t.property));
  return { lead, reasons: lead ? carried(gap, lead) : [], refuted: onePerNoun(refuted).slice(0, REFUTED_SAID) };
}

/** Tests kept one per noun, so the three blocking facts are told once. */
function onePerNoun(tests) {
  const seen = new Set();
  return tests.filter((t) => !seen.has(NOUN[t.property]) && seen.add(NOUN[t.property]));
}

/** What the neighbours have where the hand has something else; blocking is named only where it will be told. */
function differWords(why, found) {
  const plain = found.reasons.filter((t) => !BLOCKING.has(t.property)).slice(0, REASONS_SAID).map((t) => `${has(why, t.property, t.there)} where you have ${has(why, t.property, t.here)}`);
  const blockers = blockerSentence(why, found.lead) !== null;
  if (!plain.length) return 'They hold different blockers.';
  return `They have ${list(plain)}${blockers ? ', and they hold different blockers' : ''}.`;
}

/** How a variation plays, told against the gap: that it takes the action, or what it does instead. */
function becomes(gap, v) {
  return gap.less ? `it ${itVerb(gap.action)} ${often(shareOf(v.play, gap.action))}` : `it ${doesWords(v.play)}`;
}

function reasonSentence(why, found, gap) {
  const loose = found.reasons.filter((t) => t.loose && !BLOCKING.has(t.property)).map((t) => has(why, t.property, t.became));
  const as = loose.length ? ` (${list(loose)})` : '';
  return `${differWords(why, found)} Make yours ${handSaid(found.lead.hand)}${as} and ${becomes(gap, found.lead)}.`;
}

function refutedSentence(why, t) {
  const noun = NOUN[t.property];
  const as = BLOCKING.has(t.property) ? handSaid(t.variation.hand) : `${handSaid(t.variation.hand)} (${has(why, t.property, t.there)})`;
  return `The ${noun} ${noun.endsWith('s') ? 'are' : 'is'} not it: as ${as} your hand still ${doesWords(t.variation.play)}.`;
}

/** The answer whose blocked share moves most between the hand and a variation; null where none moves. */
function movedLabel(why, v) {
  const mine = why.properties.measures.removes;
  if (!mine || !v.measures.removes) return null;
  const moveOn = (label) => Math.abs(mine[label] - v.measures.removes[label]);
  const [label] = Object.keys(mine).sort((a, b) => moveOn(b) - moveOn(a));
  return moveOn(label) >= BLOCK_MOVED ? label : null;
}

/** One card's blocking in words: the groups of their hands holding it that give the answer most, with examples. */
function cardWords(why, name, plan) {
  const { label, kept } = plan;
  const free = (g) => g.examples.filter((hand) => !hand.includes(kept)).slice(0, EXAMPLES);
  const weight = (g) => g.share * (g.answer?.[label] ?? 0);
  const groups = [...why.properties.cards[name].groups].sort((a, b) => weight(b) - weight(a));
  const total = groups.reduce((sum, g) => sum + weight(g), 0);
  const told = groups.filter((g) => weight(g) >= CARD_SHARE * total && weight(g) > 0).slice(0, GROUPS_SAID);
  return told.length ? list(told.map((g) => `their ${g.what} (${list(free(g).map(handSaid))})`)) : 'almost none of them';
}

const sameShowdown = (why, v) => Math.abs((why.properties.measures.beats ?? 0) - (v.measures.beats ?? 1)) < SAME_SHOWDOWN;

/**
 * The blocking change between the hand and a one-card variation, card by card. Told where the
 * variation's showdown value is the hand's and the share of one of their answers that it blocks
 * moves, so the change is in the blockers alone; null otherwise.
 */
export function blockerSentence(why, v) {
  const label = v?.swapped && sameShowdown(why, v) ? movedLabel(why, v) : null;
  if (!label) return null;
  const { measures, measuredOn } = why.properties;
  const plan = { label, kept: [why.hand.slice(0, 2), why.hand.slice(2)].find((card) => card !== v.swapped.from) };
  const mine = `Your ${cardSaid(v.swapped.from)} takes out hands that ${youVerb(label)} when you ${youVerb(measuredOn)}: ${cardWords(why, v.swapped.from, plan)}.`;
  const its = `The ${cardSaid(v.swapped.to)} takes out ${cardWords(why, v.swapped.to, plan)}.`;
  return `${mine} ${its} In all you block ${pct(measures.removes[label])} of the hands that ${youVerb(label)}, and ${handSaid(v.hand)} blocks ${pct(v.measures.removes[label])}.`;
}

/** One measure set beside another hand's: what to say where it is the same, or how it changed and by how much; null where either is missing. */
function part(mine, its, plan) {
  if (!Number.isFinite(mine) || !Number.isFinite(its)) return null;
  const size = Math.abs(mine - its);
  return size < plan.moved ? { same: plan.same } : { changed: plan.changed(mine, its), size };
}

/** Whether the hand is facing a bet at this decision. */
const facingBet = (why) => 'fold' in why.play;

/**
 * How often a bet gets a fold, and how the hand does when called: the hand beside another, on the
 * action measured. Left out facing a bet unless the raise is what was asked about.
 */
function betParts(why, other) {
  const [m, o, on] = [why.properties.measures, other.measures, why.properties.measuredOn];
  if (facingBet(why) && on !== why.taken?.action) return [];
  const folds = { moved: FOLDS_MOVED, same: `gets the same folds with ${on}`, changed: (a, b) => `gets a fold ${pct(b)} of the time with ${on} where you get one ${pct(a)}` };
  const called = { moved: SAME_SHOWDOWN, same: 'does no better when called', changed: (a, b) => `beats ${pct(b)} of the hands that call where you beat ${pct(a)}` };
  return [part(m.facing?.fold, o.facing?.fold, folds), part(m.aheadWhenCalled, o.aheadWhenCalled, called)];
}

/** What the hand wins without a bet: the share of their range it beats on the river, its equity before. */
function showdownPart(why, other) {
  const [m, o] = [why.properties.measures, other.measures];
  const whom = facingBet(why) ? 'of the hands that bet' : 'of their range at showdown';
  if (!why.properties.river) return part(m.equity, o.equity, { moved: SAME_SHOWDOWN, same: 'has the same equity', changed: (a, b) => `has ${pct(b)} equity where you have ${pct(a)}` });
  return part(m.beats, o.beats, { moved: SAME_SHOWDOWN, same: 'has the same showdown value', changed: (a, b) => `beats ${pct(b)} ${whom} where you beat ${pct(a)}` });
}

/** The closing of a comparison in which no measure moved: the blockers where they will be told, else a fine choice. */
const SAME_END = Object.freeze({ true: 'so what is left is what the cards block', false: 'so the two are worth about the same here and the choice between them is a fine one' });

/**
 * What changes between the hand and another ({ hand, measures }: a variation of it or a neighbour)
 * in the three things a play is worth by: the folds a bet gets, how it does when called, and what
 * it wins at showdown. Only the widest change is told. Null where the other has no measures.
 */
export function effectSentence(why, other) {
  if (!other?.measures) return null;
  const parts = [...betParts(why, other), showdownPart(why, other)].filter(Boolean);
  const [same, changed, name] = [parts.map((p) => p.same).filter(Boolean), parts.filter((p) => p.changed).sort((a, b) => b.size - a.size), handSaid(other.hand)];
  if (!parts.length) return null;
  if (!changed.length) return `${name} ${list(same)}, ${SAME_END[blockerSentence(why, other) !== null]}.`;
  const told = `${changed[0].changed}`;
  return same.length ? `${name} ${list(same)}. What changes${changed.length > 1 ? ' most' : ''} is that it ${told}.` : `${name} ${told}.`;
}

/** The variations that move the hand to the neighbours' side, those of its own row first, then the fewest changes. */
function movers(why, gap) {
  const staysInRow = (v) => (v.changed.some((x) => x.property === 'bar') ? 1 : 0);
  const found = why.properties.variations.filter((v) => moveOf(why, gap, v.play) >= CONFIRMS && (!gap.less || shareOf(v.play, gap.action) >= 0.5));
  return found.sort((a, b) => staysInRow(a) - staysInRow(b) || a.changed.length - b.changed.length || moveOf(why, gap, b.play) - moveOf(why, gap, a.play));
}

/** What changed in a variation, in plain words. */
export function changeWords(why, v) {
  const changes = v.changed.filter((x) => !DERIVED.has(x.property) && !BLOCKING.has(x.property)).map((x) => has(why, x.property, x.there));
  if (changes.length) return ` (${list(changes.slice(0, REASONS_SAID))})`;
  return v.swapped ? ' (different blockers)' : ' (the same cards in other suits)';
}

/** The variation that moves the hand, where no difference from most of the neighbours does: one of the neighbours a card away, else the tightest change. */
function fallback(why, gap) {
  const direct = directOf(why, gap);
  const best = direct ?? movers(why, gap)[0];
  if (!best) return { lead: null, sentences: [gap.less ? `No change of one card makes this hand ${youVerb(gap.action)} most of the time.` : 'No change of one card takes it off that play.'] };
  const head = direct ? 'One of them is a card away: as' : `It ${gap.less ? 'would' : 'changes'} as`;
  return { lead: best, sentences: [`${head} ${handSaid(best.hand)}${changeWords(why, best)}${direct ? '' : ':'} ${becomes(gap, best)}.`] };
}

/**
 * What the action asked about and the hand's own play each win the other hand, where the hand never
 * takes the action: the two set side by side show which way the other hand goes. Null otherwise.
 */
export function worthOther(why, other) {
  const [t, main, worth] = [why.taken, why.main, other?.measures?.worth];
  if (!t || !worth || t.share >= LITTLE || t.action === main.action) return null;
  return worthPair(handSaid(other.hand), [t.action, worth[t.action]], [main.action, worth[main.action]]);
}

/** Two plays' worth to a hand in one sentence; null where the solve has no value for either. */
function worthPair(name, taken, play) {
  if (!Number.isFinite(taken[1]) || !Number.isFinite(play[1])) return null;
  return `So with ${name}, ${worthsSaid(taken, play)}.`;
}

/** What the change does (see effectSentence), what each play then wins, and the blockers card by card where that is where it lies. */
const mechanism = (why, other) => [effectSentence(why, other), worthOther(why, other), blockerSentence(why, other)].filter(Boolean);

function withBlockers(why, told) {
  const blockers = blockerSentence(why, told.lead);
  return { lead: told.lead, blockers: Boolean(blockers), sentences: [...told.sentences, ...mechanism(why, told.lead)] };
}

/** Differences no change of one card can make on the hand: named, and said to be untested. */
function untestedSentence(why, untested) {
  const told = untested.map((d) => `${has(why, d.property, d.there)} where you have ${has(why, d.property, d.here)}`);
  return `They have ${list(told)}. One card cannot give your hand that, so it could not be tested here.`;
}

/** The neighbours named: those holding what the leading reason names, else the heaviest. */
function whoWords(gap, found, rowName) {
  const named = found.reasons.find((t) => !BLOCKING.has(t.property))?.examples ?? gap.others;
  return `The ${rowName} that ${gap.less ? 'do' : 'do not'} ${youVerb(gap.action)} are hands like ${list(named)}.`;
}

/**
 * { lead, blockers, sentences }: the neighbours on the other side of the gap's action, which
 * difference from them is the reason, which is not, and what the blockers do. `lead` is the
 * variation the reason was shown by; `blockers` says whether the blockers were told.
 */
export function testedWords(why, gap, rowName) {
  if (!gap.others.length) return withBlockers(why, fallback(why, gap));
  const found = sorted(why, gap);
  const who = whoWords(gap, found, rowName);
  if (found.lead) return { lead: found.lead, blockers: blockerSentence(why, found.lead) !== null, sentences: [who, reasonSentence(why, found, gap), ...mechanism(why, found.lead), ...found.refuted.map((t) => refutedSentence(why, t))] };
  const untested = gap.apart.filter((d) => !DERIVED.has(d.property) && !BLOCKING.has(d.property) && !testOf(why, gap, d)).slice(0, REASONS_SAID);
  if (untested.length) return { lead: null, blockers: false, sentences: [who, untestedSentence(why, untested), effectSentence(why, gap.example), worthOther(why, gap.example)].filter(Boolean) };
  return withBlockers(why, unfound(why, gap, { who, refuted: found.refuted }));
}

/** No difference from the neighbours moves the hand: those shown not to be it, then the nearest change that does. */
function unfound(why, gap, told) {
  const other = fallback(why, gap);
  const none = told.refuted.length ? told.refuted.map((t) => refutedSentence(why, t)) : ['Nothing that most of them have and you do not does it when it is changed on your hand.'];
  return { lead: other.lead, sentences: [told.who, ...none, ...other.sentences] };
}
