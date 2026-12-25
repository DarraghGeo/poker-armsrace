// What sets two hands apart, group by group. Every hand of the other range that treats the two
// differently (one of them blocks it, or it beats one and not the other) is put in a group by how
// it tells them apart and by what it is (its kind and its missed draw). Each group is then removed
// from the other range and the spot solved again: a group whose removal brings the two hands'
// plays together is one the difference rests on. Where no single group does, groups are added
// until the two play together and the set is pruned. A control removes as much of hands that treat
// the two alike. Nothing says beforehand which groups matter.
import { groupCode } from '../features/facts.js';
import { COMBOS } from '../constants.js';
import { sharesCard } from '../cards/combos.js';
import { playDistance } from '../explain/compare.js';
import { sceneAt } from '../pipeline.js';
import { readNode } from '../solve/node.js';
import { rootRange, withVariant } from '../solve/variant.js';
import { childOf, isDecision } from '../solve/walk.js';
import { argmaxRow } from '../util/arrays.js';
import { strengthsOf } from './apart.js';
import { playOf } from './play.js';

/** A group is tested from this share of the other range; at most TESTED groups, heaviest first. */
const WORTH = 0.003;
const TESTED = 16;
/** A removal closes the gap when the two hands then play within this share of their distance apart. */
const CLOSES = 0.5;

/** Who blocks their hand o: 0 neither or both, 1 only x, 2 only y. */
const blockCode = (x, y, o) => (sharesCard(x, o) === sharesCard(y, o) ? 0 : sharesCard(x, o) ? 1 : 2);

/** Whom their hand o beats (before the river: is ahead of now): 0 the same of the two, 1 x but not y, 2 y but not x. */
function beatCode(rank, x, y, o) {
  if (rank[o] < 0) return 0;
  const overX = rank[o] > rank[x];
  return overX === rank[o] > rank[y] ? 0 : overX ? 1 : 2;
}

function newGroup(scene, o, codes) {
  const { board } = scene;
  return { ...codes, kind: board.kind[o], highCard: board.highCard[o], missed: board.missed[o], bar: board.bars[o], ids: [], weight: 0 };
}

/** Their hands split by how they treat x and y and by what they are; `alike` holds those that treat the two the same. */
function grouped(scene, rank, plan) {
  const reach = scene.view.reach[plan.other];
  const groups = new Map();
  const alike = [];
  for (let o = 0; o < COMBOS; o++) {
    if (!(reach[o] > 0)) continue;
    const codes = { blocks: blockCode(plan.x, plan.y, o), beats: beatCode(rank, plan.x, plan.y, o) };
    if (codes.blocks + codes.beats === 0) { alike.push(o); continue; }
    const key = [codes.blocks, codes.beats, groupCode(scene.board, o)].join();
    if (!groups.has(key)) groups.set(key, newGroup(scene, o, codes));
    groups.get(key).ids.push(o);
    groups.get(key).weight += reach[o];
  }
  return { groups: [...groups.values()], alike };
}

/** How the other player answers action k: the view of their decision after it, or null. */
export function answerView(session, node, k, other) {
  const child = childOf(session.tree, node, k);
  if (!isDecision(session.tree, child)) return null;
  const view = readNode(session, child);
  return view.player === other ? view : null;
}

/** The two hands' distance once the listed hands are gone from the other range; unchanged where that would leave it empty. */
function distanceWithout(session, plan, ids) {
  const gone = new Set(ids);
  const weights = rootRange(session, plan.other).map((w, o) => (gone.has(o) ? 0 : w));
  if (!weights.some((w) => w > 0)) return plan.distance;
  return withVariant(session, [{ player: plan.other, weights }], (variant) => playDistance(sceneAt(variant, plan.node).view, plan.x, plan.y));
}

const idsOf = (groups) => groups.flatMap((g) => g.ids);
const closes = (plan, distance) => distance <= CLOSES * plan.distance;

/** The share of a group (by weight) that beats hand h (before the river: is ahead of it now). */
function beatsShare(plan, group, h) {
  let sum = 0;
  for (const o of group.ids) if (plan.rank[o] > plan.rank[h]) sum += plan.reach[o];
  return sum / group.weight;
}

function tested(session, plan, group) {
  const distance = distanceWithout(session, plan, group.ids);
  const answer = { chosen: plan.answers.chosen && playOf(plan.answers.chosen, group.ids), own: plan.answers.own && playOf(plan.answers.own, group.ids) };
  return { ...group, share: group.weight / plan.mass, answer, beatsHand: beatsShare(plan, group, plan.x), beatsOther: beatsShare(plan, group, plan.y), distance, closes: closes(plan, distance) };
}

/** Adds groups, most telling first, until the two hands play together; null if they never do. */
function grown(session, plan, ordered) {
  const set = [];
  for (const group of ordered) {
    set.push(group);
    if (closes(plan, distanceWithout(session, plan, idsOf(set)))) return set;
  }
  return null;
}

/** Drops every group the set closes the gap without. */
function pruned(session, plan, set) {
  let kept = set;
  for (const group of set) {
    const fewer = kept.filter((g) => g !== group);
    if (fewer.length && closes(plan, distanceWithout(session, plan, idsOf(fewer)))) kept = fewer;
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

/** Whether removing as much of the hands that treat the two alike also brings them together. */
function controlCloses(session, plan, alike, set) {
  const goal = set.reduce((sum, g) => sum + g.weight, 0);
  const picked = [];
  let weight = 0;
  for (let i = 0; i < alike.length && weight < goal; i += 3) {
    picked.push(alike[i]);
    weight += plan.reach[alike[i]];
  }
  return picked.length > 0 && closes(plan, distanceWithout(session, plan, picked));
}

function planOf(session, node, pair, k) {
  const scene = sceneAt(session, node);
  const { view } = scene;
  const other = 1 - view.player;
  const own = argmaxRow(view.probs, pair.x, view.n);
  const answers = { chosen: answerView(session, node, k, other), own: own === k ? null : answerView(session, node, own, other) };
  const reach = view.reach[other];
  const rank = strengthsOf(session.cards);
  return { scene, node, x: pair.x, y: pair.y, other, own, answers, reach, rank, mass: reach.reduce((a, b) => a + b, 0), distance: playDistance(view, pair.x, pair.y) };
}

/**
 * { distance, own, answers, groups, deciding, control } for hands x and y and action k at a node:
 * how far apart the two play; x's own main action; the other player's answer labels to k and to
 * x's own action (null where there is no answer); every tested group with its share, answers,
 * the share of it that beats each hand, and the distance without it; `deciding`, the smallest set
 * found whose removal brings the two together (empty if none); and whether the control did too.
 */
export function groupsApart(session, node, pair, k) {
  const plan = planOf(session, node, pair, k);
  const split = grouped(plan.scene, plan.rank, plan);
  const heavy = split.groups.filter((g) => g.weight >= WORTH * plan.mass).sort((a, b) => b.weight - a.weight).slice(0, TESTED);
  const groups = heavy.map((g) => tested(session, plan, g));
  const deciding = plan.distance > 0 ? decidingSet(session, plan, groups) : [];
  const control = deciding.length > 0 && controlCloses(session, plan, split.alike, deciding);
  const answers = { chosen: plan.answers.chosen?.actions ?? null, own: plan.answers.own?.actions ?? null };
  return { distance: plan.distance, own: plan.own, answers, groups, deciding, control };
}
