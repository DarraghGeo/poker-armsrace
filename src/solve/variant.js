// A variant of the session's solve: the same spot, solved by the same recipe from the start, with
// one or both ranges changed. Each variant is its own spot and its own run: a run made on the
// session's spot shares that spot's ranges, and changing them there would change the solve being read.
import { createRun, defineSpot } from 'poker-flopsolve';

const SIDES = Object.freeze(['oop', 'ip']);

/** A player's range as the session's spot starts with it: one weight per combo. */
export function rootRange(session, player) {
  return Float64Array.from(session.solution.reachAt(0, 0, player));
}

/** The session's spot with the changed ranges written in. */
function variantSpot(session, changes) {
  const config = { ...session.defined.source };
  for (const { player, weights } of changes) config[SIDES[player]] = weights;
  return defineSpot(config);
}

function variantSession(session, run) {
  return { ...session, run, defined: run.spot, tree: run.spot.tree, owned: true, solution: run.snapshot(), scenes: new Map(), lab: null, baselines: new Map() };
}

/**
 * Solves the session's spot again with `changes` ([{ player, weights }]) applied, by the session's
 * recipe, and hands the result to `read(variant)`; the variant's run is closed afterwards.
 */
export function withVariant(session, changes, read) {
  const run = createRun(variantSpot(session, changes), session.options);
  try {
    run.step(session.iterations);
    return read(variantSession(session, run));
  } finally {
    run.close();
  }
}
