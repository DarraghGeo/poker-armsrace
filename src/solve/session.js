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
  return { spot, defined, run, tree: defined.tree, solution: null, iterations: 0, exploitability: NaN, scenes: new Map() };
}

/** Steps the run until it meets `stop`, then takes a snapshot to read from. Returns the session. */
export function settle(session, stop = DEFAULT_STOP) {
  const { chunk, cap, targetPercent } = { ...DEFAULT_STOP, ...stop };
  while (session.iterations < cap) {
    session.run.step(chunk);
    session.iterations += chunk;
    session.exploitability = session.run.exploitabilityPercent();
    if (session.exploitability <= targetPercent) break;
  }
  session.solution = session.run.snapshot();
  session.scenes.clear();
  return session;
}

/** Frees the run's memory. The session must not be used after. */
export function closeSession(session) {
  session.run.close();
  session.solution = null;
}
