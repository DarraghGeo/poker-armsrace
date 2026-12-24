// poker-armsrace: why a GTO solution plays a hand the way it does, in terms a player can see at the table.
import { COMBO_NAMES, comboOf } from './cards/combos.js';
import { resultOf } from './explain/result.js';
import { swapWords } from './explain/swap.js';
import { sizesWords } from './explain/sizes.js';
import { marked, versusOf } from './explain/versus.js';
import { sceneAt } from './pipeline.js';
import { adoptRun, closeSession, openSession, settle } from './solve/session.js';
import { isDecision, nodeAt } from './solve/walk.js';
import { normalizeSpot } from './spot/normalize.js';
import { conclusionWords } from './explain/conclude.js';
import { whyOf } from './explain/why.js';
import { apartOf } from './verify/apart.js';
import { concludeOf, contrastAction } from './verify/conclude.js';
import { sizeDrivers } from './verify/sizes.js';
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
 * The chosen action beside the solve. With `test`, the hand is compared with the heaviest hand of
 * its row that takes the action: each way the two can differ is taken out and the spot solved
 * again, and every separating fact is marked by whether its way closes the gap.
 */
function versusIn(session, node, combo, options) {
  const versus = versusOf(sceneAt(session, node, options.stages), combo, options.chosen);
  if (!options.test || versus.nearest === null) return versus;
  const apart = apartOf(session, node, combo, versus.nearest);
  return { ...versus, comparedWith: COMBO_NAMES[versus.nearest], separates: marked(versus.separates, apart), audit: apart };
}

/**
 * A hand's result. With `options.chosen` (an action's label), `versus` sets that action beside the
 * solve, and with `options.test` its separating facts are tested by re-solving; with
 * `options.swap`, the swap test's findings are joined as `swap`.
 */
function explainIn(session, hand, line, options) {
  const node = decisionAt(session, line);
  const result = resultOf(sceneAt(session, node, options.stages), comboId(hand));
  if (!result.inRange) return result;
  if (options.chosen) result.versus = versusIn(session, node, comboId(hand), options);
  if (options.swap) result.swap = swapIn(session, hand, line, options.labIterations);
  return result;
}

/**
 * Why a hand does not take an action, concluded by analysis and re-solves of this spot. `chosen` is
 * an action's label; left out, it is the action the hand's row uses most that the hand does not
 * take. Returns { data, words }, or null where the hand takes every action its row uses.
 */
function concludeIn(session, hand, line, chosen) {
  const node = decisionAt(session, line);
  const scene = sceneAt(session, node);
  const k = chosen === undefined ? contrastAction(scene, comboId(hand)) : scene.view.actions.indexOf(chosen);
  if (chosen !== undefined && k < 0) throw new RangeError(`no action "${chosen}" at this node`);
  if (k < 0 || !(scene.view.reach[scene.view.player][comboId(hand)] > 0)) return null;
  return conclusionWords(concludeOf(session, node, comboId(hand), k), comboId(hand));
}

/**
 * The one answer: the range's play, the row's play, the hand's play, and what sets the hand apart
 * from the hands that take `chosen` (or, left out, the action of its row it does not take).
 * Returns { hand, situation, play, range, row, conclusion, words }.
 */
function whyIn(session, hand, line, chosen) {
  const scene = sceneAt(session, decisionAt(session, line));
  if (!(scene.view.reach[scene.view.player][comboId(hand)] > 0)) throw new RangeError('the hand is not in the acting range here');
  return whyOf(scene, comboId(hand), concludeIn(session, hand, line, chosen));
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
 * solve here. options: { stop, labIterations, solve, stages }. Returns { explain(hand, line, { chosen, test, swap }), why(hand, line, chosen), conclude(hand, line, chosen), sizes(line), swap(hand, line), session, close() }.
 */
export function createExplainer(source, options = {}) {
  const session = sessionFor(source, options);
  return {
    session,
    explain: (hand, line = [], more = {}) => explainIn(session, hand, line, { ...options, ...more }),
    swap: (hand, line = []) => swapIn(session, hand, line, options.labIterations),
    why: (hand, line = [], chosen) => whyIn(session, hand, line, chosen),
    conclude: (hand, line = [], chosen) => concludeIn(session, hand, line, chosen),
    sizes: (line = []) => sizesWords(sizeDrivers(session, decisionAt(session, line))),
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
