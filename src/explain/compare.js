// A hand beside the rest of its bar: the hands that play as it does and what they all share, and
// the hands most like it that play differently, with the facts on which they differ. A hand that
// differs on no fact yet plays differently is listed too: nothing visible separates the two.
import { COMBOS } from '../constants.js';
import { FACTS, differingFacts, valueOf } from '../features/facts.js';

/** Two hands play alike within this much of their play, and differently beyond DIFFERENT (0 to 1). */
const ALIKE = 0.2;
const DIFFERENT = 0.5;
/** How many contrasting hands are listed. */
const CONTRASTS_KEPT = 8;

/** How far apart two hands' plays are: half the summed difference of their action shares. */
export function playDistance(view, x, y) {
  let sum = 0;
  for (let k = 0; k < view.n; k++) sum += Math.abs(view.probs[x * view.n + k] - view.probs[y * view.n + k]);
  return sum / 2;
}

/** The other hands of the hand's bar that the acting range holds. */
function peersOf(scene, hand) {
  const { bars } = scene.board;
  const reach = scene.view.reach[scene.view.player];
  const peers = [];
  for (let h = 0; h < COMBOS; h++) if (h !== hand && reach[h] > 0 && bars[h] === bars[hand]) peers.push(h);
  return peers;
}

/** The facts on which every hand of `ids` matches `hand`. */
function sharedFacts(scene, hand, ids) {
  return FACTS.filter((item) => {
    const column = item.column(scene);
    return valueOf(scene, item, hand) !== null && ids.every((h) => column[h] === column[hand]);
  });
}

function contrastOf(scene, hand, other) {
  return { hand: other, differs: differingFacts(scene, hand, other), distance: playDistance(scene.view, hand, other) };
}

/** The differently playing peers that differ from the hand on the fewest facts. */
function closestContrasts(scene, hand, peers) {
  const reach = scene.view.reach[scene.view.player];
  return peers
    .filter((h) => playDistance(scene.view, hand, h) >= DIFFERENT)
    .map((h) => contrastOf(scene, hand, h))
    .sort((a, b) => a.differs.length - b.differs.length || reach[b.hand] - reach[a.hand])
    .slice(0, CONTRASTS_KEPT);
}

/** { peers, alike, shared, contrasts } for a hand: ids and FACTS entries, not words. */
export function compare(scene, hand) {
  const peers = peersOf(scene, hand);
  const alike = peers.filter((h) => playDistance(scene.view, hand, h) <= ALIKE);
  return { peers: peers.length, alike, shared: sharedFacts(scene, hand, alike), contrasts: closestContrasts(scene, hand, peers) };
}
