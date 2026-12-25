// poker-armsrace: why a GTO solution plays a hand the way it does, in terms a player can see at the table.
import { STAND_INS } from 'poker-flopsolve';
import { COMBO_NAMES, comboOf } from './cards/combos.js';
import { resultOf } from './explain/result.js';
import { swapWords } from './explain/swap.js';
import { sizesWords } from './explain/sizes.js';
import { sceneAt } from './pipeline.js';
import { adoptRun, closeSession, onBoard, openSession, settle } from './solve/session.js';
import { isDecision, placeOf } from './solve/walk.js';
import { normalizeSpot } from './spot/normalize.js';
import { conclusionWords } from './explain/conclude.js';
import { propertyWords } from './explain/properties.js';
import { whyOf } from './explain/why.js';
import { meterAt, propertiesOf } from './verify/properties.js';
import { concludeOf, contrastAction } from './verify/conclude.js';
import { outcomeOf } from './verify/outcome.js';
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

/** { on, node }: the session as read on the line's board, and the decision the line ends at. */
function decisionAt(session, line) {
  const place = placeOf(session.solution, line);
  if (!isDecision(session.tree, place.node)) throw new RangeError('the line does not end at a decision');
  return { on: onBoard(session, place.dealt), node: place.node };
}

/** The hand's play, facts, levels and comparisons as the solve gives them: a reading, with no re-solve. */
function factsIn(session, hand, line, stages) {
  const { on, node } = decisionAt(session, line);
  return resultOf(sceneAt(on, node, stages), comboId(hand));
}

/** The action a conclusion is about: the one named, or the one of its row the hand does not take. */
function actionIn(scene, combo, chosen) {
  if (chosen === undefined) return contrastAction(scene, combo);
  const k = scene.view.actions.indexOf(chosen);
  if (k < 0) throw new RangeError(`no action "${chosen}" at this node`);
  return k;
}

/**
 * The hand the solve holds for `combo` at a scene: the hand itself, or, where the run was solved on
 * compressed ranges, the nearest of its stand-ins that reaches the node. -1 where there is none.
 */
function heldAs(session, scene, combo) {
  const { view } = scene;
  const reach = view.reach[view.player];
  if (reach[combo] > 0) return combo;
  const list = session.standIns?.[view.player]?.subarray(combo * STAND_INS, (combo + 1) * STAND_INS) ?? [];
  return list.find((c) => c >= 0 && reach[c] > 0) ?? -1;
}

/**
 * The one answer: the range's play, the row's play, the hand's play, and what sets the hand apart
 * from the hands that take `chosen` (left out: the action its row uses most that it does not take),
 * concluded by re-solves of this spot. Returns { hand, readAs, situation, play, labels, range, row,
 * conclusion, words, detail }.
 */
function whyIn(session, hand, line, chosen) {
  const { on, node } = decisionAt(session, line);
  const scene = sceneAt(on, node);
  const combo = heldAs(session, scene, comboId(hand));
  if (combo < 0) throw new RangeError(`${COMBO_NAMES[comboId(hand)]} is not in the acting player's range at this decision`);
  const k = actionIn(scene, combo, chosen);
  const properties = propertyWords(propertiesOf(on, node, combo, k), combo, chosen ?? null);
  const conclusion = k < 0 ? null : conclusionWords(concludeOf(on, node, combo, { k, named: chosen !== undefined }), combo);
  const outcomes = { taken: chosen === undefined ? null : outcomeOf(on, node, combo, k), main: outcomeOf(on, node, combo, mostPlayed(scene.view, combo)) };
  const why = whyOf(scene, combo, { properties, conclusion, outcomes, measure: meterAt(on, node, combo, k) });
  return readThrough(why, comboId(hand), combo);
}

/** The action a hand plays most at a node. */
function mostPlayed(view, hand) {
  let best = 0;
  for (let k = 1; k < view.n; k++) if (view.probs[hand * view.n + k] > view.probs[hand * view.n + best]) best = k;
  return best;
}

/** Marks an answer told through a stand-in: the hand asked about, the hand it is read as, and a line saying so. */
function readThrough(why, asked, combo) {
  if (asked === combo) return { ...why, readAs: null };
  const note = `${COMBO_NAMES[asked]} is not solved on its own here: this solve holds ${COMBO_NAMES[combo]} in its place, the hand it plays most like.`;
  return { ...why, hand: COMBO_NAMES[asked], readAs: COMBO_NAMES[combo], prose: `${note} ${why.prose}`, words: [note, ...why.words], detail: [note, ...why.detail] };
}

/** The swap test for a hand: re-solves in the session's lab run, so it costs solves, not lookups. */
function swapIn(session, hand, line, iterations) {
  const { on, node } = decisionAt(session, line);
  return swapWords(swapOf(on, node, comboId(hand), iterations), comboId(hand));
}

function sizesIn(session, line) {
  const { on, node } = decisionAt(session, line);
  return sizesWords(sizeDrivers(on, node));
}

/** The session for a source: an existing run is adopted as it is; a spot is solved. */
function sessionFor(source, options) {
  if (source.run) return adoptRun(source.run, source.options, source.standIns);
  return settle(openSession(normalizeSpot(source), options.solve), options.stop);
}

/**
 * Answers for many hands and lines of one spot (after `await ready()`). source: { run, options, standIns }, a
 * poker-flopsolve run the caller has solved, the createRun options it was made with and, for a run on
 * compressed ranges, their stand-ins; or a spot
 * { board, pot, stack, oop, ip, betting } to solve here. options: { stop, labIterations, solve, stages }.
 * A line lists the actions from the root, with each card dealt on the way ('Td').
 * Returns { why(hand, line, chosen), sizes(line), facts(hand, line), swap(hand, line), session, close() }.
 */
export function createExplainer(source, options = {}) {
  const session = sessionFor(source, options);
  return {
    session,
    why: (hand, line = [], chosen) => whyIn(session, hand, line, chosen),
    sizes: (line = []) => sizesIn(session, line),
    facts: (hand, line = []) => factsIn(session, hand, line, options.stages),
    swap: (hand, line = []) => swapIn(session, hand, line, options.labIterations),
    close: () => closeSession(session)
  };
}

/** One hand in one spot. For many hands, use createExplainer and keep the session. */
export function why(source, hand, line = [], chosen = undefined) {
  const explainer = createExplainer(source);
  try {
    return explainer.why(hand, line, chosen);
  } finally {
    explainer.close();
  }
}
