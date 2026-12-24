// poker-armsrace: why a GTO solution plays a hand the way it does, in terms a player can see at the table.
import { comboOf } from './cards/combos.js';
import { resultOf } from './explain/result.js';
import { sceneAt } from './pipeline.js';
import { adoptRun, closeSession, openSession, settle } from './solve/session.js';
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
export { FACTS } from './features/facts.js';

function explainIn(session, hand, line, stages) {
  const node = nodeAt(session.solution, line);
  if (!isDecision(session.tree, node)) throw new RangeError('the line does not end at a decision');
  const combo = typeof hand === 'number' ? hand : comboOf(hand);
  return resultOf(sceneAt(session, node, stages), combo);
}

/** The session for a source: an existing run is adopted as it is; a spot is solved. */
function sessionFor(source, options) {
  if (source.run) return adoptRun(source.run);
  return settle(openSession(normalizeSpot(source), options.solve), options.stop);
}

/**
 * Answers for many hands and lines of one spot (after `await ready()`). source: { run }, a
 * poker-flopsolve run the caller has solved, or a spot { board, pot, stack, oop, ip, betting } to
 * solve here. options: { stop, solve, stages }. Returns { explain(hand, line), session, close() }.
 */
export function createExplainer(source, options = {}) {
  const session = sessionFor(source, options);
  return {
    session,
    explain: (hand, line = []) => explainIn(session, hand, line, options.stages),
    close: () => closeSession(session)
  };
}

/** One hand in one spot. For many hands, use createExplainer and keep the session. */
export function explain(source, hand, line = [], options = {}) {
  const explainer = createExplainer(source, options);
  try {
    return explainer.explain(hand, line);
  } finally {
    explainer.close();
  }
}
