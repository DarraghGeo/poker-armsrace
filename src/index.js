// poker-armsrace: why a GTO solution plays a hand the way it does, in terms a player can see at the table.
import { comboOf } from './cards/combos.js';
import { resultOf } from './explain/result.js';
import { swapWords } from './explain/swap.js';
import { versusOf } from './explain/versus.js';
import { sceneAt } from './pipeline.js';
import { adoptRun, closeSession, openSession, settle } from './solve/session.js';
import { isDecision, nodeAt } from './solve/walk.js';
import { normalizeSpot } from './spot/normalize.js';
import { swapOf } from './verify/swap.js';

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

const comboId = (hand) => (typeof hand === 'number' ? hand : comboOf(hand));

function decisionAt(session, line) {
  const node = nodeAt(session.solution, line);
  if (!isDecision(session.tree, node)) throw new RangeError('the line does not end at a decision');
  return node;
}

/**
 * A hand's result. With `options.chosen` (an action's label), `versus` sets that action beside the
 * solve; with `options.swap`, the swap test's findings are joined as `swap`.
 */
function explainIn(session, hand, line, options) {
  const scene = sceneAt(session, decisionAt(session, line), options.stages);
  const result = resultOf(scene, comboId(hand));
  if (!result.inRange) return result;
  if (options.chosen) result.versus = versusOf(scene, comboId(hand), options.chosen);
  if (options.swap) result.swap = swapIn(session, hand, line, options.labIterations);
  return result;
}

/** The swap test for a hand: re-solves in the session's lab run, so it costs solves, not lookups. */
function swapIn(session, hand, line, iterations) {
  return swapWords(swapOf(session, decisionAt(session, line), comboId(hand), iterations), comboId(hand));
}

/** The session for a source: an existing run is adopted as it is; a spot is solved. */
function sessionFor(source, options) {
  if (source.run) return adoptRun(source.run, source.options);
  return settle(openSession(normalizeSpot(source), options.solve), options.stop);
}

/**
 * Answers for many hands and lines of one spot (after `await ready()`). source: { run, options }, a
 * poker-flopsolve run the caller has solved and the createRun options it was made with, or a spot { board, pot, stack, oop, ip, betting } to
 * solve here. options: { stop, labIterations, solve, stages }. Returns { explain(hand, line, { chosen, swap }), swap(hand, line), session, close() }.
 */
export function createExplainer(source, options = {}) {
  const session = sessionFor(source, options);
  return {
    session,
    explain: (hand, line = [], more = {}) => explainIn(session, hand, line, { ...options, ...more }),
    swap: (hand, line = []) => swapIn(session, hand, line, options.labIterations),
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
