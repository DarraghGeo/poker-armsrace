// A group of their hands seen from the acting row: how the row's hands that take an action stand
// against the group (how much of it each blocks, how much of it beats each), beside the row's
// hands that do not. This is the pattern across the range that a pair of hands only samples.
import { sharesCard } from '../cards/combos.js';

/** A row hand takes the action from this share of its play, and leaves it below LEAVES. */
const TAKES = 0.5;
const LEAVES = 0.1;

/** { blocked, losesTo } for one hand: the shares of the group (by weight) it blocks and loses to. */
function standing(ctx, group, h) {
  let blocked = 0;
  let loses = 0;
  for (const o of group.ids) {
    if (sharesCard(h, o)) blocked += ctx.their[o];
    else if (ctx.rank && ctx.rank[o] > ctx.rank[h]) loses += ctx.their[o];
  }
  return { blocked: blocked / group.weight, losesTo: ctx.rank ? loses / Math.max(group.weight - blocked, 1e-12) : null };
}

/** The weighted mean standing of some row hands against a group; null where there are none. */
function meanStanding(ctx, group, ids) {
  let mass = 0;
  let blocked = 0;
  let loses = 0;
  for (const h of ids) {
    const s = standing(ctx, group, h);
    mass += ctx.mine[h];
    blocked += ctx.mine[h] * s.blocked;
    loses += ctx.mine[h] * (s.losesTo ?? 0);
  }
  return mass > 0 ? { hands: ids.length, blocked: blocked / mass, losesTo: ctx.rank ? loses / mass : null } : null;
}

/**
 * { takers, others } for a group: the mean standing against it of the row's hands that take
 * action k and of those that leave it. `ctx` is { view, row, rank, k }.
 */
export function rowSide(ctx, group) {
  const { view, k } = ctx;
  const full = { ...ctx, mine: view.reach[view.player], their: view.reach[1 - view.player] };
  const share = (h) => view.probs[h * view.n + k];
  return { takers: meanStanding(full, group, ctx.row.filter((h) => share(h) >= TAKES)), others: meanStanding(full, group, ctx.row.filter((h) => share(h) < LEAVES)) };
}
