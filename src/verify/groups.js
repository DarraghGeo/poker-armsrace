// What sets two hands apart, group by group. Every hand of the other range that treats the two
// differently (one of them blocks it, or it beats one and not the other) is put in a group by how
// it tells them apart and by what it is (its kind and its missed draw). Each group is then removed
// from the other range and the spot solved again: a group whose removal brings the two hands'
// plays together is one the difference rests on. Nothing says beforehand which groups matter.
import { COMBOS } from '../constants.js';
import { sharesCard } from '../cards/combos.js';
import { playDistance } from '../explain/compare.js';
import { sceneAt } from '../pipeline.js';
import { readNode } from '../solve/node.js';
import { rootRange, withVariant } from '../solve/variant.js';
import { childOf, isDecision, pastDeals } from '../solve/walk.js';
import { strengthsOf } from './apart.js';
import { playOf } from './chain.js';

/** A group is tested from this share of the other range; at most TESTED groups, heaviest first. */
const WORTH = 0.003;
const TESTED = 16;
/** A removal closes the gap when the two hands then play within this share of their distance apart. */
const CLOSES = 0.5;

/** Who blocks their hand o: 0 neither or both, 1 only x, 2 only y. */
const blockCode = (x, y, o) => (sharesCard(x, o) === sharesCard(y, o) ? 0 : sharesCard(x, o) ? 1 : 2);

/** Whom their hand o beats: 0 the same of the two, 1 x but not y, 2 y but not x. */
function beatCode(rank, x, y, o) {
  if (!rank || rank[o] < 0) return 0;
  const overX = rank[o] > rank[x];
  return overX === rank[o] > rank[y] ? 0 : overX ? 1 : 2;
}

/** Their hands that treat x and y differently, keyed by how and by what they are. */
function grouped(scene, rank, plan) {
  const reach = scene.view.reach[plan.other];
  const groups = new Map();
  for (let o = 0; o < COMBOS; o++) {
    const blocks = blockCode(plan.x, plan.y, o);
    const beats = beatCode(rank, plan.x, plan.y, o);
    if (!(reach[o] > 0) || blocks + beats === 0) continue;
    const key = [blocks, beats, scene.board.kind[o], scene.board.missed[o]].join();
    if (!groups.has(key)) groups.set(key, { blocks, beats, kind: scene.board.kind[o], highCard: scene.board.highCard[o], missed: scene.board.missed[o], bar: scene.board.bars[o], ids: [], weight: 0 });
    groups.get(key).ids.push(o);
    groups.get(key).weight += reach[o];
  }
  return [...groups.values()];
}

/** How the other player answers action k: the view of their decision after it, or null. */
function answerView(session, node, k, other) {
  const tree = session.tree;
  const child = pastDeals(tree, childOf(tree, node, k));
  if (!isDecision(tree, child)) return null;
  const view = readNode(session, child);
  return view.player === other ? view : null;
}

/** The two hands' distance once the listed groups are gone from the other range. */
function distanceWithout(session, plan, groups) {
  const gone = new Set(groups.flatMap((g) => g.ids));
  const weights = rootRange(session, plan.other).map((w, o) => (gone.has(o) ? 0 : w));
  return withVariant(session, [{ player: plan.other, weights }], (variant) => playDistance(sceneAt(variant, plan.node).view, plan.x, plan.y));
}

function tested(session, plan, group, answer) {
  const distance = distanceWithout(session, plan, [group]);
  return { ...group, share: group.weight / plan.mass, answer: answer && playOf(answer, group.ids), distance, closes: distance <= CLOSES * plan.distance };
}

/** Adds groups, most telling first, until the two hands play together; null if they never do. */
function grown(session, plan, ordered) {
  const set = [];
  for (const group of ordered) {
    set.push(group);
    if (distanceWithout(session, plan, set) <= CLOSES * plan.distance) return set;
  }
  return null;
}

/** Drops every group the set closes the gap without. */
function pruned(session, plan, set) {
  let kept = set;
  for (const group of set) {
    const fewer = kept.filter((g) => g !== group);
    if (fewer.length && distanceWithout(session, plan, fewer) <= CLOSES * plan.distance) kept = fewer;
  }
  return kept;
}

/** The smallest set of groups found whose removal brings the two hands together: one group, or several. */
function decidingSet(session, plan, groups) {
  const alone = groups.filter((g) => g.closes);
  if (alone.length) return [alone.sort((a, b) => a.distance - b.distance)[0]];
  const set = grown(session, plan, [...groups].sort((a, b) => a.distance - b.distance));
  return set ? pruned(session, plan, set) : [];
}

/**
 * { distance, answers, groups, deciding } for hands x and y and action k at a node: how far apart the two
 * play, the labels of the other player's answers to the action (null where there is none), and
 * every tested group with its share of the other range, its answer, and the distance without it;
 * `deciding` is the smallest set found whose removal brings the two together (empty if none).
 */
export function groupsApart(session, node, pair, k) {
  const scene = sceneAt(session, node);
  const other = 1 - scene.view.player;
  const mass = scene.view.reach[other].reduce((a, b) => a + b, 0);
  const plan = { node, x: pair.x, y: pair.y, other, mass, distance: playDistance(scene.view, pair.x, pair.y) };
  const rank = session.cards.length === 5 ? strengthsOf(session.cards) : null;
  const answer = answerView(session, node, k, other);
  const heavy = grouped(scene, rank, plan).filter((g) => g.weight >= WORTH * mass).sort((a, b) => b.weight - a.weight).slice(0, TESTED);
  const groups = heavy.map((g) => tested(session, plan, g, answer));
  return { distance: plan.distance, answers: answer?.actions ?? null, groups, deciding: plan.distance > 0 ? decidingSet(session, plan, groups) : [] };
}
