// Which properties of a hand are reasons for its play. Every hand one card-change away is read
// (see probes.js), and each is set beside the hand: the facts that differ, and how far its play
// is from the hand's. A fact is a reason where changing it changes the play, and not one where
// no change of it does. Facts that only change the play together with others are tied to them.
import { playDistance } from '../explain/compare.js';
import { FACTS } from '../features/facts.js';
import { cardA, cardB } from '../cards/combos.js';
import { sceneAt } from '../pipeline.js';
import { strengthsOf } from './apart.js';
import { cardBlocksOf } from './cardblocks.js';
import { answerView } from './groups.js';
import { metersOf } from './meters.js';
import { withProbes } from './probes.js';

/** A changed fact changes the play when the probe plays at least this far from the hand (0 to 1). */
const CHANGES = 0.25;

export const VERDICT = Object.freeze({ REASON: 0, NOT: 1, TIED: 2, FIXED: 3 });

const differing = (scene, x, y) => FACTS.filter((item) => item.column(scene)[x] !== item.column(scene)[y]).map((item) => item.key);

function variationOf(ctx, hand, probe) {
  return { hand: probe, differs: differing(ctx.scene, hand, probe), away: playDistance(ctx.scene.view, hand, probe), meters: metersOf(ctx, probe) };
}

/** Of some variations, those with the fewest facts changed. */
function tightest(variations) {
  const least = Math.min(...variations.map((v) => v.differs.length));
  return variations.filter((v) => v.differs.length === least);
}

/**
 * One fact's reading. Of the variations that change it, those that change the play are looked at
 * first: if the tightest of them changes this fact alone it is a reason; if other facts change
 * with it, it is tied to those. Where no variation that changes it changes the play,
 * it is not a reason. `spared` holds tighter variations that left the play as it was.
 */
function readingOf(variations, key) {
  const with_ = variations.filter((v) => v.differs.includes(key));
  if (!with_.length) return { key, verdict: VERDICT.FIXED, tiedTo: [], variations: [], spared: [] };
  const changing = with_.filter((v) => v.away >= CHANGES);
  if (!changing.length) return { key, verdict: VERDICT.NOT, tiedTo: [], variations: tightest(with_), spared: [] };
  const lead = tightest(changing).sort((a, b) => b.away - a.away)[0];
  const same = changing.filter((v) => v.differs.join() === lead.differs.join());
  const tiedTo = lead.differs.filter((k) => k !== key);
  const spared = with_.filter((v) => v.away < CHANGES && v.differs.length < lead.differs.length);
  return { key, verdict: tiedTo.length ? VERDICT.TIED : VERDICT.REASON, tiedTo, variations: same, spared };
}

/** The action whose answer the measures are taken against: the one asked about, else the hand's most played, where it has an answer. */
function answerFor(on, node, hand, k) {
  const { view } = sceneAt(on, node);
  const order = [k, ...Array.from({ length: view.n }, (_, i) => i).sort((a, b) => view.probs[hand * view.n + b] - view.probs[hand * view.n + a])];
  for (const action of order.filter((a) => a >= 0)) {
    const answer = answerView(on, node, action, 1 - view.player);
    if (answer) return { action, answer };
  }
  return { action: -1, answer: null };
}

/** What each card of the hand and of its probes blocks, by card. */
function cardsOf(ctx, hands) {
  const cards = [...new Set(hands.flatMap((h) => [cardA(h), cardB(h)]))];
  return new Map(cards.map((card) => [card, cardBlocksOf(ctx, card)]));
}

function readOn(on, node, plan, ids) {
  const scene = sceneAt(on, node);
  const { action, answer } = answerFor(on, node, plan.hand, plan.k);
  const ctx = { scene, rank: strengthsOf(on.cards), answer };
  const variations = ids.map((probe) => variationOf(ctx, plan.hand, probe));
  const readings = FACTS.map((item) => readingOf(variations, item.key));
  return { scene, measuredOn: action, meters: metersOf(ctx, plan.hand), variations, readings, cards: cardsOf(ctx, [plan.hand, ...ids]) };
}

/**
 * { scene, measuredOn, meters, variations, readings, cards } for a hand at a node: the scene the
 * probes were read in, the action the measures are taken against, the hand's measures, every
 * variation ({ hand, differs, away, meters }), for every fact a reading ({ key, verdict, tiedTo,
 * variations, spared }), and what each card of the hand and its probes blocks (see cardblocks.js).
 * `k` is the action asked about, or -1.
 */
export function propertiesOf(session, node, hand, k) {
  return withProbes(session, node, hand, (on, ids) => readOn(on, node, { hand, k }, ids));
}

/**
 * A function giving any hand's measures at a node (see meters.js), taken against the same action
 * as the measures `propertiesOf` gives for `hand`: for the hands of its row it is set beside.
 */
export function meterAt(session, node, hand, k) {
  const ctx = { scene: sceneAt(session, node), rank: strengthsOf(session.cards), answer: answerFor(session, node, hand, k).answer };
  return (h) => metersOf(ctx, h);
}
