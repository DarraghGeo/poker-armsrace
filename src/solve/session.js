// One solve of one spot, kept open so many hands and nodes can be read from it, and so it can be
// re-solved warm after a change. The only module that creates solver runs.
import { createRun, defineSpot } from 'poker-flopsolve';
import { solverConfig } from '../spot/normalize.js';

/** How a solve is stopped: iterations per reading, the most iterations, and the exploitability (% of pot) to reach. */
export const DEFAULT_STOP = Object.freeze({ chunk: 50, cap: 2000, targetPercent: 0.05 });

/** Opens a run for a normalised spot. `solveOptions` go to poker-flopsolve's createRun. */
export function openSession(spot, solveOptions = {}) {
  const defined = defineSpot(solverConfig(spot));
  const run = createRun(defined, solveOptions);
  return sessionOf(run, true, solveOptions);
}

/**
 * `options` are the createRun options the run was made with. With the run's iteration count they are
 * the session's recipe: how this solution was reached, and so how every re-solve in the lab is made.
 */
/** Where a session reads: the stored board's index, its round, the cards dealt since the spot's board, and the real-to-stored combo map. */
const ROOT_BOARD = Object.freeze({ boardIndex: 0, round: 0, dealt: Object.freeze([]), comboMap: null });

function sessionOf(run, owned, options = {}) {
  const defined = run.spot;
  return { run, defined, owned, tree: defined.tree, cards: Uint8Array.from(defined.board), solution: null, iterations: 0, exploitability: NaN, scenes: new Map(), lab: null, baselines: new Map(), sizes: new Map(), boards: new Map(), unsettled: false, options, ...ROOT_BOARD };
}

/**
 * A session over a poker-flopsolve run the caller already solved, with the createRun options it was
 * made with. The caller keeps ownership of the run. `standIns` is `compressRanges(..., { standIns: true }).standIns`
 * where the run was solved on compressed ranges: a hand left out is then read through its stand-in.
 */
export function adoptRun(run, options, standIns = null) {
  const session = sessionOf(run, false, options);
  session.standIns = standIns;
  session.iterations = run.totalIterations;
  session.exploitability = run.exploitabilityPercent();
  session.solution = run.snapshot();
  return session;
}

/** Steps the run until it meets `stop`, then takes a snapshot to read from. Returns the session. */
export function settle(session, stop = DEFAULT_STOP) {
  const { chunk, cap, targetPercent } = { ...DEFAULT_STOP, ...stop };
  for (let done = 0; done < cap; done += chunk) {
    session.run.step(chunk);
    session.iterations += chunk;
    session.exploitability = session.run.exploitabilityPercent();
    if (session.exploitability <= targetPercent) break;
  }
  session.solution = session.run.snapshot();
  session.scenes.clear();
  return session;
}

/** Solves a lab run on from where it stands by the recipe's iteration count, and reads it. */
export function resolve(lab) {
  lab.run.step(lab.iterations);
  lab.exploitability = lab.run.exploitabilityPercent();
  lab.solution = lab.run.snapshot();
  lab.scenes.clear();
  return lab;
}

/**
 * The session's lab: a second run of the same spot, made and solved by the session's own recipe
 * (the same options, the same number of iterations) with room for locks. Hypotheses are tested
 * there, so the run being read is never disturbed, and at the precision of the solve being
 * explained, not a finer one. Solved on first use. `iterations` overrides the recipe's count.
 */
export function labOf(session, iterations = session.iterations) {
  if (session.lab) return session.lab;
  const lab = sessionOf(createRun(session.defined, { ...session.options, locks: [] }), true, session.options);
  Object.assign(lab, { cards: session.cards, boardIndex: session.boardIndex, round: session.round, dealt: session.dealt, comboMap: session.comboMap });
  lab.iterations = iterations;
  session.lab = resolve(lab);
  return session.lab;
}

/** Ends the session, freeing the run if the session opened it. The session must not be used after. */
export function closeSession(session) {
  for (const board of session.boards.values()) if (board.lab) closeSession(board.lab);
  if (session.lab) closeSession(session.lab);
  if (session.owned) session.run.close();
  session.solution = null;
}

/** Whether a combo map moves any hand. */
const moves = (map) => map.some((stored, h) => stored !== h);

/**
 * The session as read on a later board: the same run and solution with the cards dealt since the
 * spot's board added, its own scenes and its own lab. With no cards dealt, the session itself.
 */
export function onBoard(session, dealt) {
  if (dealt.length === 0) return session;
  const key = dealt.join();
  if (session.boards.has(key)) return session.boards.get(key);
  const cards = Uint8Array.from([...session.defined.board, ...dealt]);
  const resolved = session.defined.resolveBoard(Array.from(cards));
  const view = { ...session, owned: false, cards, dealt, boardIndex: resolved.board, round: resolved.round, comboMap: moves(resolved.combos) ? resolved.combos : null, scenes: new Map(), sizes: new Map(), baselines: new Map(), boards: new Map(), lab: null };
  session.boards.set(key, view);
  return view;
}
