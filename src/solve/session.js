// One solve of one spot, kept open so many hands and nodes can be read from it, and so it can be
// re-solved warm after a change. The only module that creates solver runs.
import { createRun, defineSpot } from 'poker-flopsolve';
import { solverConfig } from '../spot/normalize.js';

/** How a solve is stopped: iterations per reading, the most and the least iterations, and the exploitability (% of pot) to reach. */
export const DEFAULT_STOP = Object.freeze({ chunk: 50, cap: 2000, targetPercent: 0.05, least: 0 });
/**
 * How the lab's solves are stopped. Tighter than a solve that is only read, and never fewer than
 * `least` iterations: a hand's own value settles far later than the range's exploitability does.
 */
export const LAB_STOP = Object.freeze({ chunk: 100, cap: 4000, targetPercent: 0.002, least: 2000 });

/** Opens a run for a normalised spot. `solveOptions` go to poker-flopsolve's createRun. */
export function openSession(spot, solveOptions = {}) {
  const defined = defineSpot(solverConfig(spot));
  const run = createRun(defined, solveOptions);
  return sessionOf(run, true);
}

function sessionOf(run, owned) {
  const defined = run.spot;
  return { run, defined, owned, tree: defined.tree, cards: Uint8Array.from(defined.board), solution: null, iterations: 0, exploitability: NaN, scenes: new Map(), lab: null, baselines: new Map(), unsettled: false };
}

/** A session over a poker-flopsolve run the caller already solved. The caller keeps ownership of the run. */
export function adoptRun(run) {
  const session = sessionOf(run, false);
  session.iterations = run.totalIterations;
  session.exploitability = run.exploitabilityPercent();
  session.solution = run.snapshot();
  return session;
}

/** Steps the run until it meets `stop`, then takes a snapshot to read from. Returns the session. */
export function settle(session, stop = DEFAULT_STOP) {
  const { chunk, cap, targetPercent, least } = { ...DEFAULT_STOP, ...stop };
  for (let done = 0; done < cap; done += chunk) {
    session.run.step(chunk);
    session.iterations += chunk;
    session.exploitability = session.run.exploitabilityPercent();
    if (session.exploitability <= targetPercent && done + chunk >= least) break;
  }
  session.solution = session.run.snapshot();
  session.scenes.clear();
  return session;
}

/**
 * The session's lab: a second run of the same spot, with room for locks, where hypotheses are
 * tested so that the run being read is never disturbed. Solved on first use.
 */
export function labOf(session, stop) {
  if (session.lab) return session.lab;
  const lab = sessionOf(createRun(session.defined, { locks: [] }), true);
  session.lab = settle(lab, stop);
  return session.lab;
}

/** Ends the session, freeing the run if the session opened it. The session must not be used after. */
export function closeSession(session) {
  if (session.lab) closeSession(session.lab);
  if (session.owned) session.run.close();
  session.solution = null;
}
