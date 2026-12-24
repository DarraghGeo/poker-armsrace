// One hand's part of a scene as plain data, in words. `facts` and `compare` are what a reader may be
// shown; `audit` is solver evidence and is never shown as explanation.
import { BAR_NAMES } from '../constants.js';
import { COMBO_NAMES } from '../cards/combos.js';
import { tableOuts } from '../features/draws.js';
import { DECIDES, awayFrom, chainOf, playOf as groupPlay } from '../verify/chain.js';
import { twinsOf } from '../verify/swap.js';
import { compare } from './compare.js';
import { levelsOf } from './levels.js';
import { factsOf, valueOf } from '../features/facts.js';

function playOf(view, hand) {
  const play = {};
  for (let k = 0; k < view.n; k++) play[view.actions[k]] = view.probs[hand * view.n + k];
  return play;
}

function auditOf(scene, hand) {
  const { view } = scene;
  const base = hand * view.n;
  return { gaps: Array.from(scene.gaps.subarray(base, base + view.n)), floor: scene.floor, standing: scene.standing[hand] };
}

/** A differing fact in words: what this hand has and what the other has. */
const differenceOf = (scene, hand, other) => (item) => ({ fact: item.key, here: valueOf(scene, item, hand), there: valueOf(scene, item, other) });

function contrastWords(scene, hand, contrast) {
  const differs = contrast.differs.map(differenceOf(scene, hand, contrast.hand));
  return { hand: COMBO_NAMES[contrast.hand], play: playOf(scene.view, contrast.hand), differs };
}

function compareWords(scene, hand) {
  const found = compare(scene, hand);
  const shared = Object.fromEntries(found.shared.map((item) => [item.key, valueOf(scene, item, hand)]));
  return {
    handsInBar: found.peers + 1,
    alike: found.alike.map((h) => COMBO_NAMES[h]),
    shared,
    contrasts: found.contrasts.map((c) => contrastWords(scene, hand, c))
  };
}

/**
 * One step of the chain in words: the fact, the hand's value, and how firmly the fact sorts the
 * hands. `role` is 'because' where hands with this value take the hand's main action more than the
 * rest do, and 'despite' where they take it less and the hand takes it anyway.
 */
function reasonOf(scene, hand, step) {
  return {
    fact: step.item.key,
    value: valueOf(scene, step.item, hand),
    strength: step.share >= DECIDES ? 'decides' : 'leans',
    role: step.lift >= 0 ? 'because' : 'despite'
  };
}

/** A play (one share per action) with the actions' names. */
const namedPlay = (view, play) => Object.fromEntries(view.actions.map((label, k) => [label, play[k]]));

/**
 * The rule the chain makes, checked against the solve: the hands it ends on, how they play as a
 * group, and how far this hand's own play is from that (`away`, 0 to 1). `twinsAway` is the same
 * distance from the hands that match it on every fact: no rule made of these facts can come closer.
 */
function ruleOf(scene, hand, chain) {
  const { view } = scene;
  return {
    hands: chain.group.map((h) => COMBO_NAMES[h]),
    play: namedPlay(view, chain.play),
    away: chain.away,
    twinsAway: awayFrom(view, hand, groupPlay(view, twinsOf(scene, hand))),
    onTheCut: Math.abs(chain.edge) <= scene.floor
  };
}

/** The chain in words: the reasons and the rule they make. */
function chainWords(scene, hand) {
  const chain = chainOf(scene, hand);
  return { reasons: chain.steps.map((step) => reasonOf(scene, hand, step)), rule: ruleOf(scene, hand, chain) };
}

/** A range's shape in words: each bar's share by name, and the share holding a missed draw. */
function shapeWords(shape) {
  const bars = Object.fromEntries(BAR_NAMES.map((name, i) => [name, shape.bars[i]]));
  return { bars, missedDraws: shape.missedDraws };
}

const rangesWords = (ranges) => ({ acting: shapeWords(ranges.acting), other: shapeWords(ranges.other) });

/** The result for one hand at a scene's node. */
export function resultOf(scene, hand) {
  const { view } = scene;
  if (!(view.reach[view.player][hand] > 0)) return { hand: COMBO_NAMES[hand], inRange: false };
  const facts = { ...factsOf(scene, hand), outs: tableOuts(scene.board.flags, hand) };
  const words = { play: playOf(view, hand), levels: levelsOf(scene, hand), facts, ranges: rangesWords(scene.ranges), compare: compareWords(scene, hand) };
  return { hand: COMBO_NAMES[hand], inRange: true, ...words, ...chainWords(scene, hand), audit: auditOf(scene, hand) };
}
