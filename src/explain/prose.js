// The answer as a short paragraph, spoken to the player the way a coach reviews a hand. It starts
// from the action the player took: whether the hand takes it (and, where it never does, whether
// the solve rates it a close call). Then what happens when you take it (what folds, what continues, what you beat),
// what the hand does instead and what happens then, and last the hand beside the hands of its
// row: which of them do the other thing and which difference from them, tested by changing one
// card, is the reason. The wording is fixed; every fact in it is read from this spot's findings,
// and a sentence with no finding behind it is left out.
import { byPrice, outcomeWords } from './outcome.js';
import { doesWords, handSaid, itVerb, list, named, pct, PLACE, shares, worthsSaid, youVerb } from './said.js';
import { blockerSentence, changeWords, effectSentence, testedWords } from './tested.js';

const LITTLE = 0.05;
const MOSTLY = 0.5;
const ROW_SAID = 3;
/** A variation counts as playing differently from this distance. */
const DIFFERENT = 0.5;
/** Said after a play the hand never makes, only where the solve rates it almost as good as the hand's own. */
const CLOSE = ' It is close, though: the two plays are worth almost the same to this hand.';
const valueOf = (why, key) => why.properties.properties.find((p) => p.property === key)?.value;
const rowName = (why) => `${why.row.bar.toLowerCase()} hands`;
/** Sentence 1: the action taken against what the hand does, and how the solve rates it. */
function verdict(why) {
  const [t, hand] = [why.taken, handSaid(why.hand)];
  if (!t) return `${hand} ${doesWords(why.play)} here.`;
  if (t.share >= MOSTLY) return `${named(t.action)} is right with ${hand}: it ${doesWords(why.play)} here.`;
  if (t.share >= LITTLE) return `${named(t.action)} is part of the mix with ${hand}: it ${doesWords(why.play)} here.`;
  return `${hand} never ${itVerb(t.action)} here: it ${doesWords(why.play)}.${t.rated === 'close' ? CLOSE : ''}`;
}

/** What the action taken and the play each win this hand on average; null where the solve has no value or rates them close. */
function worthSentence(t, main) {
  if (t.worth === null || main.worth === null || t.rated === 'close') return null;
  return `With this hand, ${worthsSaid([t.action, t.worth], [main.action, main.worth], ' on average')}.`;
}

/** What happens with the play the hand makes, where the action taken has not already told it (a call and a fold are told by one price). */
const mainWords = (t, main) => (byPrice(t) && byPrice(main) ? [] : outcomeWords(main));

/** What happens with the action taken, then with the play the hand makes where that is another, and what each wins. */
function outcomes(why) {
  const [t, main] = [why.taken, why.main];
  if (!t) return outcomeWords(main);
  if (t.share >= MOSTLY || t.action === main.action) return outcomeWords(t);
  if (t.share >= LITTLE) return [...outcomeWords(t), `The rest of the time it mostly ${itVerb(main.action)}.`, ...mainWords(t, main)];
  return [...outcomeWords(t), `The play is to ${youVerb(main.action)}.`, ...mainWords(t, main), worthSentence(t, main)];
}

/** Where the hand sits among its row, and how the row plays. */
function rowSentence(why) {
  const place = PLACE[valueOf(why, 'place')];
  const mix = list(shares(why.row.play).slice(0, ROW_SAID).map(([label, v]) => `${label} ${pct(v)}`));
  return place ? `You are ${place} your ${rowName(why)}, which as a group play ${mix}.` : `Your ${rowName(why)} as a group play ${mix}.`;
}

/** What the row comparison has to explain, where no action was taken wrongly. */
function question(gap) {
  if (gap.less) return `So the thing to explain is why this hand ${gap.hand < LITTLE ? 'does not' : 'so rarely gets to'} ${youVerb(gap.action)} when they do.`;
  return `So the thing to explain is why this hand ${itVerb(gap.action)} so much more than they do.`;
}

/** For a hand that plays like its row: the smallest change of a card that would make it play differently, staying in its row where one does. */
function stopsIf(why) {
  const leavesRow = (v) => (v.changed.some((x) => x.property === 'bar') ? 1 : 0);
  const moved = why.properties.variations.filter((v) => v.away >= DIFFERENT);
  const best = moved.sort((a, b) => leavesRow(a) - leavesRow(b) || a.changed.length - b.changed.length || b.away - a.away)[0];
  if (!best) return ['No change of one card makes it play differently.'];
  return [`It takes a different hand to play differently: as ${handSaid(best.hand)}${changeWords(why, best)} it ${doesWords(best.play)}.`, effectSentence(why, best), blockerSentence(why, best)].filter(Boolean);
}

/** The hand beside its row for an action taken wrongly: who of the row does take it, and what they have. */
function wrongBeside(why, gap) {
  if (gap.row < LITTLE) return [`None of them ${youVerb(gap.action)} either.`, ...testedWords(why, { ...gap, others: [] }, rowName(why)).sentences];
  return testedWords(why, gap, rowName(why)).sentences;
}

/** The hand beside its row: the row's play, and what sets the hand apart from the hands on the other side. */
function beside(why) {
  const wrong = why.taken && why.taken.share < LITTLE;
  if (wrong && why.neighbours.focus) return [rowSentence(why), ...wrongBeside(why, why.neighbours.focus)];
  const gap = why.neighbours.gaps[0];
  if (!gap) return [rowSentence(why), ...stopsIf(why)];
  return [rowSentence(why), question(gap), ...testedWords(why, gap, rowName(why)).sentences];
}

/** The action is not in your range's play at all. */
function rangeNever(c) {
  const b = c.bringers[0];
  const would = b ? ` It would come in if ${b.range === 'other' ? 'their' : 'your'} range had ${b.made === 'halved' ? 'half' : 'twice'} as much ${b.row.toLowerCase()}.` : '';
  return `Nothing in your range wants to ${youVerb(c.action)} here, so this is not about your hand.${would}`;
}

/** The answer's sentences, in order. `why` holds { hand, play, row, taken, main, neighbours, properties, conclusion }. */
export function proseOf(why) {
  const c = why.conclusion;
  if (c?.where === 'the range never does this here') return [verdict(why), rangeNever(c), `The play is to ${youVerb(why.main.action)}.`, ...outcomeWords(why.main)];
  return [verdict(why), ...outcomes(why), ...beside(why)].filter(Boolean);
}
