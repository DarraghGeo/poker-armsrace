// Plays as numbers: a group's play, and how far one hand's play is from a play.

/** A group's play: each action's share, weighted by the hands' weights. */
export function playOf(view, ids) {
  const reach = view.reach[view.player];
  const play = new Float64Array(view.n);
  let mass = 0;
  for (const h of ids) {
    mass += reach[h];
    for (let k = 0; k < view.n; k++) play[k] += reach[h] * view.probs[h * view.n + k];
  }
  return play.map((x) => (mass > 0 ? x / mass : 0));
}

/** How far a hand's play is from a play: half the summed difference of the action shares (0 to 1). */
export function awayFrom(view, hand, play) {
  let sum = 0;
  for (let k = 0; k < view.n; k++) sum += Math.abs(view.probs[hand * view.n + k] - play[k]);
  return sum / 2;
}
