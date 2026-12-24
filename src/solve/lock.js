// Node locking: holding some hands at a decision to a fixed play while the rest of the tree is
// solved around them. The only module that calls poker-flopsolve's lock and unlock.

/** Whether a run can hold locks (poker-flopsolve 0.5.0 and later). */
export const canLock = (run) => typeof run?.lock === 'function';

/** In a lab session, on its board: holds `combos` at `node` to the rows of `probs` (one row of action shares per combo), every other hand left free. */
export function lockRows(lab, node, combos, probs) {
  const board = lab.dealt.length ? { board: Array.from(lab.cards) } : {};
  lab.run.lock({ node, ...board, strategy: { combos, probs } });
}

/** One row per combo, all of it on `action`. */
export function rowsOn(combos, n, action) {
  const probs = new Float32Array(combos.length * n);
  for (let i = 0; i < combos.length; i++) probs[i * n + action] = 1;
  return probs;
}

/** One row per combo, as a node's view plays it now. */
export function rowsAsPlayed(view, combos) {
  const probs = new Float32Array(combos.length * view.n);
  for (let i = 0; i < combos.length; i++) probs.set(view.probs.subarray(combos[i] * view.n, (combos[i] + 1) * view.n), i * view.n);
  return probs;
}

/** Lifts every lock at `node`. */
export const unlockNode = (run, node) => run.unlock(node);
