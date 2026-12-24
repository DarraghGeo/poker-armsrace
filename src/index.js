// poker-armsrace: why a GTO solution plays a hand the way it does, in terms a player can see at the table.
import { comboOf } from './cards/combos.js';
import { resultOf, sceneAt } from './pipeline.js';
import { closeSession, openSession, settle } from './solve/session.js';
import { isDecision, nodeAt } from './solve/walk.js';
import { normalizeSpot } from './spot/normalize.js';

export { BAR, BAR_NAMES, PLACE, STANDING } from './constants.js';
export { COMBO_NAMES, comboOf } from './cards/combos.js';
export { ready } from './cards/rangeman.js';
export { STANDING_BANDS, bandOf, equityOf } from './features/equity.js';
export { barsOf } from './features/bars.js';
export { placesOf } from './features/place.js';
export { ruleOfTwoAndFour, tableOuts } from './features/draws.js';
export { DEFAULT_STAGES, STOP, runStages, sceneAt } from './pipeline.js';
export { canLock } from './solve/lock.js';

function explainIn(session, hand, line, stages) {
  const node = nodeAt(session.solution, line);
  if (!isDecision(session.tree, node)) throw new RangeError('the line does not end at a decision');
  const combo = typeof hand === 'number' ? hand : comboOf(hand);
  return resultOf(sceneAt(session, node, stages), combo);
}

/**
 * Solves a spot once (after `await ready()`) and answers for many hands and lines. spot: { board, pot, stack, oop, ip,
 * betting }; options: { stop, solve, stages }. Returns { explain(hand, line), session, close() }.
 */
export function createExplainer(spot, options = {}) {
  const session = settle(openSession(normalizeSpot(spot), options.solve), options.stop);
  return {
    session,
    explain: (hand, line = []) => explainIn(session, hand, line, options.stages),
    close: () => closeSession(session)
  };
}

/** One hand in one spot. For many hands, use createExplainer and keep the solve. */
export function explain(spot, hand, line = [], options = {}) {
  const explainer = createExplainer(spot, options);
  try {
    return explainer.explain(hand, line);
  } finally {
    explainer.close();
  }
}
