// How things are said in the prose answer: cards with their suit signs, shares as a coach says
// them, actions as verbs, and the fixed names for where a hand stands.
const SUITS = Object.freeze({ s: '♠', h: '♥', d: '♦', c: '♣' });
const ALWAYS = 0.95;
const NEVER = 0.05;
const SHOWN = 0.05;

export const pct = (x) => `${Math.round(x * 100)}%`;
/** 'Ad' as A♦. */
export const cardSaid = (name) => `${name[0]}${SUITS[name[1]]}`;
/** 'AdKc' as A♦K♣. */
export const handSaid = (name) => cardSaid(name.slice(0, 2)) + cardSaid(name.slice(2));
export const list = (items) => (items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}` : items[0] ?? '');
/** A share as it is spoken after a verb: "every time", "58% of the time", "never". */
export function often(x) {
  if (x >= ALWAYS) return 'every time';
  return x < NEVER ? 'almost never' : `${pct(x)} of the time`;
}
/** The actions of a play worth saying, most played first: [[label, share]]. */
export const shares = (play) => Object.entries(play).filter(([, v]) => v >= SHOWN).sort((a, b) => b[1] - a[1]);
/** The verb a sized action is spoken with; the label itself is spoken as the size (B33) or as all-in. */
const SIZED = Object.freeze({ bet: ['uses', 'use'], allin: ['goes', 'go'] });
const sizedOf = (label) => SIZED[label.split(' ')[0]];
/** An action as a verb after "it": "checks", "uses B33", "goes all-in". */
export const itVerb = (label) => (sizedOf(label) ? `${sizedOf(label)[0]} ${label}` : label.replace(/^(\w+)/, '$1s'));
/** An action as a verb after "you", "they" or "to": "check", "use B33", "go all-in". */
export const youVerb = (label) => (sizedOf(label) ? `${sizedOf(label)[1]} ${label}` : label);

/** What a hand does: "always checks", or its mix. */
export function doesWords(play) {
  const [[label, share], ...rest] = shares(play);
  if (share >= ALWAYS) return `always ${itVerb(label)}`;
  return `mostly ${itVerb(label)} (${pct(share)}) and sometimes ${list(rest.map(([l, v]) => `${itVerb(l)} (${pct(v)})`))}`;
}

/** The equity bands as a coach says them on the river, where equity is what the hand wins at showdown. */
export const SHOWDOWN = Object.freeze({
  'way behind': 'basically no showdown value', behind: 'very little showdown value', 'slightly behind': 'some showdown value', even: 'decent showdown value',
  'slightly ahead': 'good showdown value', ahead: 'a lot of showdown value', 'way ahead': 'about as much showdown value as you can have'
});
export const PLACE = Object.freeze({ 'weakest third': 'at the bottom of', 'middle third': 'in the middle of', 'strongest third': 'at the top of' });
/** How their hands answer, as a verb after "they" or "which". */
const REPLIES = Object.freeze({ fold: 'fold', call: 'call', raise: 'raise' });

/** The main answer of a group of their hands, as "call every time"; '' where there is none. */
export function replySaid(answer) {
  if (!answer) return '';
  const [[label, share]] = shares(answer);
  return `${REPLIES[label.split(' ')[0]] ?? youVerb(label)} ${often(share)}`;
}

const GERUND = Object.freeze({ check: 'checking', call: 'calling', fold: 'folding', raise: 'raising' });
/** An action as a thing done: "checking", or the bet's size. */
export const named = (label) => GERUND[label.split(' ')[0]] ?? label;

/** What a play wins on average, from its worth as a share of the pot; `short` leaves the pot unsaid. */
export function worthSaid(label, worth, short = false) {
  const points = Math.round(worth * 100);
  if (label === 'fold') return 'costs nothing more';
  if (points === 0) return 'breaks even';
  return `${points > 0 ? 'wins' : 'loses'} about ${Math.abs(points)}%${short ? '' : ' of the pot'}`;
}

/**
 * Two plays' worth to a hand set side by side: "B150 wins about 21% of the pot, but checking wins
 * about 25%". Where they round alike they are said to come out the same. `tail` follows the first figure.
 */
export function worthsSaid([a, x], [b, y], tail = '') {
  const points = Math.round(x * 100);
  if (points === Math.round(y * 100)) return `${named(a)} and ${named(b)} come out about the same${points > 0 ? ` (about ${points}% of the pot each)` : ''}`;
  const both = x > 0 && y > 0;
  return `${named(a)} ${worthSaid(a, x)}${a === 'fold' ? '' : tail}${both && y > x ? ', but' : ' and'} ${named(b)} ${worthSaid(b, y, both)}`;
}
