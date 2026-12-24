// The swap test in words: what a hand's twins could be swapped for, and what those hands share.
import { COMBO_NAMES } from '../cards/combos.js';
import { FACTS, valueOf } from '../features/facts.js';
import { SWAP } from '../verify/swap.js';

const VERDICT_NAMES = Object.freeze({ [SWAP.FREE]: 'interchangeable', [SWAP.COSTLY]: 'replaceable at a cost', [SWAP.NEEDED]: 'needed', [SWAP.UNCLEAR]: 'unclear' });

/** The facts every taker shares with the hand, and those on which every taker differs from it. */
function factsAcross(scene, hand, takers) {
  const shared = {};
  const differing = [];
  for (const item of FACTS) {
    const column = item.column(scene);
    if (valueOf(scene, item, hand) === null || !takers.length) continue;
    if (takers.every((h) => column[h] === column[hand])) shared[item.key] = valueOf(scene, item, hand);
    else if (takers.every((h) => column[h] !== column[hand])) differing.push(item.key);
  }
  return { shared, differing };
}

const names = (ids) => ids.map((h) => COMBO_NAMES[h]);

/** One trial in words: who was held, the verdict, who took over, and what the takers share with the hand. */
function trialWords(scene, hand, trial) {
  if (!trial) return null;
  return {
    held: names(trial.held),
    verdict: VERDICT_NAMES[trial.verdict],
    takers: names(trial.takers),
    ...factsAcross(scene, hand, trial.takers),
    audit: { cost: trial.cost, noise: trial.noise, ownCost: trial.ownCost, givenUp: trial.givenUp, takenUp: trial.takenUp }
  };
}

/** The result of a swap test for a hand: the hand alone, then with all its twins. */
export function swapWords(swap, hand) {
  const { scene } = swap;
  return {
    hand: COMBO_NAMES[hand],
    action: scene.view.actions[swap.action],
    heldTo: scene.view.actions[swap.to],
    alone: trialWords(scene, hand, swap.alone),
    twins: trialWords(scene, hand, swap.twins)
  };
}
