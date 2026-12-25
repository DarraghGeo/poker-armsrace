// The property analysis as data and as words: what the hand is, which of its properties are
// reasons for its play, and how it would play with each one changed.
import { cardA, cardB, cardName, COMBO_NAMES } from '../cards/combos.js';
import { FACTS, kindName, valueOf } from '../features/facts.js';
import { MISSED_NAMES, NO_MISSED_DRAW } from '../features/missed.js';
import { VERDICT } from '../verify/properties.js';

const VERDICT_NAMES = Object.freeze(['a reason', 'not a reason', 'tied to other properties', 'cannot be changed by changing a card']);
/** A property as a player would name it. */
const SAID = Object.freeze({
  bar: 'row', kind: 'made hand', highCard: 'high card', kicker: 'kicker', overcards: 'overcards', draw: 'draw', backdoors: 'backdoor draws',
  suitCard: 'suits against the board', missedDraw: 'missed draw', place: 'place in its row', standing: 'equity standing',
  blocksTheirStrong: 'blocking of their strong hands', blocksTheirWeak: 'blocking of their weak hands', blocksTheirMissedDraws: 'blocking of their missed draws'
});
const SHOWN = 0.05;
const MOVED = 0.05;
/** A change in what the hand blocks is said from this many points. */
const BLOCK_MOVED = 0.02;
const VARIATIONS_SAID = 2;
const BUNDLES_SAID = 3;
/** A variation is said to change the play from this distance (as verify/properties.js judges it). */
const CHANGED = 0.25;
const pct = (x) => `${Math.round(x * 100)}%`;
const list = (items) => items.join(', ');
const item = (key) => FACTS.find((f) => f.key === key);
const said = (scene, key, hand) => valueOf(scene, item(key), hand) ?? 'none';

function playOf(view, hand) {
  return Object.fromEntries(view.actions.map((label, k) => [label, view.probs[hand * view.n + k]]));
}
const playWords = (play) => list(Object.entries(play).filter(([, v]) => v >= SHOWN).map(([label, v]) => `${label} ${pct(v)}`));

/** The one card that differs between a hand and a probe, { from, to }; null where both cards changed. */
function swappedOf(hand, probe) {
  const mine = [cardA(hand), cardB(hand)];
  const theirs = [cardA(probe), cardB(probe)];
  const gone = mine.filter((card) => !theirs.includes(card));
  const come = theirs.filter((card) => !mine.includes(card));
  return gone.length === 1 ? { from: cardName(gone[0]), to: cardName(come[0]) } : null;
}

function variationData(found, hand, v) {
  const { scene } = found;
  const changed = v.differs.map((key) => ({ property: key, here: said(scene, key, hand), there: said(scene, key, v.hand) }));
  return { hand: COMBO_NAMES[v.hand], swapped: swappedOf(hand, v.hand), changed, play: playOf(scene.view, v.hand), away: v.away, measures: v.meters };
}

/** What a group of their hands is: its made hand and, where it has one, its missed draw. */
function whatOf(board, o) {
  const kind = kindName(board, o);
  return board.missed[o] < NO_MISSED_DRAW ? `${kind}, ${MISSED_NAMES[board.missed[o]]}` : kind;
}

const EXAMPLES = 3;

/** What one card blocks, as data: their hands holding it by group, and the share of each answer it rules out. */
function cardData(scene, blocks) {
  const groups = blocks.groups.map((g) => ({ what: whatOf(scene.board, g.ids[0]), examples: g.ids.slice(0, EXAMPLES).map((o) => COMBO_NAMES[o]), share: g.share, answer: g.answer }));
  return { card: cardName(blocks.card), share: blocks.share, removes: blocks.removes, groups };
}

function readingData(found, hand, reading) {
  const { scene } = found;
  const variations = [...reading.variations].sort((a, b) => b.away - a.away).map((v) => variationData(found, hand, v));
  const spared = reading.spared.map((v) => variationData(found, hand, v));
  return { property: reading.key, value: said(scene, reading.key, hand), verdict: VERDICT_NAMES[reading.verdict], tiedTo: reading.tiedTo, variations, spared };
}

/** What a hand's cards block, in words: the share of the hands giving each answer that they rule out. */
const blockWords = (removes) => list(Object.entries(removes).map(([label, share]) => `${(share * 100).toFixed(0)}% of the hands that ${label}`));

/** One measure in words where it moved by at least `least`, else null. */
function movedOne(name, from, to, least = MOVED) {
  if (from === null || to === null || from === undefined || to === undefined) return null;
  return Math.abs(from - to) >= least ? `${name} ${pct(to)} instead of ${pct(from)}` : null;
}

/** The measures that moved between the hand and a variation, in words. */
function movedWords(base, other, label) {
  const facing = Object.keys(base.facing ?? {}).map((key) => movedOne(`${key}s against "${label}"`, base.facing[key], other.facing?.[key]));
  const blocks = Object.keys(base.removes ?? {}).map((key) => movedOne(`blocking of the hands that ${key}`, base.removes[key], other.removes?.[key], BLOCK_MOVED));
  const parts = [movedOne('equity', base.equity, other.equity), movedOne('beating', base.beats, other.beats), ...facing, ...blocks, movedOne('ahead when called', base.aheadWhenCalled, other.aheadWhenCalled)].filter(Boolean);
  return parts.length ? ` (${list(parts)})` : '';
}

const thereOf = (v, key) => v.changed.find((c) => c.property === key).there;

/** How a variation would play, and which of its measures moved. */
const outcome = (data, v) => `it would play ${playWords(v.play)}${movedWords(data.measures, v.measures, data.measuredOn)}`;

/** The smaller changes of a property that left the play as it was, in words. */
function sparedWords(r) {
  const seen = [...new Set(r.spared.map((v) => `${thereOf(v, r.property)} (${v.hand})`))].slice(0, 3);
  return seen.length ? ` Changed to ${list(seen)}, its play stays as it is.` : '';
}

/** A property that changes alone: up to two of its changes that change the play. */
function reasonLine(data, r) {
  const shown = r.variations.filter((v) => v.away >= CHANGED).slice(0, VARIATIONS_SAID);
  return `Its ${SAID[r.property]} (${r.value}) is a reason on its own: ${shown.map((v) => `with ${thereOf(v, r.property)} (${v.hand}) ${outcome(data, v)}`).join('; ')}.${sparedWords(r)}`;
}

/** Properties that only change together, told once: the bundle, the hand it becomes, and how that hand plays. */
function bundleLine(data, bundle) {
  const v = bundle.variation;
  const names = bundle.keys.map((key) => `${SAID[key]} (${data.properties.find((r) => r.property === key).value} to ${thereOf(v, key)})`);
  return `These change together here and cannot be told apart: ${list(names)}. Changed (${v.hand}), ${outcome(data, v)}.${sparedWords(data.properties.find((r) => r.property === bundle.keys[0]))}`;
}

/** The tied readings merged by the set of properties that move together, tightest first. */
function bundlesOf(tied) {
  const seen = new Map();
  for (const r of tied) {
    const keys = [r.property, ...r.tiedTo].sort();
    const variation = r.variations.find((v) => v.away >= CHANGED);
    if (variation && !seen.has(keys.join())) seen.set(keys.join(), { keys, variation });
  }
  return [...seen.values()].sort((a, b) => a.keys.length - b.keys.length).slice(0, BUNDLES_SAID);
}

function measureLine(data) {
  const m = data.measures;
  const parts = [m.equity !== null && `${pct(m.equity)} equity against their range`, m.beats !== null && `${data.river ? 'beats' : 'is ahead of'} ${pct(m.beats)} of it`].filter(Boolean);
  const facing = m.facing ? ` When it plays "${data.measuredOn}", they ${playWords(m.facing)}${m.aheadWhenCalled !== null ? `, and it is ahead of ${pct(m.aheadWhenCalled)} of the hands that call` : ''}.` : '';
  const blocks = m.removes ? ` Its cards block ${blockWords(m.removes)}.` : '';
  return `${data.hand} has ${list(parts)}.${facing}${blocks}`;
}

/** The single card-changes after which the hand would mostly play `chosen`, one entry per hand it becomes. */
function wouldPlay(data, chosen) {
  const hits = new Map();
  const pairs = data.properties.flatMap((r) => r.variations.map((v) => [r, v])).filter(([, v]) => (v.play[chosen] ?? 0) >= 0.5);
  for (const [r, v] of pairs) if (!hits.has(v.hand)) hits.set(v.hand, `${v.hand} (${SAID[r.property]}: ${thereOf(v, r.property)})`);
  const found = [...hits.values()].slice(0, 4);
  return found.length ? `It would mostly play "${chosen}" as: ${list(found)}.` : `No single change of one of its cards makes it mostly play "${chosen}".`;
}

function wordsOf(data, chosen) {
  const by = (name) => data.properties.filter((r) => r.verdict === name);
  const lines = [measureLine(data), ...by(VERDICT_NAMES[VERDICT.REASON]).map((r) => reasonLine(data, r)), ...bundlesOf(by(VERDICT_NAMES[VERDICT.TIED])).map((b) => bundleLine(data, b))];
  const not = by(VERDICT_NAMES[VERDICT.NOT]);
  if (not.length) lines.push(`Not reasons, since changing each leaves its play as it is: ${list(not.map((r) => `${SAID[r.property]} (${r.value})`))}.`);
  if (chosen && data.play[chosen] < 0.5) lines.push(wouldPlay(data, chosen));
  return lines;
}

/** { data, words } for a property analysis. `chosen` is the label of the action asked about, or null. */
export function propertyWords(found, hand, chosen) {
  const { scene } = found;
  const data = {
    hand: COMBO_NAMES[hand], river: scene.session.cards.length === 5, play: playOf(scene.view, hand),
    measuredOn: found.measuredOn >= 0 ? scene.view.actions[found.measuredOn] : null, measures: found.meters,
    properties: found.readings.map((reading) => readingData(found, hand, reading)),
    variations: found.variations.map((v) => variationData(found, hand, v)),
    cards: Object.fromEntries([...found.cards.values()].map((blocks) => [cardName(blocks.card), cardData(scene, blocks)]))
  };
  return { data, words: wordsOf(data, chosen) };
}
